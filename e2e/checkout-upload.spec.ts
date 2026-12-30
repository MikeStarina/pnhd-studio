import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { addToCart, designFilesReady, fillCheckout, noisePng, openConstructor, readStored, solidPng, uploadImage } from './helpers';

/** Отправка заказа с файлами: на медленной связи она идёт минутами — ход виден, зависшая обрывается, лишнее не шлётся. */
const attach = 'input[type=file][multiple]';
const submit = (page: Page) => page.getByRole('button', { name: 'Оформить заказ' });

async function designInCart(page: Page) {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
  await addToCart(page, { M: 1 });
  await designFilesReady(page);
}

test('медленная связь: видно, сколько ушло, и заказ принимается', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Скорость связи задаётся через CDP');
  await designInCart(page);
  await fillCheckout(page, undefined, false);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 50, downloadThroughput: -1, uploadThroughput: 400_000 });
  // Файл добавлен перед самым нажатием: заранее он загрузиться не успел.
  await page.locator(attach).setInputFiles({ name: 'maket.png', mimeType: 'image/png', buffer: noisePng(1000, 1000) });
  await submit(page).click();
  await expect(page.getByRole('button', { name: /^Отправляем файлы, [1-9]\d?\s%$/ })).toBeDisabled({ timeout: 30_000 });
  await expect(page.getByRole('progressbar', { name: 'Отправка файлов' })).toBeVisible();
  await expect(page.getByText(/^Ушло \d+,\d\sиз\s\d+,\d\sМБ\. Не\sзакрывай страницу$/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('upload.png') });
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 90_000 });
});

test('отправка встала: через минуту — ошибка, «Повторить» отправляет заказ', async ({ page }) => {
  await designInCart(page);
  await fillCheckout(page);
  await page.clock.install();
  let hang = true;
  await page.route((url) => url.pathname === '/api/orders', (route) => (hang ? undefined : route.continue()));
  const started = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/orders');
  await submit(page).click();
  // Часы страницы подменены: сборка заявки ждёт их.
  await page.clock.resume();
  await started;
  await page.clock.fastForward(125_000);
  const alert = page.getByRole('alert').filter({ hasText: /Связь оборвалась|Не\sудалось оформить заказ/ });
  await expect(alert).toBeVisible();
  hang = false;
  await alert.getByRole('button', { name: 'Повторить' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
});

test('приложен тот же файл, что в макете: второй раз он не уходит, другой — уходит', async ({ page }) => {
  await designInCart(page);
  await fillCheckout(page, undefined, false);
  await page.locator(attach).setInputFiles([
    { name: 'logo-copy.png', mimeType: 'image/png', buffer: solidPng(1200, 1200, [255, 0, 170]) },
    { name: 'other.png', mimeType: 'image/png', buffer: solidPng(1200, 1200, [0, 0, 170]) },
  ]);
  const issued = page.waitForResponse('**/api/orders/number').then(async (r) => String((await r.json()).number));
  await submit(page).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const { meta } = await readStored(await issued);
  const names = meta.files.map((f) => f.name).filter((name) => /logo|other/.test(name));
  expect(names).toHaveLength(2);
  expect(names.some((name) => name.includes('logo-copy'))).toBe(false);
  expect(names.some((name) => name.includes('other'))).toBe(true);
});

test('сервер не дождался файлов (408): это связь, а не изделие, и заказ можно повторить', async ({ page }) => {
  await designInCart(page);
  await fillCheckout(page);
  await page.route((url) => url.pathname === '/api/orders', (route) => route.fulfill({ status: 408, body: '' }), { times: 1 });
  await submit(page).click();
  const alert = page.getByRole('alert').filter({ hasText: /Связь оборвалась|Не\sудалось оформить заказ/ });
  await alert.getByRole('button', { name: 'Повторить' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
});
