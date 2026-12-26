import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './fixtures';
import { MAIL_DIR } from '../playwright.config';
import { acceptedNumber, addToCart, fillCheckout, isSite, openConstructor, readStored, solidPng, storedCount, uploadImage } from './helpers';

/**
 * Приём заявки сервером: повтор той же заявки, одновременные отправки, много картинок клиента, письмо покупателю.
 * Заявки шлются прямо в API так же, как их шлёт оформление; каталог — живой.
 */
const CATALOG_API = process.env.NEXT_PUBLIC_PNHD_API_URL || 'https://api.pnhd.ru';
const CONTACTS = { name: 'Тест', phone: '9001234567', email: 'autotest@example.com', delivery: 'pickup', consent: true };
const PICKUP = { kind: 'pickup', text: '', price: 0 };

interface ApiProduct { _id: string; name: string; type: string; price: number; isForPrinting?: boolean; sizes: Array<{ name: string }> }

/** Футболка REGULAR с размером M из живого каталога: сервер сверяет заявку с ним. */
async function tshirt(request: APIRequestContext): Promise<string> {
  const { data } = (await (await request.get(`${CATALOG_API}/api/products`)).json()) as { data: ApiProduct[] };
  const found = data.find((p) => p.isForPrinting && p.type === 'tshirt' && p.price > 0 && /REGULAR/.test(p.name) && p.sizes.some((s) => s.name === 'M'));
  if (!found) throw new Error('в каталоге нет футболки REGULAR с размером M');
  return found._id;
}

const issueNumber = async (request: APIRequestContext) => String((await (await request.post('/api/orders/number')).json()).number);

/** Заявка на одну футболку M с принтом на груди; `extra` дополняет поле order, `files` — файлы заявки. */
async function postOrder(
  request: APIRequestContext, number: string,
  extra: Record<string, unknown> = {}, files: Record<string, { name: string; mimeType: string; buffer: Buffer }> = {},
) {
  const productId = await tshirt(request);
  return request.post('/api/orders', {
    multipart: {
      order: JSON.stringify({
        number, method: 'dtf', lines: [{ productId, sizes: { M: 1 } }], printSizes: [{ side: 'front', wCm: 10, hCm: 10 }],
        contacts: CONTACTS, clientId: '', ...extra,
      }),
      print_front: { name: 'print.png', mimeType: 'image/png', buffer: solidPng(400, 400, [255, 0, 170]) },
      ...files,
    },
  });
}

/** Письма, в которых упомянута заявка. */
async function mailsFor(number: string): Promise<Array<{ to: string; text: string }>> {
  const names = await readdir(path.resolve(MAIL_DIR)).catch(() => []);
  const mails = await Promise.all(names.map(async (n) => JSON.parse(await readFile(path.resolve(MAIL_DIR, n), 'utf8')) as { to: string; text: string }));
  return mails.filter((m) => m.text.includes(number));
}

test('повтор заявки узнаётся, даже если Метрика ответила только со второй попытки', async ({ request }) => {
  const number = await issueNumber(request);
  const first = await postOrder(request, number, { clientId: '' });
  expect(await first.json()).toMatchObject({ ok: true, number });
  const before = await storedCount();

  // Ответ на первую попытку потерялся, покупатель нажал «Повторить», и счётчик уже отдал свой номер посетителя.
  const again = await postOrder(request, number, { clientId: '1733912345123456789' });
  expect(await again.json()).toMatchObject({ ok: true, number, duplicate: true });
  expect(await storedCount()).toBe(before);
});

test('две одновременные отправки одной заявки дают одну заявку', async ({ request }) => {
  const number = await issueNumber(request);
  const before = await storedCount();
  const answers = await Promise.all([postOrder(request, number), postOrder(request, number)]);
  const bodies = await Promise.all(answers.map((a) => a.json() as Promise<{ ok: boolean; number: string; duplicate?: boolean }>));
  expect(bodies.map((b) => b.number)).toEqual([number, number]);
  expect(bodies.filter((b) => b.duplicate)).toHaveLength(1);
  expect(await storedCount()).toBe(before + 1);
});

test('больше ста картинок клиента заявку не роняют', async ({ request }) => {
  const res = await postOrder(request, await issueNumber(request), {}, {
    original_100: { name: 'photo.png', mimeType: 'image/png', buffer: solidPng(10, 10, [0, 0, 0]) },
  });
  expect(res.status()).toBe(200);
});

test('детская футболка заказывается: длинное название размера доходит целиком', async ({ request }) => {
  const { data } = (await (await request.get(`${CATALOG_API}/api/products`)).json()) as { data: ApiProduct[] };
  const kids = data.find((p) => p.isForPrinting && /KIDS/.test(p.name))!;
  expect(kids.sizes.map((s) => s.name)).toContain('12-14 лет 140-146 см');
  const number = await issueNumber(request);
  const res = await postOrder(request, number, {
    lines: [{ productId: kids._id, sizes: { '10-12 лет 128-134 см': 1, '12-14 лет 140-146 см': 2 } }],
  });
  expect(await res.json()).toMatchObject({ ok: true, number });
  const { meta } = await readStored(number);
  expect(meta.order.lines[0].sizes).toEqual([['10-12 лет 128-134 см', 1], ['12-14 лет 140-146 см', 2]]);
});

test('покупатель собрал детскую футболку в конструкторе и оформил заказ', async ({ page }) => {
  await openConstructor(page);
  await page.goto('/constructor?product=futbolka-kids-chernaya');
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
  await addToCart(page, { '12-14 лет 140-146 см': 1 });
  await fillCheckout(page);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const { meta } = await readStored(await number());
  expect(meta.order.lines[0].sizes).toEqual([['12-14 лет 140-146 см', 1]]);
});

test('модель переименовали, пока изделие лежало в корзине: заказ оформляется', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
  await addToCart(page, { M: 1 });
  // id модели собирается из названия: у позиции, добавленной до переименования, он прежний.
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('cart-designs') ?? '[]');
    list[0].garment.id = 'tshirt:футболка прежнее название';
    localStorage.setItem('cart-designs', JSON.stringify(list));
  });

  await fillCheckout(page);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const { meta } = await readStored(await number());
  expect(meta.order.qty).toBe(1);
});

/** Начало JPEG: по нему сервер узнаёт формат, целая картинка ему не нужна. */
const JPEG_HEAD = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

test('JPG с расширением .png приходит менеджеру как .jpg', async ({ request }) => {
  const number = await issueNumber(request);
  const res = await postOrder(request, number, {}, {
    original_0: { name: 'photo.png', mimeType: 'image/png', buffer: JPEG_HEAD },
  });
  expect(await res.json()).toMatchObject({ ok: true, number });
  const { meta } = await readStored(number);
  expect(meta.files.map((f) => f.name)).toContain(`${number}_0_photo.jpg`);
});

test('SVG с длинным заголовком до рисунка принимается', async ({ request }) => {
  const number = await issueNumber(request);
  const svg = `<?xml version="1.0"?><!--${'x'.repeat(10_000)}--><svg xmlns="http://www.w3.org/2000/svg"/>`;
  const res = await postOrder(request, number, {}, {
    original_0: { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) },
  });
  expect(await res.json()).toMatchObject({ ok: true, number });
  const { meta } = await readStored(number);
  expect(meta.files.map((f) => f.name)).toContain(`${number}_0_logo.svg`);
});

test('нераспознанная картинка клиента заявку не роняет: менеджер видит её имя', async ({ request }) => {
  const number = await issueNumber(request);
  const res = await postOrder(request, number, {}, {
    original_0: { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('<html>not an image</html>') },
  });
  expect(await res.json()).toMatchObject({ ok: true, number });
  const { meta } = await readStored(number);
  expect(meta.order.rejectedFiles).toEqual(['photo.png']);
  expect(meta.files.filter((f) => f.name.includes('photo'))).toEqual([]);
});

test('покупатель загрузил JPG с расширением .png и оформил заказ', async ({ page }) => {
  await openConstructor(page);
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1600;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff00aa';
    ctx.fillRect(0, 0, 1600, 1600);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  await uploadImage(page, 'photo.png', Buffer.from(jpeg, 'base64'));
  await addToCart(page, { M: 1 });
  await fillCheckout(page);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const { meta } = await readStored(await number());
  expect(meta.files.filter((f) => f.name.endsWith('_photo.jpg'))).toHaveLength(1);
});

test('письмо по заявке уходит только с почтой из неё: чужой запрос его не шлёт и не тратит', async ({ request }) => {
  const number = await issueNumber(request);
  expect((await postOrder(request, number)).ok()).toBe(true);

  // Номера идут подряд: подобрать чужой можно, а почту из заявки — нет.
  const stranger = await request.post('/api/orders/confirm', { data: { email: 'stranger@example.com', designs: [number], catalog: null, delivery: PICKUP } });
  expect(await stranger.json()).toMatchObject({ ok: true, sent: false });
  expect(await mailsFor(number)).toHaveLength(0);

  // Письмо покупателю после этого уходит как обычно.
  const owner = await request.post('/api/orders/confirm', { data: { email: 'Autotest@Example.com ', designs: [number], catalog: null, delivery: PICKUP } });
  expect(await owner.json()).toMatchObject({ ok: true, sent: true });
  await expect.poll(() => mailsFor(number).then((m) => m.length)).toBe(1);
});

test('позиция корзины с размерами других моделей (добавлена до 25.11) оформляется', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
  await addToCart(page, { M: 1 });
  // Так лежат позиции, добавленные до 25.11: в количествах — и размеры других моделей, которые трогали в конструкторе.
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('cart-designs') ?? '[]');
    list[0].quantities['000000000000000000000000'] = { L: 2 };
    localStorage.setItem('cart-designs', JSON.stringify(list));
  });

  await fillCheckout(page);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const { meta } = await readStored(await number());
  expect(meta.order.qty).toBe(1);
});

test('сервер не принял содержимое заявки: оформление не зовёт повторить, а ведёт к контактам', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
  await addToCart(page, { M: 1 });
  await page.route((url) => url.pathname === '/api/orders' && isSite(url), (route) =>
    route.fulfill({ status: 400, json: { ok: false, error: 'bad_file_field' } }));

  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const alert = page.getByRole('alert').filter({ hasText: /принять\sизделие/ });
  await expect(alert).toContainText('оформим его вручную');
  await expect(alert.getByRole('link', { name: 'Контакты' })).toHaveAttribute('href', '/contacts');
  await expect(alert.getByRole('button', { name: 'Повторить' })).toHaveCount(0);
});
