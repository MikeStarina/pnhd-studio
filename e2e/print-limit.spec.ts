import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { dragLayer, openConstructor, solidPng, uploadImage } from './helpers';

/**
 * Самый крупный лист печати — 40 × 45 см. Зона печати — на всё изделие, но ручка масштаба не растягивает принт
 * больше листа, а принт из нескольких элементов, разнесённых дальше, в корзину не попадает.
 */

/** Подпись под рамкой выбранного слоя: «22,7 × 45,5 см». */
const caption = (page: Page) => page.getByText(/^\d+(,\d)?\s×\s\d+(,\d)?\sсм$/).first();

/** Строка над холстом: принт стороны вместе больше листа. */
const limitNote = (page: Page) => page.getByRole('status').filter({ hasText: /Принт должен помещаться в\s40\s×\s45\sсм/ });

/** Ширина и высота из подписи, см. */
async function captionCm(page: Page) {
  const m = (await caption(page).textContent())!.match(/(\d+(?:,\d)?)\s×\s(\d+(?:,\d)?)\sсм/)!;
  return { w: Number(m[1].replace(',', '.')), h: Number(m[2].replace(',', '.')) };
}

/** Ширина верхнего слоя дизайна на экране, px. */
const topLayerWidth = (page: Page) =>
  page.evaluate(() => {
    type Node = { getClientRect(): { width: number } };
    const nodes = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[] }> } }).Konva.stages[0].find('.design');
    return nodes[nodes.length - 1].getClientRect().width;
  });

/** Тянет ручку «Изменить размер» на dx, dy пикселей. */
async function dragResize(page: Page, dx: number, dy: number) {
  const handle = page.getByRole('button', { name: 'Изменить размер' });
  // Слой появляется с анимацией, раскладка ещё двигается: ждём, пока ручка встанет.
  let box = (await handle.boundingBox())!;
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(250);
    const next = (await handle.boundingBox())!;
    const still = Math.abs(next.x - box.x) + Math.abs(next.y - box.y) < 0.5;
    box = next;
    if (still) break;
  }
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 6 });
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

test.beforeEach(() => {
  test.skip(test.info().project.name.startsWith('mobile'), 'жесты мышью — десктоп');
});

test('ручка масштаба не растягивает принт больше 40 × 45 см', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'tall.png', solidPng(1000, 2000, [230, 50, 50]));
  await dragResize(page, 300, 500);
  await expect(caption(page)).toBeVisible();
  const { h } = await captionCm(page);
  expect(h).toBeGreaterThan(44);
  expect(h).toBeLessThanOrEqual(45.5);
});

test('элементы вместе больше 40 × 45 см: над холстом причина, в корзину не добавить', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(400, 400, [230, 50, 50]));
  await page.getByRole('button', { name: 'Дублировать' }).click();
  // Копию — вниз на четыре своих высоты: вместе выше 45 см.
  await dragLayer(page, -1, 0, 4);
  await expect(limitNote(page)).toContainText(/Сейчас\s\d+(,\d)?\s×\s\d+(,\d)?\sсм/);

  const big = page.getByRole('button', { name: /Принт\sслишком\sбольшой/i }).last();
  await big.click();
  await expect(page.getByText(/помещаться в\s40\s×\s45\sсм\s— сдвинь/).first()).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toHaveCount(0);
});

test('сторона уже больше листа: слой внутри общего габарита всё равно растягивается', async ({ page }) => {
  await openConstructor(page);
  // Широкие полосы сверху и снизу: третья картинка между ними может расти, не расширяя принт.
  await uploadImage(page, 'a.png', solidPng(1200, 400, [230, 50, 50]));
  await page.getByRole('button', { name: 'Дублировать' }).click();
  await dragLayer(page, -1, 0, 7);
  await expect(page.getByRole('button', { name: /Принт\sслишком\sбольшой/i }).last()).toBeVisible();

  // Третья картинка — между двумя первыми, внутри их общего габарита; немного увеличиваем её.
  await uploadImage(page, 'b.png', solidPng(200, 200, [50, 50, 230]));
  await dragLayer(page, -1, 0, 3);
  // Подпись сейчас о всей стороне — ширину самого слоя берём с холста.
  const before = await topLayerWidth(page);
  await dragResize(page, 30, 30);
  await expect.poll(() => topLayerWidth(page)).toBeGreaterThan(before * 1.1);
});
