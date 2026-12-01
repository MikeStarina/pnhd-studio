import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { ORDERS_DIR } from '../playwright.config';

/**
 * Защита приёма заявок от потока запросов: с одного адреса — не больше 20 заявок за 10 минут,
 * дальше 429. Адрес клиента сервер берёт из X-Forwarded-For (его ставит Caddy); у каждого прогона свой адрес.
 */
test('с одного адреса после 20 заявок за 10 минут приём отвечает 429', async ({ request }) => {
  const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
  const post = () => request.post('/api/orders', {
    headers: { 'x-forwarded-for': ip, 'content-type': 'multipart/form-data; boundary=x' },
    data: '--x--\r\n',
  });
  for (let i = 0; i < 20; i++) expect((await post()).status()).not.toBe(429);
  const blocked = await post();
  expect(blocked.status()).toBe(429);
  expect(blocked.headers()['retry-after']).toBeTruthy();
  // Другой адрес не задет.
  const other = await request.post('/api/orders', {
    headers: { 'x-forwarded-for': '198.51.100.9', 'content-type': 'multipart/form-data; boundary=x' },
    data: '--x--\r\n',
  });
  expect(other.status()).not.toBe(429);
});

test('запросы с самой машины (127.0.0.1, ::1) лимит не считает', async ({ request }) => {
  for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
    for (let i = 0; i < 21; i++) {
      const res = await request.post('/api/orders', {
        headers: { 'x-forwarded-for': ip, 'content-type': 'multipart/form-data; boundary=x' },
        data: '--x--\r\n',
      });
      expect(res.status()).not.toBe(429);
    }
  }
});

test('поток запросов сверх лимита оставляет в журнале событий одну запись, а не строку на каждый запрос', async ({ request }) => {
  const since = new Date().toISOString();
  const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`;
  const post = () => request.post('/api/orders', {
    headers: { 'x-forwarded-for': ip, 'content-type': 'multipart/form-data; boundary=x', 'user-agent': `flood-${since}` },
    data: '--x--\r\n',
  });
  for (let i = 0; i < 30; i++) await post();
  const dir = path.resolve(ORDERS_DIR, 'events');
  const lines = (await Promise.all((await readdir(dir)).map((f) => readFile(path.join(dir, f), 'utf8')))).join('').trim().split('\n')
    .map((l) => JSON.parse(l) as Record<string, unknown>)
    .filter((e) => e.ua === `flood-${since}` && e.code === 'too_many_requests');
  expect(lines).toHaveLength(1);
});

test('выдача номеров ограничена: с одного адреса после 40 номеров за 10 минут — 429', async ({ request }) => {
  // Два случайных октета: три браузера гоняют тест на одном сервере, адреса не должны совпасть.
  const ip = `198.18.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`;
  const post = () => request.post('/api/orders/number', { headers: { 'x-forwarded-for': ip } });
  for (let i = 0; i < 40; i++) expect((await post()).status()).toBe(200);
  expect((await post()).status()).toBe(429);
});
