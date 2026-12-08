import { expect, test } from './fixtures';
import { type Page } from '@playwright/test';
import { solidPng, uploadImage } from './helpers';

/**
 * Холст (Konva) приходит отдельным файлом и появляется позже кнопки «В корзину».
 * Нажатие до его появления не теряется: кнопка показывает ожидание, изделие ложится в корзину, как только холст готов.
 */

/** Файл холста: в dev-сборке его имя содержит путь модуля. */
const STAGE_CHUNK = /DesignStage/;

/**
 * Наружу тест только читает каталог и картинки pnhd: остальное (счётчики, любые отправки) обрывается.
 * Чтение идёт через сам тест: живой API отвечает браузеру не с каждого локального порта.
 * Возвращает список попыток что-то отправить — он должен остаться пустым.
 */
async function readOnlyOutside(page: Page): Promise<string[]> {
  const sent: string[] = [];
  // Только сетевые адреса: blob: загруженной картинки WebKit тоже проводит через перехват.
  await page.route((url) => url.protocol.startsWith('http') && url.hostname !== 'localhost', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const pnhd = /(^|\.)pnhd\.ru$/.test(url.hostname);
    if (pnhd && request.method() === 'GET') {
      const response = await route.fetch();
      return route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } });
    }
    if (pnhd) sent.push(`${request.method()} ${url.pathname}`);
    return route.abort();
  });
  return sent;
}

/** Товар из корзины → «Нанести принт» → картинка: после перезагрузки главная кнопка сразу «В корзину». */
async function designFromCart(page: Page) {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await page.goto('/cart');
  await page.getByRole('main').getByRole('link', { name: 'Нанести принт', exact: true }).click();
  await expect(page.getByText(/^1\sшт\sпо\s/)).toBeVisible({ timeout: 60_000 });
  await uploadImage(page, 'logo.png', solidPng(700, 700, [250, 120, 0]));
  await page.waitForTimeout(1200); // черновик сохраняется через 800 мс после правки
}

const cartDesigns = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('cart-designs') ?? '[]') as unknown[]).length);

test('«В корзину» до появления холста: нажатие не теряется, изделие ложится в корзину один раз', async ({ page, isMobile }) => {
  const sent = await readOnlyOutside(page);
  await designFromCart(page);

  // Файл холста придерживаем: кнопка уже на экране, холста ещё нет.
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let requested = 0;
  await page.route(STAGE_CHUNK, async (route) => {
    requested += 1;
    await held;
    await route.continue();
  });
  // Событие load ждёт и придержанный файл — перезагрузку считаем законченной по разметке.
  await page.reload({ waitUntil: 'domcontentloaded' });
  if (isMobile) await page.getByRole('button', { name: 'К\u00a0принту', exact: true }).click({ timeout: 60_000 });
  const add = page.getByRole('button', { name: 'В корзину', exact: true });
  await expect(add).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => requested).toBeGreaterThan(0);
  await expect(page.locator('canvas')).toHaveCount(0);

  await add.click();
  const busy = page.getByRole('button', { name: 'Сохраняем…', exact: true });
  await expect(busy).toHaveAttribute('aria-busy', 'true');
  // Второе нажатие во время ожидания вторую позицию не создаёт.
  await busy.click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toHaveCount(0);

  release();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 1' })).toBeVisible();
  expect(await cartDesigns(page)).toBe(1);
  expect(sent).toEqual([]);
});

test('ушёл с шага, пока холст грузится: отложенное нажатие отменяется', async ({ page, isMobile }) => {
  const sent = await readOnlyOutside(page);
  await designFromCart(page);

  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(STAGE_CHUNK, async (route) => {
    await held;
    await route.continue();
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  if (isMobile) await page.getByRole('button', { name: 'К\u00a0принту', exact: true }).click({ timeout: 60_000 });
  const add = page.getByRole('button', { name: 'В корзину', exact: true });
  await expect(add).toBeVisible({ timeout: 60_000 });
  await add.click();
  await expect(page.getByRole('button', { name: 'Сохраняем…', exact: true })).toBeVisible();

  // Открыли готовые принты — добавлять в корзину за спиной у окна нельзя.
  await page.getByRole('button', { name: /Готовые\sпринты/ }).click();
  await expect(page.getByRole('button', { name: 'Сохраняем…', exact: true })).toHaveCount(0);

  release();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toHaveCount(0);
  expect(await cartDesigns(page)).toBe(0);
  expect(sent).toEqual([]);
});

test('холст не загрузился: сообщение и «Загрузить заново», после второй неудачи — «Обновить страницу»', async ({ page, isMobile }) => {
  const sent = await readOnlyOutside(page);
  await designFromCart(page);

  let failing = true;
  await page.route(STAGE_CHUNK, (route) => (failing ? route.abort() : route.continue()));
  await page.reload();
  if (isMobile) await page.getByRole('button', { name: 'К\u00a0принту', exact: true }).click({ timeout: 60_000 });
  const add = page.getByRole('button', { name: 'В корзину', exact: true });
  await expect(add).toBeVisible({ timeout: 60_000 });
  const failed = page.getByRole('alert').filter({ hasText: 'Редактор не\u00a0загрузился' });
  await expect(failed).toBeVisible({ timeout: 60_000 });

  // Нажатие без холста не оставляет кнопку в вечном ожидании.
  await add.click();
  await expect(failed).toBeVisible();
  await expect(add).toBeVisible();
  await expect(page.getByRole('button', { name: 'Сохраняем…', exact: true })).toHaveCount(0);

  // Повтор тоже не удался (файла может уже не быть после выкладки) — предлагаем обновить страницу.
  await failed.getByRole('button', { name: 'Загрузить заново' }).click();
  const reload = failed.getByRole('button', { name: 'Обновить страницу' });
  await expect(reload).toBeVisible({ timeout: 60_000 });
  // Кнопка одна: с «Повторить» из истории действий её не спутать.
  await expect(failed.getByRole('button')).toHaveCount(1);

  failing = false;
  await reload.click();
  if (isMobile) await page.getByRole('button', { name: 'К\u00a0принту', exact: true }).click({ timeout: 60_000 });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await add.click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible({ timeout: 90_000 });
  expect(await cartDesigns(page)).toBe(1);
  expect(sent).toEqual([]);
});
