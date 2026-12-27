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

/** Открытие новых файлов ждёт window.releasePhotos(): так видно, что делает клиент, пока снимки загружаются. */
const holdPhotos = (page: Page) => page.evaluate(() => {
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!;
  const waiting: Array<() => void> = [];
  Object.defineProperty(HTMLImageElement.prototype, 'src', {
    ...src,
    set(this: HTMLImageElement, url: string) {
      if (url.startsWith('blob:') && !this.isConnected) waiting.push(() => src.set!.call(this, url));
      else src.set!.call(this, url);
    },
  });
  Object.assign(window, {
    waitingPhotos: () => waiting.length,
    releasePhotos: () => { Object.defineProperty(HTMLImageElement.prototype, 'src', src); waiting.forEach((run) => run()); },
  });
});
const waitingPhotos = (page: Page) => page.evaluate(() => (window as unknown as { waitingPhotos(): number }).waitingPhotos());
const releasePhotos = (page: Page) => page.evaluate(() => (window as unknown as { releasePhotos(): void }).releasePhotos());

test('загрузка не заменяет фото, которое переставили, пока снимок открывался', async ({ page }) => {
  await openHeart(page);
  await choose(page, [png('red.png', [230, 20, 20])]);
  await expect(cells(page).nth(0)).toHaveAccessibleName('Фото 1: red.png');

  await holdPhotos(page);
  await choose(page, [png('green.png', [20, 200, 60])]);
  await expect.poll(() => waitingPhotos(page)).toBe(1);
  await cells(page).nth(0).focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(cells(page).nth(1)).toHaveAccessibleName('Фото 2: red.png');
  await releasePhotos(page);

  await expect(block(page)).toContainText('2 из 13');
  await expect(cells(page).nth(0)).toHaveAccessibleName('Фото 1: green.png');
  await expect(cells(page).nth(1)).toHaveAccessibleName('Фото 2: red.png');
});

test('слово из фото поменяли, пока снимки открывались: они встают в новые буквы, о лишнем сказано', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне слово и схема — в разных панелях; поведение то же, проверяем на компьютере');
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/constructor?template=papa-letters');
  await expect(cells(page)).toHaveCount(4, { timeout: 60_000 });

  await holdPhotos(page);
  await choose(page, ['a', 'b', 'c', 'd'].map((n, i) => png(`${n}.png`, [60 * i, 120, 200])));
  await expect.poll(() => waitingPhotos(page)).toBe(1);
  await cells(page).nth(0).click();
  await page.getByRole('button', { name: /Весь принт/ }).click();
  await page.getByLabel('Слово').fill('ДЕД');
  await expect(cells(page)).toHaveCount(3);
  await releasePhotos(page);

  await expect(block(page)).toContainText('3 из 3');
  await expect(cells(page).nth(0)).toHaveAccessibleName('Фото 1 в букве «Д»: a.png');
  await expect(page.getByText(/Мест под\sфото больше нет/)).toBeVisible();
});

test('с клавиатуры фокус остаётся на фото после выбора и после каждого обмена', async ({ page, isMobile }) => {
  await openHeart(page);
  await choose(page, [png('red.png', [230, 20, 20])]);
  await expect(cells(page).nth(0)).toHaveAccessibleName('Фото 1: red.png');
  await cells(page).nth(0).focus();
  // На телефоне выбор закрывает схему: там проверяем только обмен.
  if (!isMobile) {
    await page.keyboard.press('Enter');
    await expect(cells(page).nth(0)).toHaveAttribute('aria-pressed', 'true');
    await expect(cells(page).nth(0)).toBeFocused();
  }
  await page.keyboard.press('Shift+ArrowRight');
  await expect(cells(page).nth(1)).toBeFocused();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(cells(page).nth(2)).toBeFocused();
  await expect(cells(page).nth(2)).toHaveAccessibleName('Фото 3: red.png');
});

test('цвет, который вернули фото, переезжает вместе с ним', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне схема закрывается, когда выбран слой; поведение то же, проверяем на компьютере');
  await openHeart(page);
  await choose(page, [png('red.png', [230, 20, 20]), png('blue.png', [20, 20, 230])]);
  await expect(block(page)).toContainText('2 из 13');
  await cells(page).nth(0).click();
  await page.getByRole('button', { name: 'Вернуть цвет' }).click();
  await cells(page).nth(0).dragTo(cells(page).nth(1));
  await expect(cells(page).nth(1)).toHaveAccessibleName('Фото 2: red.png');

  await cells(page).nth(1).click();
  await expect(page.getByRole('button', { name: 'Сделать чёрно-белым' })).toBeVisible();
  await cells(page).nth(0).click();
  await expect(page.getByRole('button', { name: 'Вернуть цвет' })).toBeVisible();
});

test('порядок надписей в «Слоях» совпадает с изделием, под фото надпись уходит только явно', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/constructor?template=photo-strips');
  await expect.poll(() => layerCount(page), { timeout: 60_000 }).toBe(10);
  await openPanel(page, 'Слои');
  const rows = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Ниже', includeHidden: true }) });
  const press = async (row: number, name: 'Выше' | 'Ниже') => {
    await rows.nth(row).hover();
    await rows.nth(row).getByRole('button', { name, exact: true }).click();
  };
  const names = async () => (await rows.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').replace(/^Aa /, '').trim());
  /** Надписи, над которыми на изделии лежит фото того же места. */
  const covered = () => page.evaluate(() => {
    type Node = { getClassName(): string; getClientRect(): { x: number; y: number; width: number; height: number } };
    const nodes = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[] }> } }).Konva.stages[0]!.find('.design');
    const box = (n: Node) => n.getClientRect();
    return nodes.filter((n, i) => n.getClassName() === 'Shape' && nodes.slice(i + 1).some((p) => {
      const [a, b] = [box(n), box(p)];
      const y = a.y + a.height / 2;
      return p.getClassName() === 'Image' && y > b.y && y < b.y + b.height;
    })).length;
  });
  expect(await names()).toEqual(['Ю Текст', 'Л Текст', 'Б Текст', 'Ю Текст', 'Л Текст']);

  await press(0, 'Ниже');
  await expect.poll(names).toEqual(['Л Текст', 'Ю Текст', 'Б Текст', 'Ю Текст', 'Л Текст']);
  expect(await covered()).toBe(0);

  await press(4, 'Ниже');
  await expect.poll(names).toEqual(['Л Текст', 'Ю Текст', 'Б Текст', 'Ю Текст', 'Л Текст, под фото']);
  await expect.poll(covered).toBe(1);
  await expect(rows.nth(4).getByRole('button', { name: 'Ниже', includeHidden: true })).toBeDisabled();

  await press(4, 'Выше');
  await expect.poll(covered).toBe(0);
  await expect(rows.filter({ hasText: 'под фото' })).toHaveCount(0);
});

/** Файл печати слоя с фото — как его снимает экспорт: крупнее экрана. Прозрачность и резкость края по средней строке. */
const printed = (page: Page) => page.evaluate(() => {
  type Node = { getClassName(): string; width(): number; toCanvas(o: { pixelRatio: number }): HTMLCanvasElement };
  const nodes = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[] }> } }).Konva.stages[0]!.find('.design');
  const photo = nodes.find((n) => n.getClassName() === 'Image')!;
  const canvas = photo.toCanvas({ pixelRatio: 1200 / photo.width() });
  const row = canvas.getContext('2d')!.getImageData(0, Math.round(canvas.height / 2), canvas.width, 1).data;
  const at = (part: number) => [...row.slice(Math.round(canvas.width * part) * 4, Math.round(canvas.width * part) * 4 + 4)];
  let soft = 0;
  for (let i = 3; i < row.length; i += 4) if (row[i]! > 12 && row[i]! < 243) soft += 1;
  return { left: at(0.25), right: at(0.75), soft };
});

test('чёрно-белое фото: прозрачное остаётся прозрачным, вектор печатается резким', async ({ page }) => {
  await openHeart(page);
  // Левая половина — синяя, правая — прозрачная; номинальный размер маленький, как у иконки.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="32" height="64" fill="#1414e6"/></svg>';
  await choose(page, [{ name: 'half.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) }]);
  await expect(block(page)).toContainText('1 из 13');
  await expect.poll(async () => (await printed(page)).right[3]).toBe(0);
  const { left, soft } = await printed(page);
  expect(left[3]).toBe(255);
  expect(Math.max(...left.slice(0, 3)) - Math.min(...left.slice(0, 3))).toBeLessThanOrEqual(2);
  expect(left[0]).toBeLessThan(90);
  expect(soft).toBeLessThanOrEqual(4);
});
