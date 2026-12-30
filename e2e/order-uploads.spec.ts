import { createHash } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Page, Request } from '@playwright/test';
import { ORDERS_DIR, PORT } from '../playwright.config';
import { expect, test } from './fixtures';
import { addToCart, designFilesReady, fillCheckout, noisePng, openConstructor, readStored, uploadImage } from './helpers';

/** Файлы заказа уходят частями, заранее и с места обрыва (adr/0003). */
const SITE = `http://localhost:${PORT}`;
const sha = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const partOf = (r: Request) => {
  const url = new URL(r.url());
  return r.method() === 'POST' && url.pathname === '/api/orders/upload'
    ? { id: url.searchParams.get('id')!, offset: Number(url.searchParams.get('offset')) } : null;
};
const isOrder = (url: URL) => url.pathname === '/api/orders';
const loaded = (page: Page) => expect(page.getByText('Файлы загружены')).toBeVisible({ timeout: 60_000 });
const submit = (page: Page) => page.getByRole('button', { name: 'Оформить заказ' }).click();
const thanks = (page: Page) => expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });

async function photoInCart(page: Page) {
  const photo = noisePng(1100, 1100);
  await openConstructor(page);
  await uploadImage(page, 'photo.png', photo);
  await addToCart(page, { M: 1 });
  await designFilesReady(page);
  return photo;
}

/** Исходник клиента в принятой заявке — байт в байт. */
async function storedPhoto(number: string) {
  const { meta } = await readStored(number);
  const file = meta.files.find((f) => f.name.includes('photo'))!;
  return sha(await readFile(path.resolve(ORDERS_DIR, number, 'files', file.name)));
}

const issuedNumber = (page: Page) => page.waitForResponse('**/api/orders/number').then(async (r) => String((await r.json()).number));

test('файлы уходят, пока заполняются контакты; сама заявка — без них', async ({ page }) => {
  const photo = await photoInCart(page);
  await fillCheckout(page, undefined, false);
  await loaded(page);
  await page.screenshot({ path: test.info().outputPath('loaded.png') });
  const number = issuedNumber(page);
  const late: string[] = [];
  page.on('request', (r) => { const part = partOf(r); if (part) late.push(part.id); });
  const order = page.waitForRequest((r) => isOrder(new URL(r.url())));
  await submit(page);
  await thanks(page);
  expect((await (await order).sizes()).requestBodySize).toBeLessThan(2_000_000);
  expect(late).not.toContain(sha(photo));
  expect(await storedPhoto(await number)).toBe(sha(photo));
});

test('обрыв и перезагрузка страницы: загрузка продолжается с того же места', async ({ page }) => {
  const photo = await photoInCart(page);
  const id = sha(photo);
  // Первая часть исходника доходит, дальше связь рвётся.
  let broken = true;
  await page.route((url) => url.pathname === '/api/orders/upload', (route) => {
    const part = partOf(route.request());
    return broken && part?.id === id && part.offset > 0 ? route.abort('connectionreset') : route.continue();
  });
  const dropped = page.waitForRequest((r) => partOf(r)?.id === id && partOf(r)!.offset > 0);
  await page.goto('/checkout');
  const reached = partOf(await dropped)!.offset;
  expect(reached).toBeGreaterThan(0);
  const offsets: number[] = [];
  page.on('request', (r) => { const part = partOf(r); if (part?.id === id) offsets.push(part.offset); });
  await fillCheckout(page, undefined, false);
  broken = false;
  await loaded(page);
  expect(Math.min(...offsets)).toBe(reached);
  const number = issuedNumber(page);
  await submit(page);
  await thanks(page);
  expect(await storedPhoto(await number)).toBe(id);
});

test('загруженное уже стёрто с сервера: файл уходит заново, заказ принимается', async ({ page }) => {
  const photo = await photoInCart(page);
  await fillCheckout(page, undefined, false);
  await loaded(page);
  await rm(path.resolve(ORDERS_DIR, '_uploads', sha(photo)));
  const number = issuedNumber(page);
  await submit(page);
  await thanks(page);
  expect(await storedPhoto(await number)).toBe(sha(photo));
});

test('частями сервер не принимает: файлы уходят в самой заявке', async ({ page }) => {
  const photo = await photoInCart(page);
  await page.route((url) => url.pathname === '/api/orders/upload', (route) =>
    (route.request().method() === 'POST' ? route.fulfill({ status: 507, json: { error: 'no_space' } }) : route.continue()));
  await fillCheckout(page, undefined, false);
  const number = issuedNumber(page);
  await submit(page);
  await thanks(page);
  expect(await storedPhoto(await number)).toBe(sha(photo));
});

test.describe('приём частей', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'Только сервер: одного прогона достаточно');
  const data = noisePng(100, 100);
  const url = (q: Record<string, string | number>) => `${SITE}/api/orders/upload?${new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)]))}`;
  const headers = { origin: SITE, 'content-type': 'application/octet-stream' };

  test('часть не с того места не пишется, чужое содержимое не принимается', async ({ request }) => {
    const id = sha(data);
    const half = data.subarray(0, 20_000);
    expect((await request.post(url({ id, offset: 0, size: data.length }), { headers, data: half })).status()).toBe(200);
    const again = await request.post(url({ id, offset: 0, size: data.length }), { headers, data: half });
    expect(again.status()).toBe(409);
    expect(await again.json()).toEqual({ offset: 20_000 });
    const forged = await request.post(url({ id, offset: 20_000, size: data.length }), { headers, data: Buffer.alloc(data.length - 20_000) });
    expect(forged.status()).toBe(409);
    expect(await (await request.get(url({ id }))).json()).toEqual({ offset: 0 });
  });

  test('чужой сайт, плохой номер файла и слишком большие размеры — отказ', async ({ request }) => {
    const id = sha(data);
    const post = async (q: Record<string, string | number>, h = headers, body = data) => (await request.post(url(q), { headers: h, data: body })).status();
    expect(await post({ id, offset: 0, size: data.length }, { ...headers, origin: 'https://example.com' })).toBe(403);
    expect(await post({ id: '../../meta.json', offset: 0, size: data.length })).toBe(400);
    expect(await post({ id, offset: -1, size: data.length })).toBe(400);
    expect(await post({ id, offset: 0, size: 81 * 1024 * 1024 })).toBe(413);
    expect(await post({ id, offset: 0, size: 5 * 1024 * 1024 }, headers, Buffer.alloc(4 * 1024 * 1024 + 1))).toBe(413);
  });
});
