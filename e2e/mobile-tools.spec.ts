import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { mainButton, openConstructor, solidPng, tool, uploadImage } from './helpers';

/**
 * Телефон: изделие на весь экран, внизу строка инструментов. Нажатие по инструменту открывает одну крупную панель;
 * выбранный слой меняет строку на свои инструменты; размеры и нанесение — в окне заказа.
 */

test.beforeEach(() => {
  test.skip(!test.info().project.name.startsWith('mobile'), 'строка инструментов — только на телефоне');
});

const panel = (page: Page) => page.locator('[data-section="tool"]');
const canvasHeight = (page: Page) => page.locator('canvas').first().evaluate((c) => c.getBoundingClientRect().height);

test('инструмент открывает свою панель, повторное нажатие закрывает её и отдаёт место изделию', async ({ page }) => {
  await openConstructor(page);
  // Сначала открыт выбор вещи.
  await expect(tool(page, 'Вещь')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('radiogroup', { name: 'Модель' })).toBeVisible();
  const withPanel = await canvasHeight(page);

  await tool(page, 'Вещь').click();
  await expect(panel(page)).toHaveCount(0);
  await expect.poll(() => canvasHeight(page)).toBeGreaterThan(withPanel + 100);

  // Открыт всегда один инструмент: «Цвет» показывает только цвета.
  await tool(page, 'Цвет').click();
  await expect(page.getByRole('radiogroup', { name: 'Цвет изделия' })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Модель' })).toHaveCount(0);
});

test('без принта «Добавить принт» подсказывает, с чего начать, а окно заказа не открывает', async ({ page }) => {
  await openConstructor(page);
  await tool(page, 'Вещь').click();
  await mainButton(page, /Добавить\sпринт/i).click();
  await expect(page.getByText(/Сначала добавь принт/)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('выбранная надпись меняет строку на свои инструменты; каждый показывает только свою часть настроек', async ({ page }) => {
  await openConstructor(page);
  await tool(page, 'Текст').click();
  await page.keyboard.type('Пинхэд');
  await page.keyboard.press('Escape');

  const bar = page.getByRole('navigation', { name: 'Настройки принта' });
  await expect(bar).toBeVisible();
  await expect(tool(page, 'Шрифт')).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).getByRole('button', { name: 'Montserrat', exact: true })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Изгиб текста дугой' })).toBeHidden();

  await tool(page, 'Стиль').click();
  await expect(page.getByRole('slider', { name: 'Изгиб текста дугой' })).toBeVisible();

  await tool(page, 'Назад').click();
  await expect(page.getByRole('navigation', { name: 'Инструменты' })).toBeVisible();
  await expect(tool(page, 'Слои')).toBeVisible();
});

test('«В корзину» открывает окно заказа с размерами и нанесением; крестик закрывает его', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [230, 50, 50]));
  await tool(page, 'Назад').click();
  await mainButton(page, /^В\sкорзину/i).click();

  const order = page.getByRole('dialog');
  await expect(order.getByRole('button', { name: 'Больше M', exact: true })).toBeVisible();
  await expect(order.getByText('Нанесение')).toBeVisible();
  // Фокус уходит в окно и возвращается на кнопку, которой его открыли.
  await expect(order.getByRole('button', { name: 'Закрыть' })).toBeFocused();
  await order.getByRole('button', { name: 'Закрыть' }).click();
  await expect(order).toHaveCount(0);
  await expect(mainButton(page, /^В\sкорзину/i)).toBeFocused();
});

/** Щипок двумя пальцами через протокол Chrome: пальцы симметрично от центра (cx, cy), расстояние d0 → d1 по горизонтали. */
async function pinch(page: Page, cx: number, cy: number, d0: number, d1: number) {
  const cdp = await page.context().newCDPSession(page);
  const at = (d: number) => [{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(d0) });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d0 + ((d1 - d0) * i) / 8) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/** Масштаб холста, ширина принта и ширина вещи на экране. */
const stageState = (page: Page) => page.evaluate(() => {
  type Node = { getClientRect(): { x: number; y: number; width: number; height: number } };
  const stage = (window as unknown as { Konva: { stages: Array<{ scaleX(): number; find(s: string): Node[]; container(): HTMLElement }> } }).Konva.stages[0];
  const r = stage.find('.design')[0].getClientRect();
  const box = stage.container().getBoundingClientRect();
  return { k: stage.scaleX(), w: r.width, garment: stage.find('.bg')[0].getClientRect().width, cx: box.left + r.x + r.width / 2, cy: box.top + r.y + r.height / 2, bottom: box.bottom, mid: box.left + box.width / 2 };
});

test('щипок на пустом месте отдаляет изделие, на принте — меняет принт', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [230, 50, 50]));
  // Принт выбран — камера приблизилась к нему.
  await expect.poll(async () => (await stageState(page)).k).toBeGreaterThan(1.2);
  await page.waitForTimeout(600);
  const start = await stageState(page);

  // Пустое место у нижнего края холста: изделие отдаляется, но не мельче целиком.
  await pinch(page, start.mid, start.bottom - 40, 160, 40);
  await expect.poll(async () => (await stageState(page)).k).toBeLessThan(start.k * 0.8);
  expect((await stageState(page)).k).toBeGreaterThanOrEqual(1);

  // На принте: принт растёт, вещь на экране того же размера. Коэффициент холста не сравниваем: крупный принт
  // показывает предупреждение о качестве, холст становится ниже, и коэффициент пересчитывается под ту же ширину вещи.
  await page.waitForTimeout(600);
  const zoomed = await stageState(page);
  await pinch(page, zoomed.cx, zoomed.cy, 40, 80);
  await expect.poll(async () => (await stageState(page)).w).toBeGreaterThan(zoomed.w * 1.3);
  await page.waitForTimeout(400);
  expect(Math.abs((await stageState(page)).garment - zoomed.garment)).toBeLessThan(2);
});
