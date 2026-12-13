import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { addToCart, dragLayer, layerCount, openConstructor, openSizes, solidPng, uploadImage } from './helpers';

const agreed = (page: Page) => page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));

/** Положение слоёв дизайна на холсте, по порядку узлов. */
const layerRects = (page: Page) => page.evaluate(() => {
  type Node = { getClientRect(): { x: number; y: number } };
  const stage = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[] }> } }).Konva.stages[0];
  return stage.find('.design').map((n) => n.getClientRect()).map(({ x, y }) => ({ x, y }));
});

test('после «В корзину» черновик не хранит отправленные размеры', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  await openSizes(page);
  const plus = page.getByRole('button', { name: 'Больше M', exact: true });
  await plus.scrollIntoViewIfNeeded();
  await plus.click();
  await plus.click();
  await page.waitForTimeout(1200); // черновик с размерами успевает сохраниться до нажатия
  await page.getByRole('button', { name: 'В корзину', exact: true }).last().click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible({ timeout: 90_000 });

  const saved = () => page.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem('pnhd-constructor-draft:1') ?? 'null') as { layers: unknown[]; quantities: Record<string, Record<string, number>> } | null;
    return draft && { layers: draft.layers.length, qty: Object.values(draft.quantities).flatMap((sizes) => Object.values(sizes)).reduce((sum, n) => sum + n, 0) };
  });
  await expect.poll(saved).toEqual({ layers: 1, qty: 0 });
});

test('брошенная правка позиции не перекрывает количество, изменённое в корзине', async ({ page, isMobile }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await page.getByRole('dialog', { name: 'Добавлено в корзину' }).getByRole('button', { name: 'Перейти в корзину' }).click();
  const item = page.getByRole('listitem').filter({ hasText: 'свой принт' });

  // Правку начали и бросили: её черновик остался.
  await item.getByRole('link', { name: 'Изменить принт' }).click();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => layerCount(page), { timeout: 60_000 }).toBe(1);
  await uploadImage(page, 'second.png', solidPng(600, 600, [20, 200, 60]));
  await page.waitForTimeout(1200);

  await page.goto('/cart');
  await item.getByRole('button', { name: /^Добавить\sM/ }).click();
  await expect(item.getByText('2 шт.')).toBeVisible();

  await item.getByRole('link', { name: 'Изменить принт' }).click();
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  // Телефон строку «2 шт по …» не показывает: количество видно в окне заказа.
  const line = page.getByText(/^2\sшт\sпо\s/).first();
  await (isMobile ? expect(line).toBeAttached({ timeout: 60_000 }) : expect(line).toBeVisible({ timeout: 60_000 }));
  await expect.poll(() => layerCount(page)).toBe(1);
  if (!isMobile) return;
  await openSizes(page);
  await expect(page.getByLabel('Количество M', { exact: true })).toHaveValue('2');
});

test('каталог не загрузился: понятный текст и «Загрузить заново»', async ({ page }) => {
  await agreed(page);
  await page.route('**/api/products', (route) => route.abort());
  await page.goto('/constructor');
  await expect(page.getByText('Каталог не загрузился. Проверь интернет и попробуй ещё раз.')).toBeVisible({ timeout: 60_000 });

  await page.unroute('**/api/products');
  await page.getByRole('alert').getByRole('button', { name: 'Загрузить заново' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Каталог не загрузился. Проверь интернет и попробуй ещё раз.')).toHaveCount(0);
});

test('клавиши удаления и отмены не действуют под открытым окном', async ({ page, isMobile }) => {
  test.skip(isMobile, 'горячие клавиши — на компьютере');
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));

  await page.getByRole('button', { name: /^Фото вживую/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  expect(await layerCount(page)).toBe(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  // Выбор слоя Escape под окном не снял: Delete после закрытия окна удаляет слой.
  await page.keyboard.press('Delete');
  await expect.poll(() => layerCount(page)).toBe(0);

  // Отмена под окном удалённый слой не возвращает.
  await page.getByRole('button', { name: /^Фото вживую/ }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await page.waitForTimeout(300);
  expect(await layerCount(page)).toBe(0);
});

test('файл, брошенный на холст, встаёт новым слоем, а не в окно шаблона после отменённого выбора фото', async ({ page, isMobile, browserName }) => {
  test.skip(isMobile || browserName !== 'chromium', 'перетаскивание файла — на компьютере; событие с файлом собирает только Chromium');
  await agreed(page);
  await page.goto('/constructor?template=polaroid');
  await expect.poll(() => layerCount(page), { timeout: 60_000 }).toBeGreaterThan(1);
  const before = await layerCount(page);

  await page.getByRole('button', { name: /Место под фото/ }).first().click();
  // Диалог выбора файла закрыли, ничего не выбрав.
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Вставить своё фото/ }).first().click();
  await chooser;

  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([bytes], 'drop.png', { type: 'image/png' }));
    document.querySelector('[data-canvas-zoom] canvas')!.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
  }, solidPng(600, 600, [20, 200, 60]).toString('base64'));
  await expect.poll(() => layerCount(page)).toBe(before + 1);
});

test('скрытый слой готового принта двигается вместе с принтом', async ({ page, isMobile }) => {
  test.skip(isMobile, 'список слоёв с глазом рядом с холстом — на компьютере');
  await agreed(page);
  await page.goto('/constructor?template=polaroid-trio');
  await expect.poll(() => layerCount(page), { timeout: 60_000 }).toBeGreaterThan(2);
  const was = await layerRects(page);

  await page.getByRole('button', { name: 'Скрыть', exact: true }).first().click();
  await expect.poll(() => layerCount(page)).toBe(was.length - 1);
  await dragLayer(page, 0, 0.4, 0.4);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Показать', exact: true }).click();
  await expect.poll(() => layerCount(page)).toBe(was.length);

  const now = await layerRects(page);
  const shifts = now.map((r, i) => Math.round(r.x - was[i].x));
  expect(Math.max(...shifts) - Math.min(...shifts)).toBeLessThanOrEqual(1);
  expect(Math.abs(shifts[0])).toBeGreaterThan(5);
});
