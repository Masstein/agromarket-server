import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pool } from './db/pool.js';
import { logger } from './middleware/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRouter from './routes/auth.js';
import productsRouter from './routes/products.js';
import ordersRouter from './routes/orders.js';
import purchasesRouter from './routes/purchases.js';
import categoriesRouter from './routes/categories.js';

const app = express();

app.use(helmet());

// CORS_ORIGINS — список через запятую; старая CORS_ORIGIN тоже работает
const allowedOrigins = (
  process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || 'http://localhost:5173'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    // запросы без Origin (curl, Postman, Supertest) пропускаем
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false); // чужой сайт не получит CORS-заголовков
  },
}));
app.use(express.json({ limit: '10kb' }));

if (process.env.NODE_ENV !== 'test') {
  app.use(logger);
}

app.get('/', (req, res) => {
  res.send('АгроМаркет API работает');
});

app.get('/api/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', db: 'ok', version: process.env.RENDER_GIT_COMMIT?.slice(0, 7), time: new Date().toISOString() });
});

app.get('/api/about', (req, res) => {
  res.json({ name: 'АгроМаркет', version: '1.0', author: 'АгроМаркет' });
});

app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/categories', categoriesRouter);

app.use((req, res) => {
  res.status(404).json({ error: `Маршрут ${req.method} ${req.originalUrl} не найден` });
});

app.use(errorHandler);

export default app;