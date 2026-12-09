import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { layerCount, openConstructor, tool } from './helpers';

/** Свой каталог: тест не зависит от того, что сейчас в продаже. */
const FAKE_CATALOG = [{
  _id: 'id-tee-black', slug: 'tee-black', name: 'Футболка REGULAR черная', type: 'tshirt', price: 1000, color: 'черная',
  stageColor: '#1c1c1c', isForPrinting: true, photos: [], editor_front_view: '', editor_back_view: '',
  sizes: [{ name: 'M', qty: 5 }], description: '',
}];

const editor = (page: Page) => page.locator('textarea[data-canvas-text]');

/** Середина надписи на холсте и середина поля набора, px экрана. */
const centers = (page: Page) => page.evaluate(() => {
  type Node = { getClientRect(): { x: number; y: number; width: number; height: number } };
  const stage = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[]; container(): HTMLElement }> } }).Konva.stages[0];
  const r = stage.find('.design')[0].getClientRect();
  const box = stage.container().getBoundingClientRect();
  const f = document.querySelector('textarea[data-canvas-text]')?.getBoundingClientRect();
  return {
    text: { x: box.left + r.x + r.width / 2, y: box.top + r.y + r.height / 2 },
    field: f ? { x: f.left + f.width / 2, y: f.top + f.height / 2 } : null,
  };
});

async function addText(page: Page, isMobile: boolean) {
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await openConstructor(page);
  await (isMobile ? tool(page, 'Текст') : page.getByRole('button', { name: 'Добавить текст' })).click();
}

/** Выход из настроек слоя: «Готово» на компьютере, «Назад» строки инструментов на телефоне. */
const done = (page: Page, isMobile: boolean) => (isMobile ? tool(page, 'Назад') : page.getByRole('button', { name: 'Готово' }));

/** Нажатие по надписи на холсте — пальцем на телефоне, мышью на компьютере. */
async function tapText(page: Page, isMobile: boolean) {
  const { text } = await centers(page);
  if (isMobile) await page.touchscreen.tap(text.x, text.y);
  else await page.mouse.click(text.x, text.y);
}

test('новый текст набирают прямо на макете: поле в фокусе, лежит на надписи, набор меняет надпись', async ({ page, isMobile }) => {
  await addText(page, isMobile);

  await expect(editor(page)).toBeFocused();
  // Текст по умолчанию выделен: набор его заменяет.
  await page.keyboard.type('Пинхэд');
  await expect(editor(page)).toHaveValue('Пинхэд');
  // На телефоне кнопки «Править на макете» нет: набор начинают нажатием по надписи.
  if (!isMobile) await expect(page.getByRole('button', { name: /Править\sна\sмакете/ })).toContainText('Пинхэд');

  // Поле лежит на самой надписи: середины совпадают с точностью до пары пикселей.
  await page.waitForTimeout(700); // приближение камеры к принту на телефоне
  const { text, field } = await centers(page);
  expect(Math.abs(field!.x - text.x)).toBeLessThan(3);
  expect(Math.abs(field!.y - text.y)).toBeLessThan(3);
});

test('Esc заканчивает набор, слой остаётся выбранным; нажатие по выбранной надписи снова начинает набор', async ({ page, isMobile }) => {
  await addText(page, isMobile);
  await page.keyboard.type('Пинхэд');

  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveCount(0);
  // Слой выбран: на компьютере в панели «Готово», на телефоне — строка инструментов слоя с «Назад».
  await expect(done(page, isMobile)).toBeVisible();

  await tapText(page, isMobile);
  await expect(editor(page)).toBeFocused();
  await expect(editor(page)).toHaveValue('Пинхэд');
});

test('кнопка «Править на макете» в панели начинает набор', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне кнопки нет: набор начинают нажатием по надписи');
  await addText(page, isMobile);
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveCount(0);

  await page.getByRole('button', { name: /Править\sна\sмакете/ }).click();
  await expect(editor(page)).toBeFocused();
});

test('стёртая до конца надпись удаляется, когда набор закончен', async ({ page, isMobile }) => {
  await addText(page, isMobile);
  await expect.poll(() => layerCount(page)).toBe(1);

  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  await expect.poll(() => layerCount(page)).toBe(0);
});

test('холст сменил размер, пока новая надпись появляется (открылась клавиатура): поле всё равно на надписи', async ({ page, isMobile }) => {
  await addText(page, isMobile);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: size.height - 250 });

  await page.waitForTimeout(1200); // анимация появления и приближение камеры
  const { text, field } = await centers(page);
  expect(Math.abs(field!.x - text.x)).toBeLessThan(3);
  expect(Math.abs(field!.y - text.y)).toBeLessThan(3);
});

/** Точка на надписи: доля её ширины слева направо, по середине высоты. */
const pointOnText = (page: Page, part: number) => page.evaluate((k) => {
  type Node = { getClientRect(): { x: number; y: number; width: number; height: number } };
  const stage = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[]; container(): HTMLElement }> } }).Konva.stages[0];
  const r = stage.find('.design')[0].getClientRect();
  const box = stage.container().getBoundingClientRect();
  return { x: box.left + r.x + r.width * k, y: box.top + r.y + r.height / 2 };
}, part);

async function doubleTap(page: Page, isMobile: boolean, p: { x: number; y: number }) {
  if (!isMobile) return page.mouse.dblclick(p.x, p.y);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(p.x, p.y);
}

test('двойное нажатие по невыбранной надписи сразу начинает набор', async ({ page, isMobile }) => {
  await addText(page, isMobile);
  await page.keyboard.type('Пинхэд');
  await page.keyboard.press('Escape');
  await done(page, isMobile).click();
  await expect(done(page, isMobile)).toHaveCount(0);
  await page.waitForTimeout(700); // камера отъехала от принта

  await doubleTap(page, isMobile, await pointOnText(page, 0.5));
  await expect(editor(page)).toBeFocused();
  await expect(editor(page)).toHaveValue('Пинхэд');
});

test('нажатие по выбранной надписи ставит курсор туда, куда нажали', async ({ page, isMobile }) => {
  await addText(page, isMobile);
  await page.keyboard.type('Пинхэд');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);

  await tapAt(page, isMobile, await pointOnText(page, 0.08));
  await expect(editor(page)).toBeFocused();
  await expect.poll(() => editor(page).evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(0);

  await page.keyboard.press('Escape');
  await tapAt(page, isMobile, await pointOnText(page, 0.97));
  await expect.poll(() => editor(page).evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(6);
});

async function tapAt(page: Page, isMobile: boolean, p: { x: number; y: number }) {
  if (isMobile) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}
