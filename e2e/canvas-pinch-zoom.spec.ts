import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openConstructor } from './helpers';

// Щипок на тачпаде браузер присылает колесом с зажатым Ctrl; Ctrl+колесо мыши — то же событие.
// Настоящий масштаб страницы headless-браузер от Ctrl+колеса не делает — его проверяем руками на тачпаде.
test.skip(({ isMobile }) => isMobile, 'на телефоне масштаб — щипком пальцами (mobile-sheet.spec)');

const zoomValue = (page: Page) => page.getByRole('group', { name: 'Масштаб' }).getByRole('button', { name: 'Сбросить масштаб' });
/** Зона печати на экране: пустая сторона приглашает загрузить картинку ровно по её рамке. */
const printZone = (page: Page) => page.locator('[class*="emptyZone"]').first();

/** Настоящий ввод: колесо с зажатым Ctrl в точке (x, y). */
async function ctrlWheel(page: Page, x: number, y: number, deltaY: number) {
  await page.mouse.move(x, y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, deltaY);
  await page.keyboard.up('Control');
}

async function canvasCenter(page: Page) {
  const box = (await page.locator('canvas').first().boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('Ctrl+колесо над изделием: щелчок — шаг кнопки «+», не больше 300%, обратно до 100%', async ({ page }) => {
  await openConstructor(page);
  const c = await canvasCenter(page);
  await ctrlWheel(page, c.x, c.y, -100);
  await expect(zoomValue(page)).toHaveText('125%');
  for (let i = 0; i < 10; i++) await ctrlWheel(page, c.x, c.y, -100);
  await expect(zoomValue(page)).toHaveText('300%');
  for (let i = 0; i < 10; i++) await ctrlWheel(page, c.x, c.y, 100);
  await expect(zoomValue(page)).toHaveText('100%');
});

test('щипок на тачпаде приближает к точке под курсором: угол зоны печати под курсором остаётся под ним', async ({ page }) => {
  await openConstructor(page);
  const zone = (await printZone(page).boundingBox())!;
  const corner = { x: zone.x + 4, y: zone.y + zone.height - 4 };
  // Два шага щипка (~122%): дальше изделие шире холста, и сдвиг вида по горизонтали упирается в края кадра.
  for (let i = 0; i < 2; i++) await ctrlWheel(page, corner.x, corner.y, -10);
  await expect(zoomValue(page)).toHaveText('122%');

  const after = (await printZone(page).boundingBox())!;
  expect(after.width).toBeGreaterThan(zone.width * 1.15);
  expect(Math.abs(after.x + 4 - corner.x)).toBeLessThan(3);
  expect(Math.abs(after.y + after.height - 4 - corner.y)).toBeLessThan(3);
});

test('Ctrl+колесо над вкладками сторон и панелью масштаба тоже масштабирует холст', async ({ page }) => {
  await openConstructor(page);
  const tab = (await page.getByRole('button', { name: 'Спина' }).boundingBox())!;
  await ctrlWheel(page, tab.x + tab.width / 2, tab.y + tab.height / 2, -100);
  await expect(zoomValue(page)).toHaveText('125%');
  const panel = (await page.getByRole('group', { name: 'Масштаб' }).boundingBox())!;
  await ctrlWheel(page, panel.x + 4, panel.y + panel.height / 2, -100);
  await expect(zoomValue(page)).toHaveText('156%');
});

test('Safari: щипок тачпада (gesture-события) масштабирует холст; колесо с Ctrl во время жеста не добавляет масштаб', async ({ page }) => {
  await openConstructor(page);
  const c = await canvasCenter(page);
  const fire = (type: string, scale: number) => page.evaluate(([type, scale, x, y]) => {
    const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale, clientX: x, clientY: y });
    document.elementFromPoint(x, y)!.dispatchEvent(event);
    return event.defaultPrevented;
  }, [type, scale, c.x, c.y] as const);

  expect(await fire('gesturestart', 1)).toBe(true);
  expect(await fire('gesturechange', 2)).toBe(true);
  await expect(zoomValue(page)).toHaveText('200%');
  await ctrlWheel(page, c.x, c.y, -100);
  await expect(zoomValue(page)).toHaveText('200%');
  await fire('gestureend', 2);

  await ctrlWheel(page, c.x, c.y, -100);
  await expect(zoomValue(page)).toHaveText('250%');
});
