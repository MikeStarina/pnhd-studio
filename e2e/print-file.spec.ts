import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { dragLayer, layerCount, openConstructor, orderAndSubmit, readStored, solidPng, uploadImage } from './helpers';

/** Рамка пикселей заданного цвета на картинке (считается в браузере через canvas). */
async function colorBox(page: Page, png: Buffer, color: 'red' | 'blue') {
  return page.evaluate(async ([b64, which]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    let x1 = Infinity, y1 = Infinity, x2 = -1, y2 = -1;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
        const hit = a > 200 && (which === 'red' ? r > 150 && g < 90 && b < 90 : b > 150 && r < 90 && g < 90);
        if (hit) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
      }
    }
    return { w: x2 - x1 + 1, h: y2 - y1 + 1, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, imgW: c.width, imgH: c.height };
  }, [png.toString('base64'), color] as const);
}

/**
 * Файл печати: размер в пикселях соответствует габариту принта в сантиметрах при заявленном dpi,
 * а взаимное положение и размеры элементов — те же, что на превью, которое видел клиент.
 */
test('файл печати совпадает с превью и с размером в сантиметрах', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'red.png', solidPng(900, 900, [230, 20, 20]));
  await uploadImage(page, 'blue.png', solidPng(900, 450, [20, 20, 230]));

  // Второй слой сдвигаем вниз и вправо, чтобы элементы не перекрывались.
  await dragLayer(page, -1, 0.1, 2.2);
  await expect(page.getByRole('button', { name: /Принт\sвне\sзоны/i })).toHaveCount(0);

  const number = await orderAndSubmit(page, { M: 1 });
  const { meta, file } = await readStored(number);
  const print = await file('print_front');
  const preview = await file('preview_0_front');

  // 1. Размер файла печати = габарит принта (см) при dpi из имени файла.
  const dpi = Number(print.name.match(/_(\d+)dpi/)?.[1]);
  expect(dpi).toBeGreaterThanOrEqual(150);
  const cm = meta.order.prints[0];
  const pr = await colorBox(page, print.buf, 'red');
  const pb = await colorBox(page, print.buf, 'blue');
  expect(Math.abs((pr.imgW / dpi) * 2.54 - cm.wCm)).toBeLessThanOrEqual(1);
  expect(Math.abs((pr.imgH / dpi) * 2.54 - cm.hCm)).toBeLessThanOrEqual(1);

  // 2. Элементы стоят так же, как на превью: сравниваем в долях ширины красного квадрата.
  const vr = await colorBox(page, preview.buf, 'red');
  const vb = await colorBox(page, preview.buf, 'blue');
  const rel = (r: typeof pr, b: typeof pr) => ({ dx: (b.cx - r.cx) / r.w, dy: (b.cy - r.cy) / r.w, bw: b.w / r.w, bh: b.h / r.w, rh: r.h / r.w });
  const [p, v] = [rel(pr, pb), rel(vr, vb)];
  for (const k of ['dx', 'dy', 'bw', 'bh', 'rh'] as const) expect(Math.abs(p[k] - v[k]), `${k}: печать ${p[k]}, превью ${v[k]}`).toBeLessThan(0.04);
});

/** Доля синих пикселей в верхней половине синего прямоугольника: единица — сверху ничего не лежит. */
const blueFill = (page: Page, png: Buffer) => page.evaluate(async (b64) => {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  const hits: Array<[number, number]> = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = (y * c.width + x) * 4;
    if (data[i + 3] > 200 && data[i + 2] > 150 && data[i] < 90 && data[i + 1] < 90) hits.push([x, y]);
  }
  if (!hits.length) return 0;
  const [xs, ys] = [hits.map((h) => h[0]), hits.map((h) => h[1])];
  const edge = (list: number[], pick: (a: number, b: number) => number) => list.reduce((a, b) => pick(a, b));
  const [x1, x2, y1, y2] = [edge(xs, Math.min), edge(xs, Math.max), edge(ys, Math.min), edge(ys, Math.max)];
  const half = Math.floor((y2 - y1 + 1) / 2);
  return hits.filter(([, y]) => y < y1 + half).length / ((x2 - x1 + 1) * half);
}, png.toString('base64'));

/** Шнурки худи лежат на превью поверх принта, но в файл печати не попадают; фото из шаблона — ч/б, пока клиент не вернул цвет. */
test('худи: шнурки поверх принта только на превью, чёрно-белое фото возвращается в цвет', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/shablony/car');
  await page.getByRole('button', { name: 'Худи', exact: true }).click();
  await page.getByRole('link', { name: /Открыть в\sконструкторе/ }).click();
  await expect.poll(() => layerCount(page), { timeout: 60_000 }).toBeGreaterThan(1);

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Место под фото/ }).first().click();
  await page.getByRole('button', { name: /Вставить своё фото/ }).first().click();
  await (await chooser).setFiles({ name: 'blue.png', mimeType: 'image/png', buffer: solidPng(2400, 1650, [20, 20, 230]) });

  const stage = async () => Buffer.from((await page.evaluate(() =>
    (window as unknown as { Konva: { stages: Array<{ toDataURL(): string }> } }).Konva.stages[0]!.toDataURL())).split(',')[1]!, 'base64');
  const color = page.getByRole('button', { name: 'Вернуть цвет', exact: true });
  await expect(color).toBeVisible();
  expect(await blueFill(page, await stage())).toBe(0);
  await color.click();
  await expect.poll(async () => blueFill(page, await stage())).toBeGreaterThan(0.5);

  const number = await orderAndSubmit(page, { M: 1 });
  const { file } = await readStored(number);
  expect(await blueFill(page, (await file('print_front')).buf)).toBeGreaterThan(0.99);
  expect(await blueFill(page, (await file('preview_0_front')).buf)).toBeLessThan(0.97);
});

/** Стороны при «В корзину» снимаются программно: файл печати каждой — в её размере, а не в размере открытой стороны. */
test('файл печати переда не обрезан по зоне рукава, когда «В корзину» нажали с рукава', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'red.png', solidPng(900, 900, [230, 20, 20]));
  await page.getByRole('button', { name: 'Рукав Л' }).click();
  await uploadImage(page, 'blue.png', solidPng(900, 450, [20, 20, 230]));

  const number = await orderAndSubmit(page, { M: 1 });
  const { meta, file } = await readStored(number);
  const print = await file('print_front');
  const dpi = Number(print.name.match(/_(\d+)dpi/)?.[1]);
  const cm = meta.order.prints.find((x) => x.side === 'front')!;
  const box = await colorBox(page, print.buf, 'red');
  // Квадрат целиком в файле и в заявленном размере.
  expect(Math.abs(box.imgW / box.imgH - 1)).toBeLessThan(0.05);
  expect(Math.abs((box.imgW / dpi) * 2.54 - cm.wCm)).toBeLessThanOrEqual(1);
  expect(Math.abs((box.imgH / dpi) * 2.54 - cm.hCm)).toBeLessThanOrEqual(1);
});

test('превью снимается со всем изделием, даже если холст приближен', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'red.png', solidPng(900, 900, [230, 20, 20]));
  // Кнопки масштаба лежат под слоем подсказки шагов: нажимаем событием, а не указателем.
  const zoom = page.getByRole('button', { name: 'Увеличить', exact: true });
  await zoom.dispatchEvent('click');
  await zoom.dispatchEvent('click');
  await expect(page.getByRole('button', { name: 'Сбросить масштаб' })).not.toHaveText('100%');
  const { file } = await readStored(await orderAndSubmit(page, { M: 1 }));
  const box = await colorBox(page, (await file('preview_0_front')).buf, 'red');
  // Без приближения квадрат занимает 0,154 ширины кадра с изделием; с приближением ×2 было 0,241.
  expect(Math.abs(box.w / box.imgW - 0.154)).toBeLessThan(0.01);
});
