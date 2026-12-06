export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }));
    return res.status(400).json({
      error: 'Ошибка валидации: ' + details.map((d) => d.message).join('; '),
      details,
    });
  }
  req.body = result.data; // дальше только очищенные данные, лишние поля (role) отброшены
  next();
};

// GET /api/products/abc и /api/products/-1 → 400
export const idParam = (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Некорректный id' });
  }
  req.params.id = id;
  next();
};