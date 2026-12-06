import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { uniqueEmail, getAdminToken } from './helpers.js';

describe('Валидация входных данных', () => {
  it('регистрация с некорректным e-mail → 400 и поле email в details', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Тест', email: 'не-почта', password: 'qwerty123' });

    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field)).toContain('email');
  });

  it('пароль из 7 символов → 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Тест', email: uniqueEmail(), password: '1234567' });

    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field)).toContain('password');
  });

  it('пароль длиннее 72 символов → 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Тест', email: uniqueEmail(), password: 'a'.repeat(100) });

    expect(res.status).toBe(400);
  });

  it('товар с отрицательной ценой → 400', async () => {
    const token = await getAdminToken();
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Мёд', price: -500, category: 'Мёд' });

    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field)).toContain('price');
  });

  it('товар с названием из 5000 символов → 400', async () => {
    const token = await getAdminToken();
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'я'.repeat(5000), price: 100 });

    expect(res.status).toBe(400);
  });

  it('GET /api/products/abc → 400', async () => {
    const res = await request(app).get('/api/products/abc');
    expect(res.status).toBe(400);
  });

  it('GET /api/products/-1 → 400, а не 404', async () => {
    const res = await request(app).get('/api/products/-1');
    expect(res.status).toBe(400);
  });

  it('заявка с объёмом меньше 10 → 400', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({ name: 'КХ', email: 'a@b.kz', quantity: 5 });

    expect(res.status).toBe(400);
    expect(res.body.details.map((d) => d.field)).toContain('quantity');
  });

  it('смена статуса заявки на выдуманное значение → 400', async () => {
    const token = await getAdminToken();
    const res = await request(app)
      .patch('/api/orders/1')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'hacked' });

    expect(res.status).toBe(400);
  });
    it('нельзя зарегистрироваться админом через поле role (mass assignment)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Хакер', email: uniqueEmail('role'), password: 'qwerty123', role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user'); // роль по умолчанию, а не 'admin'
  });

  it('тело запроса больше 10 КБ → 413', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@a.kz', password: 'x'.repeat(20_000) });

    expect(res.status).toBe(413);
  });
});