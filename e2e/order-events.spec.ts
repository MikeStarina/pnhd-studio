import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ORDERS_DIR } from '../playwright.config';

/**
 * Журнал событий заявок (ORDER_STORE_DIR/events/<год-месяц>.jsonl) переживает перевыкладку, в отличие от логов
 * контейнера. По нему видно, почему заявка не дошла: отказ сервера, выданный номер, сбой в браузере.
 */
const events = async () => {
  const dir = path.resolve(ORDERS_DIR, 'events');
  const files = (await readdir(dir).catch(() => [])).sort();
  const lines = (await Promise.all(files.map((f) => readFile(path.join(dir, f), 'utf8')))).join('').trim().split('\n');
  return lines.filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
};

test('отказ приёма заявки попадает в журнал событий с причиной', async ({ request }) => {
  const res = await request.post('/api/orders', {
    headers: { origin: 'https://evil.example', 'content-type': 'multipart/form-data; boundary=x' },
    data: '--x--\r\n',
  });
  expect(res.status()).toBe(403);
  await expect.poll(async () => (await events()).some((e) => e.event === 'rejected' && e.code === 'bad_origin' && e.status === 403)).toBe(true);
});

test('выданный номер заявки попадает в журнал событий', async ({ request }) => {
  const { number } = await (await request.post('/api/orders/number')).json();
  await expect.poll(async () => (await events()).some((e) => e.event === 'number' && e.number === number)).toBe(true);
});

// Заказ на api.pnhd.ru не уходит: запрос `/api/orders` перехватывается, как в cart.spec.ts.
const PRODUCT = '/shop/futbolka-regular-chernaya';

const fillContacts = async (page: Page) => {
  await page.getByLabel('Имя', { exact: true }).fill('Тест');
  await page.getByLabel('Фамилия').fill('Тестов');
  await page.getByLabel('Телефон').fill('9991234567');
  await page.getByLabel('Почта').fill('autotest@example.com');
  await page.getByLabel('Ник в Telegram').fill('@pinhead_test');
  await page.getByLabel(/согласие\sна\sобработку/).check();
};

test('если бэкенд каталога отклонил заказ, сервер сайта узнаёт шаг и ответ бэкенда', async ({ page }) => {
  const since = new Date().toISOString();
  await page.route('**/api/orders', (route) =>
    route.fulfill({ status: 400, contentType: 'application/json', body: '{"message":"owner name too long"}' }));
  await page.goto(PRODUCT);
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await page.goto('/checkout');
  await fillContacts(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Не удалось оформить заказ' })).toBeVisible();

  await expect.poll(async () => (await events()).find((e) => e.event === 'client_failed' && e.stage === 'catalog' && String(e.at) >= since)).toMatchObject({
    status: 400,
    detail: 'owner name too long',
  });
});

test('отчёт о сбое оформления принимает только известные шаги и короткий текст', async ({ request }) => {
  expect((await request.post('/api/orders/client-error', { data: { stage: 'whatever', code: 'x' } })).status()).toBe(400);
  expect((await request.post('/api/orders/client-error', { data: { stage: 'send', code: 'network' } })).status()).toBe(204);
  const long = await request.post('/api/orders/client-error', { data: { stage: 'send', code: 'x'.repeat(5000) } });
  expect(long.status()).toBe(413);
});
