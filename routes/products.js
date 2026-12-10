import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, idParam } from '../middleware/validate.js';
import { productSchema } from '../validation/schemas.js';

const router = Router();
const adminOnly = [requireAuth, requireRole('admin')]; // цепочка из двух middleware

// GET /api/products?search=мол
router.get('/', async (req, res) => {
  const search = req.query.search || '';
  const { rows } = await pool.query(
    'SELECT * FROM products WHERE name ILIKE $1 ORDER BY id',
    [`%${search}%`]
  );
  res.json(rows);
});

// GET /api/products/2
router.get('/:id', idParam, async (req, res) => {
  const { rows } = await pool.query(
    'SELECT * FROM products WHERE id = $1',
    [req.params.id]
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }
  res.json(rows[0]);
});

// POST /api/products
router.post('/', adminOnly, validate(productSchema), async (req, res) => {
  const body = req.body || {};
  const { name, category, price, unit, image, stock } = body;
  const { rows } = await pool.query(
    `INSERT INTO products (name, category, price, unit, image, stock)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [name, category ?? null, Number(price), unit ?? 'кг', image ?? null, stock ?? 0]
  );
  res.status(201).json(rows[0]);
});

// PUT /api/products/5
router.put('/:id', adminOnly, idParam, validate(productSchema), async (req, res) => {
  const body = req.body || {};
  const { name, category, price, unit, image, stock } = body;
  // stock не прислали — остаток не трогаем (COALESCE), иначе PUT без поля обнулил бы склад
  const { rows } = await pool.query(
    `UPDATE products
     SET name = $1, category = $2, price = $3, unit = $4, image = $5,
         stock = COALESCE($6, stock)
     WHERE id = $7
     RETURNING *`,
    [name, category ?? null, Number(price), unit ?? 'кг', image ?? null, stock ?? null, req.params.id]
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }
  res.json(rows[0]);
});

// DELETE /api/products/5
router.delete('/:id', adminOnly, idParam, async (req, res) => {
  const { rowCount } = await pool.query(
    'DELETE FROM products WHERE id = $1',
    [req.params.id]
  );
  if (rowCount === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }
  res.status(204).end();
});

export default router;