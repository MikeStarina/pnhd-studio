import { appendFile, mkdir, open } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { acceptedNumber, addToCart, designFilesReady, fillCheckout, openConstructor, readStored, solidPng, uploadImage } from './helpers';

/**
 * Места, где оформление заводило покупателя в тупик: сервер отказывал из-за того, о чём страница заранее не говорила,
 * или повтор той же отправки помочь не мог.
 */
const filesField = 'input[type=file][multiple]';
const attached = 'Приложенные файлы';

/** Файл нужного размера на диске: Playwright не передаёт из памяти больше 50 МБ. */
async function fileOnDisk(path: string, mb: number) {
  await mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  const file = await open(path, 'w');
  await file.write('%PDF-1.6\n');
  await file.truncate(mb * 1024 * 1024);
  await file.close();
  return path;
}

async function oneDesign(page: Parameters<typeof openConstructor>[0]) {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
  await addToCart(page, { M: 1 });
}

test('одиннадцать изделий со своим принтом: заказ уходит целиком', async ({ page }) => {
  // Сервер собирает PDF печати на каждое изделие: под нагрузкой первая заявка занимает до минуты.
  test.setTimeout(240_000);
  await oneDesign(page);
  await designFilesReady(page);
  // Картинки у копий общие: ключ в хранилище записан в самой позиции.
  await page.evaluate(() => {
    const [design] = JSON.parse(localStorage.getItem('cart-designs') ?? '[]');
    localStorage.setItem('cart-designs', JSON.stringify([design, ...Array.from({ length: 10 }, (_, i) => ({ ...design, id: `d-${Date.now()}-copy${i}` }))]));
  });
  const accepted: string[] = [];
  page.on('requestfinished', async (r) => {
    if (r.method() !== 'POST' || new URL(r.url()).pathname !== '/api/orders') return;
    if ((await r.response())?.ok()) accepted.push(r.url());
  });
  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 150_000 });
  expect(accepted).toHaveLength(2);
  const numbers: string[] = await page.evaluate(() => JSON.parse(sessionStorage.getItem('checkout-numbers') ?? '[]'));
  const stored = await Promise.all(numbers.map(readStored));
  expect(stored.map(({ meta }) => meta.order.qty)).toEqual([10, 1]);
  // Каждая заявка — своя сделка: по пометке менеджер видит, что заказ один, и находит остальное.
  expect(stored[0].meta.order.contacts.comment).toContain('Большой заказ: часть 1 из 2, продолжение в следующей заявке');
  expect(stored[1].meta.order.contacts.comment).toContain(`Большой заказ: часть 2 из 2, начало в заявке № ${numbers[0]}`);
});

test('файлы для печати тяжелее общего предела: страница говорит об этом сразу', async ({ page }, info) => {
  await oneDesign(page);
  await fillCheckout(page, undefined, false);
  const paths = await Promise.all([1, 2, 3, 4, 5].map((n) => fileOnDisk(info.outputPath(`макет-${n}.pdf`), 45)));
  await page.locator(filesField).setInputFiles(paths);
  await expect(page.getByRole('list', { name: attached }).getByRole('listitem')).toHaveCount(3);
  await expect(page.getByText(/макет-5\.pdf: все файлы вместе больше 150\sМБ/)).toBeVisible();
});

test('приложенный файл изменили на диске: страница просит приложить его заново', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'WebKit в Playwright читает файл из своей копии');
  await oneDesign(page);
  await fillCheckout(page, undefined, false);
  const path = await fileOnDisk(info.outputPath('макет.pdf'), 1);
  await page.locator(filesField).setInputFiles(path);
  await appendFile(path, 'правка');
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByText(/макет\.pdf: файл изменился/)).toBeVisible();

  await page.locator(filesField).setInputFiles(path);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
});

test('фото HEIC принимается файлом для печати', async ({ page }) => {
  await oneDesign(page);
  await fillCheckout(page, undefined, false);
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(64)]);
  await page.locator(filesField).setInputFiles({ name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: heic });
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const { meta } = await readStored(await number());
  expect(meta.order.rejectedFiles).toEqual([]);
  expect(meta.files.map((f) => f.name).filter((name) => name.endsWith('.heic'))).toHaveLength(1);
});
