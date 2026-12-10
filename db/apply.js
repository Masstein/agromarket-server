// Применить один SQL-файл к базе.
// node db/apply.js db/migrations/013_purchases.sql              — база из .env (локальная)
// node db/apply.js db/migrations/013_purchases.sql --env .env.neon — база из другого env-файла
import dotenv from 'dotenv';
import fs from 'node:fs';
import pg from 'pg';

const args = process.argv.slice(2);
const envIdx = args.indexOf('--env');
const envFile = envIdx >= 0 ? args.splice(envIdx, 2)[1] : '.env';
dotenv.config({ path: envFile, override: true, quiet: true });

const file = args[0];
if (!file || !process.env.DATABASE_URL) {
  console.error('Использование: node db/apply.js <файл.sql> [--env .env.neon]');
  console.error('В env-файле должна быть DATABASE_URL');
  process.exit(1);
}

const url = new URL(process.env.DATABASE_URL);
console.log(`База: ${url.host}${url.pathname}   (env: ${envFile})`);

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(fs.readFileSync(file, 'utf8'));
  console.log('Применено:', file);
} catch (err) {
  console.error('Ошибка миграции:', err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
