import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { ORDERS_DIR } from '../playwright.config';
import { addToCart, designFilesReady, fillCheckout, openConstructor, solidPng, uploadImage } from './helpers';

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
  const since = new Date().toISOString();
  const res = await request.post('/api/orders', {
    headers: { origin: 'https://evil.example', 'content-type': 'multipart/form-data; boundary=x' },
    data: '--x--\r\n',
  });
  expect(res.status()).toBe(403);
  await expect.poll(async () => (await events()).some((e) => e.event === 'rejected' && e.code === 'bad_origin' && e.status === 403 && String(e.at) >= since)).toBe(true);
});

test('отказ из-за файла называет в журнале поле и начало файла', async ({ request }) => {
  const since = new Date().toISOString();
  const res = await request.post('/api/orders', {
    multipart: {
      order: JSON.stringify({ number: 'ST-9999', method: 'dtf', lines: [] }),
      print_front: { name: 'print.png', mimeType: 'image/png', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) },
    },
  });
  expect(res.status()).toBe(400);
  await expect.poll(async () => (await events()).find((e) => e.event === 'rejected' && e.code === 'bad_file' && String(e.at) >= since))
    .toMatchObject({ detail: 'print_front, image/png, 4 байт, начало ffd8ffe0' });
});

test('отказ из-за товара называет в журнале товар и размер', async ({ request }) => {
  const since = new Date().toISOString();
  const res = await request.post('/api/orders', {
    multipart: {
      order: JSON.stringify({
        number: 'ST-9998', method: 'dtf', lines: [{ productId: '000000000000000000000000', sizes: { M: 2 } }],
        contacts: { name: 'Тест', phone: '9001234567', email: 'autotest@example.com', delivery: 'pickup', consent: true },
      }),
      print_front: { name: 'print.png', mimeType: 'image/png', buffer: solidPng(400, 400, [255, 0, 170]) },
    },
  });
  expect(res.status()).toBe(400);
  await expect.poll(async () => (await events()).find((e) => e.event === 'rejected' && e.code === 'bad_product' && String(e.at) >= since))
    .toMatchObject({ detail: '000000000000000000000000: M×2' });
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

test('отчёт без размера тела не читается: сервер отвечает до приёма тела', async ({ baseURL }) => {
  // Тело потоком уходит без Content-Length: по нему сервер не может заранее узнать размер.
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"stage":"send","code":"network"}'));
      controller.close();
    },
  });
  const res = await fetch(`${baseURL}/api/orders/client-error`, { method: 'POST', body, duplex: 'half' } as RequestInit);
  expect(res.status).toBe(411);
});

test('отчёт о сбое, который не ушёл из-за обрыва связи, досылается, когда связь вернулась', async ({ page }) => {
  const since = new Date().toISOString();
  await page.route('**/api/orders', (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"backend down"}' }));
  // Связи нет: отчёт о сбое тоже не уходит.
  await page.route('**/api/orders/client-error', (route) => route.abort());
  await page.goto(PRODUCT);
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await page.goto('/checkout');
  await fillContacts(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Не удалось оформить заказ' })).toBeVisible();

  await page.unroute('**/api/orders/client-error');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  // clientAt — время сбоя по часам браузера: запись в журнале появилась позже самого сбоя.
  await expect.poll(async () =>
    (await events()).find((e) => e.event === 'client_failed' && e.detail === 'backend down' && String(e.at) >= since))
    .toMatchObject({ stage: 'catalog', status: 500, clientAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
});

test('сбой сборки заявки после выдачи номера: в отчёте есть номер, повтор берёт тот же', async ({ page }) => {
  const since = new Date().toISOString();
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  const issued: string[] = [];
  page.on('response', async (response) => {
    if (new URL(response.url()).pathname === '/api/orders/number' && response.ok()) issued.push(String((await response.json()).number));
  });
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page);
  await designFilesReady(page);
  // Браузер вытеснил картинки изделия: сборка заявки упадёт уже после выдачи номера.
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('pnhd-cart-designs');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const clear = open.result.transaction('assets', 'readwrite').objectStore('assets').clear();
      clear.onsuccess = () => resolve();
      clear.onerror = () => reject(clear.error);
    };
  }));
  const submit = page.getByRole('button', { name: 'Оформить заказ' });
  await submit.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Макет не сохранился в браузере' })).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => issued.length).toBe(1);
  await expect.poll(async () => (await events()).find((e) => e.event === 'client_failed' && e.stage === 'build' && String(e.at) >= since))
    .toMatchObject({ code: 'asset_missing', number: issued[0] });

  // Вторая попытка тем же оформлением новый номер не тратит.
  await submit.click();
  await expect.poll(async () => (await events()).filter((e) => e.event === 'client_failed' && e.stage === 'build' && String(e.at) >= since).length).toBe(2);
  expect(issued).toHaveLength(1);
});

test('лимит на выдачу номеров покупатель видит как лимит, а не как сбой связи', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await page.route('**/api/orders/number', (route) =>
    route.fulfill({ status: 429, headers: { 'Retry-After': '300' }, contentType: 'application/json', body: '{"ok":false}' }));
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Слишком много заявок подряд. Попробуй через 5 минут' })).toBeVisible({ timeout: 60_000 });
});
