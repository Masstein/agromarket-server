import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Имя — минимум 2 символа').max(100, 'Имя — максимум 100 символов'),
  email: z.string().trim().toLowerCase().email('Некорректный e-mail').max(254),
  password: z.string().min(8, 'Пароль — минимум 8 символов').max(72, 'Пароль — максимум 72 символа'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Некорректный e-mail'),
  password: z.string().min(1, 'Введите пароль').max(72),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Название — минимум 2 символа').max(200, 'Название — максимум 200 символов'),
  price: z.coerce.number().int('Цена — целое число').positive('Цена должна быть больше 0').max(10_000_000),
  category: z.string().trim().max(50).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
  image: z.string().trim().max(500).optional(),
  stock: z.coerce.number().int('Остаток — целое число').min(0, 'Остаток не может быть отрицательным').max(1_000_000).optional(),
});

export const orderSchema = z.object({
  product_id: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2, 'Имя — минимум 2 символа').max(100),
  email: z.string().trim().email('Некорректный e-mail').max(254),
  phone: z.string().trim().max(30).optional(),
  quantity: z.coerce.number().int('Объём — целое число').min(10, 'Минимальный объём заказа — 10 кг').max(1_000_000),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата в формате ГГГГ-ММ-ДД').or(z.literal('')).optional(),
  comment: z.string().trim().max(1000).optional(),
});

export const orderStatusSchema = z.object({
  status: z.enum(['new', 'processing', 'done', 'cancelled'], {
    message: 'Статус: new, processing, done или cancelled',
  }),
});

// Покупка из корзины: клиент присылает только id и количество — цену и сумму считает сервер
export const purchaseSchema = z.object({
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().min(1, 'Количество — не меньше 1').max(100, 'Не больше 100 штук одного товара'),
  })).min(1, 'Корзина пуста').max(50, 'Слишком много позиций'),
  address: z.string().trim().min(5, 'Укажите адрес доставки').max(200, 'Адрес — максимум 200 символов'),
});
