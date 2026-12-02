import { rm } from 'node:fs/promises';
import { DIST_DIR, MAIL_DIR, ORDERS_DIR } from '../playwright.config';

// Прогон на своём порту (E2E_PORT) оставлял сборку, заявки и письма по 100–800 МБ на каждый порт.
// Общий прогон на 3111 свои папки переиспользует, их не трогаем.
export default async function globalTeardown() {
  if (!process.env.E2E_PORT) return;
  await Promise.all([DIST_DIR, ORDERS_DIR, MAIL_DIR].map((dir) => rm(dir, { recursive: true, force: true, maxRetries: 5 })));
}
