## Продакшен

- Сайт: https://agromarket-react-eta.vercel.app (укажите точный адрес вашего проекта на Vercel)
- API: https://agromarket-api-masstein.onrender.com/api/health
- Схема: React (Vercel) → Express (Render, Frankfurt) → PostgreSQL (Neon, Frankfurt)

### Переменные окружения (значения — только в панелях сервисов)

| Переменная | Где задана | Секрет |
|---|---|---|
| DATABASE_URL | Render | да |
| JWT_SECRET | Render | да |
| CORS_ORIGIN | Render | нет |
| VITE_API_URL | Vercel | нет |
| RENDER_DEPLOY_HOOK_URL | GitHub Secrets | да |


### Как происходит деплой
1. Изменения — только через Pull Request: CI + ревью
2. Merge в main → CI: test → deploy (Render deploy hook, ref = SHA) → smoke
3. React собирается Vercel из main автоматически
4. Авария: Rollback на Render, затем git revert через PR

RateLimit
RateLimit-Policy
Retry-After

201
201
201
201
201
201
201
201
201
201
429
429


## Безопасность

- **helmet** — заголовки безопасности, убран `X-Powered-By`.
- **CORS** — разрешены только `https://agromarket-react-eta.vercel.app` и `http://localhost:5173` (переменная `CORS_ORIGINS` на Render).
- **Лимит тела запроса** — `express.json({ limit: '10kb' })`, больше → 413.
- **Rate limit:**
  - `/api/auth/login` — 5 неудачных попыток за 15 минут с одного IP (успешные входы не считаются);
  - `/api/auth/register` — 10 запросов за 15 минут.
  - В тестах (`NODE_ENV=test`) лимит регистрации отключён.
- **trust proxy** — `app.set('trust proxy', 1)`, чтобы за прокси Render лимит считался по IP клиента.
- **Валидация zod** — регистрация, вход, создание и изменение товара, создание заявки, смена статуса заявки; параметр `:id` в URL проверяется middleware `idParam`.

## Лабораторная 11 — ответы

### Таблица аудита «до / после»

| Проверка | До | После |
| --- | --- | --- |
| `npm audit --omit=dev`: high/critical | 1 high (`body-parser`) | 0 |
| Секреты в истории git | не замерялось | нет, только локальные примеры (`localhost`) |
| `X-Powered-By: Express` | есть (по умолчанию в Express; не замерялось) | нет |
| CORS для `https://evil.example` | не замерялось; `cors()` без настроек разрешал любой Origin | нет `Access-Control-Allow-Origin` |
| 20 неверных паролей подряд | не замерялось; лимита не было | 4 × `401`, затем `429` |
| POST товара с `price = -500` | 400 («Поле price должно быть целым числом ≥ 0») | 400 («Цена должна быть больше 0») |

### Ответы на вопросы

- **npm audit:** нашёл 1 уязвимость уровня high в `body-parser` (DoS через лишние байты после сжатого тела запроса). Пакет приходит вместе с `express` и попадает на продакшен. Исправил командой `npm audit fix` без `--force`, после этого 0 уязвимостей, 40 тестов зелёные. Оставленных уязвимостей нет.
- **Секреты в истории git:** настоящих секретов (строка Neon, `JWT_SECRET`) нет. В истории только примеры с `localhost`. В репозитории отслеживаются лишь `.env.example`, `.env.smoke.example`, `.env.test.example`.
- **Mass assignment (`role: admin`):** в коде роль не читается из `req.body`, а в БД у роли значение по умолчанию `user`. Zod дополнительно отбрасывает поля, которых нет в схеме. Это проверяет тест «нельзя зарегистрироваться админом через поле role»: в ответе `role = 'user'`.
- **Зачем trust proxy на Render:** запрос приходит через балансировщик, и без этой настройки Express видит его IP, а не IP клиента. Тогда rate limit общий на всех: несколько человек с неверным паролем блокируют вход всем.
- **Почему проверки в React-форме недостаточно:** она нужна для удобства пользователя. Запрос можно отправить в обход формы (curl, Postman, DevTools: удалил `minLength`/`min` у поля и отправил). Поэтому проверка на сервере обязательна.
- **Откат на Vercel:** Instant Rollback занял 15 с. После отката код в `main` на GitHub остался со сломанным заголовком, и следующий деплой вернул бы поломку. Поэтому нужен `git revert` через PR: он исправляет сам код, а Instant Rollback только переключает боевой домен на старый деплой.
- **Релизы:**
  - https://github.com/Masstein/agromarket-server/releases/tag/v1.0.0
  - https://github.com/Masstein/agromarket-react/releases/tag/v1.0.0
- **Тесты:** 40 тестов (11 тестов валидации), зелёные локально и в CI.
- **Использовал(а) ли ИИ и для чего:** Для решения проблем