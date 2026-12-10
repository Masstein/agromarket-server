// tests/purchases.test.js — покупки: транзакции, остатки, права, гонка
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { pool } from '../db/pool.js';
import {
  getUser, getAdminToken, createProduct, stockOf, purchasesCountOf,
} from './helpers.js';

const address = 'Астана, ул. Женис, 62';
const buy = (token, body) =>
  request(app).post('/api/purchases').set('Authorization', `Bearer ${token}`).send(body);
const get = (token, url) =>
  request(app).get(url).set('Authorization', `Bearer ${token}`);

let buyer;
let honey; // 10 шт по 3500
let potato; // 1 шт по 250

beforeEach(async () => {
  buyer = await getUser();
  honey = await createProduct({ name: 'Мёд', price: 3500, stock: 10 });
  potato = await createProduct({ name: 'Картофель', price: 250, stock: 1 });
});

describe('POST /api/purchases', () => {
  it('создаёт покупку, считает сумму и уменьшает остаток', async () => {
    const res = await buy(buyer.token, { items: [{ productId: honey.id, quantity: 2 }], address });
    expect(res.status).toBe(201);
    expect(res.body.total).toBe(7000);
    expect(res.body.status).toBe('new');
    expect(await stockOf(honey.id)).toBe(8);
  });

  it('цену из запроса игнорирует — считает по базе', async () => {
    const res = await buy(buyer.token, {
      items: [{ productId: honey.id, quantity: 1, price: 1 }], address, total: 1,
    });
    expect(res.status).toBe(201);
    expect(res.body.total).toBe(3500);
  });

  it('одинаковые позиции складывает', async () => {
    const res = await buy(buyer.token, {
      items: [{ productId: honey.id, quantity: 2 }, { productId: honey.id, quantity: 3 }], address,
    });
    expect(res.status).toBe(201);
    expect(res.body.items).toEqual([expect.objectContaining({ productId: honey.id, quantity: 5 })]);
    expect(await stockOf(honey.id)).toBe(5);
  });

  it('не хватает одного товара — 409, и НИЧЕГО не меняется (откат)', async () => {
    const res = await buy(buyer.token, {
      items: [{ productId: honey.id, quantity: 2 }, { productId: potato.id, quantity: 5 }], address,
    });
    expect(res.status).toBe(409);
    expect(res.body.details).toEqual([
      expect.objectContaining({ productId: potato.id, available: 1 }),
    ]);
    expect(await stockOf(honey.id)).toBe(10); // мёд не списан, хотя его хватало
    expect(await purchasesCountOf(buyer.id)).toBe(0);
  });

  it('пустая корзина и количество 0 — 400 с details', async () => {
    const empty = await buy(buyer.token, { items: [], address });
    expect(empty.status).toBe(400);
    expect(empty.body.details[0]).toMatchObject({ field: 'items', message: 'Корзина пуста' });

    const zero = await buy(buyer.token, { items: [{ productId: honey.id, quantity: 0 }], address });
    expect(zero.status).toBe(400);
  });

  it('несуществующий товар — 404', async () => {
    const res = await buy(buyer.token, { items: [{ productId: 999999, quantity: 1 }], address });
    expect(res.status).toBe(404);
  });

  it('без токена — 401', async () => {
    const res = await request(app)
      .post('/api/purchases')
      .send({ items: [{ productId: honey.id, quantity: 1 }], address });
    expect(res.status).toBe(401);
  });

  it('гонка: последний картофель покупают двое одновременно — продаётся один раз', async () => {
    const buyer2 = await getUser();
    // «держим» строку товара в отдельной транзакции, чтобы обе покупки гарантированно пришли одновременно
    const blocker = await pool.connect();
    await blocker.query('BEGIN');
    await blocker.query('SELECT id FROM products WHERE id = $1 FOR UPDATE', [potato.id]);

    const body = { items: [{ productId: potato.id, quantity: 1 }], address };
    const pending = Promise.all([buy(buyer.token, body), buy(buyer2.token, body)]);
    await new Promise((r) => setTimeout(r, 300)); // обе дошли до базы и ждут
    await blocker.query('COMMIT');
    blocker.release();

    const results = await pending;
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf(potato.id)).toBe(0);
  });
});

describe('GET /api/purchases/my и /incoming', () => {
  it('покупатель видит только свои покупки', async () => {
    const other = await getUser();
    await buy(buyer.token, { items: [{ productId: honey.id, quantity: 1 }], address });
    await buy(other.token, { items: [{ productId: honey.id, quantity: 3 }], address });

    const res = await get(buyer.token, '/api/purchases/my');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].items[0]).toMatchObject({ name: honey.name, quantity: 1, price: 3500 });
  });

  it('/my без токена — 401', async () => {
    const res = await request(app).get('/api/purchases/my');
    expect(res.status).toBe(401);
  });

  it('/incoming: админ видит позиции, покупатель — 403', async () => {
    await buy(buyer.token, { items: [{ productId: honey.id, quantity: 1 }], address });
    const admin = await get(await getAdminToken(), '/api/purchases/incoming');
    expect(admin.status).toBe(200);
    expect(admin.body[0]).toMatchObject({ product: honey.name, quantity: 1 });

    const user = await get(buyer.token, '/api/purchases/incoming');
    expect(user.status).toBe(403);
  });
});

describe('POST /api/purchases/:id/cancel', () => {
  const cancel = (token, id) =>
    request(app).post(`/api/purchases/${id}/cancel`).set('Authorization', `Bearer ${token}`);

  it('отмена возвращает остаток', async () => {
    const created = await buy(buyer.token, { items: [{ productId: honey.id, quantity: 4 }], address });
    expect(await stockOf(honey.id)).toBe(6);

    const res = await cancel(buyer.token, created.body.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: created.body.id, status: 'cancelled' });
    expect(await stockOf(honey.id)).toBe(10);
  });

  it('чужая покупка — 404, а не 403 (не раскрываем, что она существует)', async () => {
    const other = await getUser();
    const created = await buy(other.token, { items: [{ productId: honey.id, quantity: 1 }], address });
    const res = await cancel(buyer.token, created.body.id);
    expect(res.status).toBe(404);
    expect(await stockOf(honey.id)).toBe(9); // остаток не вернулся
  });

  it('повторная отмена — 409, остаток не возвращается дважды', async () => {
    const created = await buy(buyer.token, { items: [{ productId: honey.id, quantity: 2 }], address });
    await cancel(buyer.token, created.body.id);
    const again = await cancel(buyer.token, created.body.id);
    expect(again.status).toBe(409);
    expect(await stockOf(honey.id)).toBe(10);
  });

  it('несуществующий id — 404, мусорный id — 400', async () => {
    expect((await cancel(buyer.token, 999999)).status).toBe(404);
    expect((await cancel(buyer.token, 'abc')).status).toBe(400);
  });
});

describe('stock в товаре', () => {
  it('админ создаёт товар с остатком, PUT без stock остаток не трогает', async () => {
    const auth = `Bearer ${await getAdminToken()}`;
    const created = await request(app).post('/api/products').set('Authorization', auth)
      .send({ name: 'Остаток-тест', price: 100, stock: 7 });
    expect(created.status).toBe(201);
    expect(created.body.stock).toBe(7);

    const updated = await request(app).put(`/api/products/${created.body.id}`).set('Authorization', auth)
      .send({ name: 'Остаток-тест', price: 150 });
    expect(updated.status).toBe(200);
    expect(updated.body.stock).toBe(7);

    await request(app).delete(`/api/products/${created.body.id}`).set('Authorization', auth);
  });

  it('отрицательный остаток — 400', async () => {
    const res = await request(app).post('/api/products')
      .set('Authorization', `Bearer ${await getAdminToken()}`)
      .send({ name: 'Минус', price: 100, stock: -3 });
    expect(res.status).toBe(400);
  });
});
