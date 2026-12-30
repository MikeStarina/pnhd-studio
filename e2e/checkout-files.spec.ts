import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  acceptedNumber, addToCart, designFilesReady, fillCheckout, noisePng, openConstructor, readStored, solidPng, tool, uploadImage,
} from './helpers';

/**
 * Шаг «Файлы для печати»: список того, что сайт сам взял из макета, вместо пустого поля загрузки.
 * «в заказе» — файл войдёт в заказ; пока не загружен, не готов или потерян, отметки нет.
 */
const PINK: [number, number, number] = [255, 0, 170];
const rows = (page: Page) => page.getByRole('list', { name: /^Файлы\sв\sзаказе/ }).getByRole('listitem');
const toggle = (page: Page) => page.getByRole('button', { name: /^Есть исходник от\sдизайнера: PSD, AI, PDF$/ });
const zone = (page: Page) => page.getByText('Приложить файл', { exact: true });
const attach = 'input[type=file][multiple]';
/** Снимок шага для просмотра глазами: блок проявляется при прокрутке, поэтому сначала ждём. */
async function shot(page: Page, name: string) {
  const step = page.getByRole('group', { name: /Файлы для печати/ });
  await step.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await step.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

async function designInCart(page: Page, png = solidPng(1200, 1200, PINK)) {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', png);
  await addToCart(page, { M: 1 });
}

test('два изделия: видно, что уже в заказе, а поле загрузки открывается ссылкой с клавиатуры', async ({ page, browserName }) => {
  await designInCart(page);
  await designFilesReady(page);
  // Второе изделие — копия первого: картинки у них общие, ключ записан в самой позиции.
  await page.evaluate(() => {
    const [design] = JSON.parse(localStorage.getItem('cart-designs')!);
    localStorage.setItem('cart-designs', JSON.stringify([design, { ...design, id: `d-${Date.now()}-copy`, garment: { ...design.garment, name: 'Футболка вторая' } }]));
  });
  await page.goto('/checkout');
  await expect(page.getByText(/^Взяли из\sтвоего макета\. Ещё раз загружать не\sнужно$/)).toBeVisible();
  await expect(rows(page)).toHaveText([/Перед.*logo\.png.*в\sзаказе/, /Перед.*logo\.png.*в\sзаказе/]);
  await expect(page.getByRole('list', { name: /^Файлы\sв\sзаказе: Футболка вторая$/ }).getByRole('listitem')).toHaveCount(1);
  await expect(rows(page).first().locator('img')).toBeVisible();
  await expect(zone(page)).toBeHidden();
  await shot(page, 'closed');

  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(zone(page)).toBeVisible();
  // Safari без настройки системы обходит по Tab только поля ввода, остальное — по Option+Tab.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(page.locator(attach)).toBeFocused();
  await shot(page, 'open');
});

test('приложена та же картинка, что в макете: подсказка рядом с ней, у другой подсказки нет', async ({ page }) => {
  await designInCart(page);
  await page.goto('/checkout');
  await toggle(page).click();
  await page.locator(attach).setInputFiles([
    { name: 'logo-copy.png', mimeType: 'image/png', buffer: solidPng(1200, 1200, PINK) },
    { name: 'other.png', mimeType: 'image/png', buffer: solidPng(1200, 1200, [0, 0, 170]) },
  ]);
  const attached = page.getByRole('list', { name: 'Приложенные файлы' }).getByRole('listitem');
  await expect(attached.filter({ hasText: 'logo-copy.png' })).toContainText(/Эта картинка уже в\sзаказе/);
  await expect(attached.filter({ hasText: 'other.png' })).not.toContainText('Эта картинка');
  // Поле свернули — приложенное осталось на виду.
  await toggle(page).click();
  await expect(zone(page)).toBeHidden();
  await expect(attached).toHaveCount(2);
  await shot(page, 'known');
});

test('файл грузится: проценты вместо отметки, высота строки не меняется', async ({ page }) => {
  await designInCart(page, noisePng(1100, 1100));
  await designFilesReady(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  // Первые части доходят, остальные ждут: файл стоит на середине.
  await page.route((url) => url.pathname === '/api/orders/upload' && Number(url.searchParams.get('offset')) > 0, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/checkout');
  await expect(rows(page)).toHaveText(/logo\.png.*загружаем [1-9]\d?\s%$/);
  await expect(rows(page)).not.toContainText(/в\sзаказе/);
  const height = (await rows(page).boundingBox())!.height;
  await shot(page, 'loading');
  release();
  await expect(rows(page)).toContainText(/в\sзаказе/, { timeout: 30_000 });
  expect((await rows(page).boundingBox())!.height).toBe(height);
});

test('частями сервер не принимает: файл всё равно в заказе — он уходит в самой заявке', async ({ page }) => {
  await designInCart(page, noisePng(600, 600));
  await designFilesReady(page);
  await page.route((url) => url.pathname === '/api/orders/upload', (route) =>
    (route.request().method() === 'POST' ? route.fulfill({ status: 507, json: { error: 'no_space' } }) : route.continue()));
  await fillCheckout(page, undefined, false);
  await expect(rows(page)).toContainText(/в\sзаказе/);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  expect((await readStored(await number())).meta.files.some((f) => f.name.includes('logo'))).toBe(true);
});

test('файлы ещё собираются или не собрались: отметки нет, «Собрать ещё раз» помогает', async ({ page }) => {
  let mode: 'hold' | 'fail' | 'ok' = 'hold';
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/design-renderer/, async (route) => {
    if (mode === 'hold') await held;
    await (mode === 'ok' ? route.continue() : route.abort());
  });
  await designInCart(page);
  // Переходами сайта, как покупатель: полная загрузка страницы оборвала бы файл холста.
  await page.getByRole('dialog', { name: 'Добавлено в корзину' }).getByRole('button', { name: 'Перейти в корзину' }).click();
  await page.getByRole('link', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/checkout$/, { timeout: 60_000 });
  await expect(rows(page)).toContainText('готовим…');
  await shot(page, 'pending');
  mode = 'fail';
  release();
  await expect(rows(page)).toContainText(/не\sготов/);
  await shot(page, 'failed');
  mode = 'ok';
  await page.getByRole('button', { name: 'Собрать ещё раз' }).click();
  await expect(rows(page)).toContainText(/в\sзаказе/, { timeout: 60_000 });
});

test('картинка пропала из браузера: «в заказе» не пишем, говорим, что делать', async ({ page }) => {
  await designInCart(page);
  await designFilesReady(page);
  await page.goto('/cart');
  await page.evaluate(() => new Promise<void>((resolve) => {
    const open = indexedDB.open('pnhd-cart-designs');
    open.onsuccess = () => {
      const store = open.result.transaction('assets', 'readwrite').objectStore('assets');
      const keys = store.getAllKeys();
      keys.onsuccess = () => {
        for (const key of keys.result) if (String(key).includes('original_')) store.delete(key);
        store.transaction.oncomplete = () => { open.result.close(); resolve(); };
      };
    };
  }));
  await page.goto('/checkout');
  await expect(rows(page)).toContainText(/не\sнайден/);
  await expect(page.getByText(/Макет не\sсохранился в\sбраузере/)).toBeVisible();
  await shot(page, 'missing');
});

test('только надпись: файла клиента нет, в строке — откуда принт', async ({ page, isMobile }) => {
  await openConstructor(page);
  await (isMobile ? tool(page, 'Текст') : page.getByRole('button', { name: 'Добавить текст' })).click();
  await page.locator('textarea[data-canvas-text]').fill('Пример');
  await page.keyboard.press('Escape');
  await addToCart(page, { M: 1 });
  await designFilesReady(page);
  await page.goto('/checkout');
  await expect(rows(page)).toHaveText(/Перед.*Надпись из\sконструктора.*в\sзаказе/, { timeout: 60_000 });
  await shot(page, 'text');
});

test('нечёткая картинка: «Приложи её» раскрывает поле и ставит на него фокус', async ({ page }) => {
  await designInCart(page, solidPng(200, 200, [230, 20, 20]));
  await page.goto('/checkout');
  await expect(zone(page)).toBeHidden();
  await page.getByRole('button', { name: /^Приложи её$/ }).click();
  await expect(zone(page)).toBeVisible();
  await expect(page.locator(attach)).toBeFocused();
  await shot(page, 'blurry');
});
