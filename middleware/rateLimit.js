import { rateLimit } from 'express-rate-limit';

// Лимит на регистрацию: не больше 10 с одного IP за 15 минут
export const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Слишком много регистраций. Попробуйте через 15 минут' },
  // тесты регистрируют много пользователей подряд, лимит им не нужен
  skip: () => process.env.NODE_ENV === 'test',
});