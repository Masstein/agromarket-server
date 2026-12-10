import request from 'supertest';
import app from '../app.js';
import { pool } from '../db/pool.js';

// Уникальный e-mail: тесты можно запускать сколько угодно раз без 409
export function uniqueEmail(prefix = 'user') {
  return `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}@test.kz`;
}

// Регистрирует нового покупателя и возвращает его токен
export async function getUserToken() {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Тестовый покупатель', email: uniqueEmail(), password: 'qwerty123' });
  return res.body.token;
}

// Входит администратором (данные из .env.test) и возвращает токен
export async function getAdminToken() {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  return res.body.token;
}

// ---- покупки (ЛР13) ----

// Регистрирует покупателя и возвращает { id, token }
export async function getUser() {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Тестовый покупатель', email: uniqueEmail(), password: 'qwerty123' });
  return { id: res.body.user.id, token: res.body.token };
}

// Свежий товар с нужным остатком: у каждого теста свои данные, TRUNCATE не нужен
export async function createProduct({ name = 'Тестовый товар', price = 3500, stock = 10 } = {}) {
  const { rows: [p] } = await pool.query(
    `INSERT INTO products (name, category, price, unit, stock)
     VALUES ($1, 'Тест', $2, 'шт', $3) RETURNING id, name, price, stock`,
    [`${name} ${Date.now()}${Math.floor(Math.random() * 1000)}`, price, stock],
  );
  return p;
}

export const stockOf = async (id) =>
  (await pool.query('SELECT stock FROM products WHERE id = $1', [id])).rows[0].stock;

export const purchasesCountOf = async (userId) =>
  Number((await pool.query('SELECT count(*) FROM purchases WHERE buyer_id = $1', [userId])).rows[0].count);
