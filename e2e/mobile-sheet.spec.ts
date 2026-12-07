import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { mainButton, openConstructor, solidPng, uploadImage } from './helpers';

/**
 * Телефон: пока редактируют принт, лист с настройками сворачивается свайпом вниз до шапки с «Готово» —
 * холст получает почти весь экран. Свайп вверх возвращает лист.
 */

test.beforeEach(() => {
  test.skip(!test.info().project.name.startsWith('mobile'), 'лист с ручкой — только на телефоне');
});

/** Ручка листа: подпись зависит от положения. */
const grip = (page: Page) => page.getByRole('button', { name: /(Развернуть|Свернуть) панель|Настройки принта: развернуть/ });

/** Свайп по ручке листа на dy пикселей; без броска — палец замирает перед отпусканием, лист встаёт на соседнее положение. */
async function swipeGrip(page: Page, dy: number, flick = false) {
  const box = (await grip(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy / 2, { steps: 4 });
  await page.mouse.move(x, y + dy, { steps: 4 });
  if (!flick) await page.waitForTimeout(200);
  await page.mouse.up();
  // Лист доезжает пружиной.
  await page.waitForTimeout(500);
}

const canvasHeight = (page: Page) => page.locator('canvas').first().evaluate((c) => c.getBoundingClientRect().height);

test('лист сворачивается до шапки редактора и разворачивается обратно', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [230, 50, 50]));
  // В панели, а не кнопка у рамки на холсте с тем же названием.
  const crop = page.locator('[data-section="design"]').getByRole('button', { name: 'Кадрировать', exact: true });
  await expect(crop).toBeVisible();
  const before = await canvasHeight(page);

  await swipeGrip(page, 120);
  await expect(crop).toBeHidden();
  await expect(page.getByRole('button', { name: /Готово/ })).toBeVisible();
  await expect.poll(() => canvasHeight(page)).toBeGreaterThan(before + 100);

  await swipeGrip(page, -120);
  await expect(crop).toBeVisible();
});

test('нажатие на шапку редактора не меняет высоту листа', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [230, 50, 50]));
  await expect(page.getByRole('button', { name: /Готово/ })).toBeVisible();
  const before = await canvasHeight(page);
  // Плашка «Картинка · Перед» — не кнопка: промах мимо «Готово» не должен раскрывать лист.
  await page.locator('[data-section="design"] [data-keep]').first().getByText('Картинка').click();
  await page.waitForTimeout(500);
  expect(await canvasHeight(page)).toBeCloseTo(before, 0);
});

test('лист прячется целиком до ручки «Настройки принта» и возвращается по нажатию', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [230, 50, 50]));
  const done = page.getByRole('button', { name: /Готово/ });
  await expect(done).toBeVisible();

  // Бросок вниз — сразу на два положения: из обычного в спрятанный.
  await swipeGrip(page, 160, true);
  await expect(done).toBeHidden();
  await expect(page.getByText('Настройки принта')).toBeVisible();

  await grip(page).click();
  await expect(done).toBeVisible();
  await expect(page.getByText('Настройки принта')).toBeHidden();
});

test('свёрнутый лист текста: группа настроек разворачивает его', async ({ page }) => {
  await openConstructor(page);
  await mainButton(page, /Добавить\sпринт/i).click();
  await page.getByRole('button', { name: /Добавить текст/ }).click();
  const tab = page.getByRole('tab', { name: 'Цвет' });
  await expect(tab).toBeVisible();

  await swipeGrip(page, 120);
  await expect(tab).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Текст' })).toBeHidden();

  await tab.click();
  await expect(grip(page)).toHaveAttribute('aria-expanded', 'true');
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

/** Масштаб холста и ширина выбранного принта на экране. */
const stageState = (page: Page) => page.evaluate(() => {
  type Node = { getClientRect(): { x: number; y: number; width: number; height: number } };
  const stage = (window as unknown as { Konva: { stages: Array<{ scaleX(): number; find(s: string): Node[]; container(): HTMLElement }> } }).Konva.stages[0];
  const r = stage.find('.design')[0].getClientRect();
  const box = stage.container().getBoundingClientRect();
  return { k: stage.scaleX(), w: r.width, cx: box.left + r.x + r.width / 2, cy: box.top + r.y + r.height / 2, bottom: box.bottom, mid: box.left + box.width / 2 };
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

  // На принте: принт растёт, масштаб холста тот же.
  await page.waitForTimeout(600);
  const zoomed = await stageState(page);
  await pinch(page, zoomed.cx, zoomed.cy, 40, 80);
  await expect.poll(async () => (await stageState(page)).w).toBeGreaterThan(zoomed.w * 1.3);
  expect((await stageState(page)).k).toBeCloseTo(zoomed.k, 2);
});
