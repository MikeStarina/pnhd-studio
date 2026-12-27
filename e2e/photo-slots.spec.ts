import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { layerCount, openPanel, solidPng } from './helpers';

const png = (name: string, rgb: [number, number, number]) => ({ name, mimeType: 'image/png', buffer: solidPng(900, 700, rgb) });

const block = (page: Page) => page.getByRole('region', { name: 'Фото в\u00a0принте' });
const cells = (page: Page) => block(page).getByRole('listitem').getByRole('button');

/** «Сердце из фото»: тринадцать мест. На телефоне схема — на вкладке «Слои». */
async function openHeart(page: Page) {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/constructor?template=collage-heart');
  await expect.poll(() => layerCount(page), { timeout: 60_000 }).toBe(14);
  await openPanel(page, 'Слои');
  await expect(cells(page)).toHaveCount(13);
}

async function choose(page: Page, files: ReturnType<typeof png>[]) {
  const chooser = page.waitForEvent('filechooser');
  await block(page).getByRole('button', { name: /^(Выбрать фото|Добавить ещё)/ }).click();
  const dialog = await chooser;
  expect(dialog.isMultiple()).toBe(true);
  await dialog.setFiles(files);
}

test('несколько фото сразу встают по местам по порядку, отмена убирает их одним шагом', async ({ page }) => {
  await openHeart(page);
  await expect(block(page)).toContainText('0 из 13');

  await choose(page, [png('red.png', [230, 20, 20]), png('green.png', [20, 200, 60]), png('blue.png', [20, 20, 230])]);
  await expect(block(page)).toContainText('3 из 13');
  await expect(cells(page).nth(0)).toHaveAccessibleName('Фото 1: red.png');
  await expect(cells(page).nth(1)).toHaveAccessibleName('Фото 2: green.png');
  await expect(cells(page).nth(2)).toHaveAccessibleName('Фото 3: blue.png');
  await expect(cells(page).nth(3)).toHaveAccessibleName('Место под фото 4');

  await page.getByRole('button', { name: /^Отменить/ }).first().click();
  await expect(block(page)).toContainText('0 из 13');
});

test('файл не того формата не мешает остальным, лишние фото не заменяют вставленные', async ({ page }) => {
  await openHeart(page);
  await choose(page, [
    { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('не картинка') },
    ...Array.from({ length: 14 }, (_, i) => png(`p${i + 1}.png`, [10 * i, 120, 200])),
  ]);
  await expect(block(page)).toContainText('13 из 13');
  await expect(cells(page).nth(0)).toHaveAccessibleName('Фото 1: p1.png');
  await expect(cells(page).nth(12)).toHaveAccessibleName('Фото 13: p13.png');
  await expect(page.getByText('Подойдут PNG, JPG, WEBP, SVG или HEIC.')).toBeVisible();
});

test('фото меняются местами перетаскиванием в схеме и с клавиатуры', async ({ page, isMobile }) => {
  await openHeart(page);
  await choose(page, [png('red.png', [230, 20, 20]), png('green.png', [20, 200, 60])]);
  await expect(cells(page).nth(1)).toHaveAccessibleName('Фото 2: green.png');

  if (!isMobile) {
    await cells(page).nth(0).dragTo(cells(page).nth(5));
    await expect(cells(page).nth(0)).toHaveAccessibleName('Место под фото 1');
    await expect(cells(page).nth(5)).toHaveAccessibleName('Фото 6: red.png');
    await cells(page).nth(5).dragTo(cells(page).nth(1));
    await expect(cells(page).nth(1)).toHaveAccessibleName('Фото 2: red.png');
    await expect(cells(page).nth(5)).toHaveAccessibleName('Фото 6: green.png');
    return;
  }
  await cells(page).nth(0).focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(cells(page).nth(0)).toHaveAccessibleName('Фото 1: green.png');
  await expect(cells(page).nth(1)).toHaveAccessibleName('Фото 2: red.png');
});

test('пустое место на изделии выбирается первым нажатием, фото встают начиная с него', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне схема закрывается, когда выбран слой: проверяем рядом с холстом');
  await openHeart(page);
  const at = await page.evaluate(() => {
    type Node = { getClientRect(): { x: number; y: number; width: number; height: number } };
    const stage = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[]; container(): HTMLElement }> } }).Konva.stages[0]!;
    const box = stage.container().getBoundingClientRect();
    const r = stage.find('.design')[6]!.getClientRect();
    return { x: box.x + r.x + r.width / 2, y: box.y + r.y + r.height / 2 };
  });
  await page.mouse.click(at.x, at.y);
  await expect(cells(page).nth(6)).toHaveAttribute('aria-pressed', 'true');

  await choose(page, [png('red.png', [230, 20, 20]), png('green.png', [20, 200, 60])]);
  await expect(cells(page).nth(6)).toHaveAccessibleName('Фото 7: red.png');
  await expect(cells(page).nth(7)).toHaveAccessibleName('Фото 8: green.png');
  await expect(cells(page).nth(0)).toHaveAccessibleName('Место под фото 1');
});
