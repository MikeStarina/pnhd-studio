import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Свой каталог: тест не зависит от того, что сейчас в продаже. */
const FAKE_CATALOG = [{
  _id: 'id-tee-black', slug: 'tee-black', name: 'Футболка REGULAR черная', type: 'tshirt', price: 1000, color: 'черная',
  stageColor: '#1c1c1c', isForPrinting: true, photos: [], editor_front_view: '', editor_back_view: '',
  sizes: [{ name: 'M', qty: 5 }], description: '',
}];

type Row = { kind: string; text: string; fontFamily: string; fontSize: number; y: number; link?: string };

/** Строки отчества из черновика: черновик пишется с задержкой, поэтому ждём его через poll. */
const rows = (page: Page) => page.evaluate(() => {
  const raw = localStorage.getItem('pnhd-constructor-draft:1');
  const layers: Row[] = raw ? JSON.parse(raw).layers ?? [] : [];
  return layers.filter((l) => l.kind === 'text' && l.link);
});

/** Связанные строки шаблона «Отчество с детским фото» — одна запись в списке слоёв, правятся вместе. */
test('связанные строки отчества: текст и шрифт меняются у всех, удаление и отмена — набором', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне список слоёв — отдельная вкладка; поведение то же, проверяем на компьютере');
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await page.goto('/constructor?template=patronymic-photo');

  const entry = page.getByRole('listitem').filter({ hasText: 'Текст, 3 строки' });
  await expect(entry).toHaveCount(1, { timeout: 60_000 });
  await expect.poll(async () => (await rows(page)).length).toBe(3);

  await entry.getByRole('button', { name: /СЕРГЕЕВИЧ/ }).click();
  await page.getByRole('button', { name: /Править на\sмакете/ }).click();
  await page.locator('textarea[data-canvas-text]').fill('ПЕТРОВНА');
  await page.getByRole('button', { name: 'ПЕТРОВНА Montserrat' }).click();
  await page.getByRole('button', { name: 'ПЕТРОВНА Oswald' }).click();

  await expect.poll(async () => (await rows(page)).map((r) => `${r.text}|${r.fontFamily}`))
    .toEqual(['ПЕТРОВНА|Oswald', 'ПЕТРОВНА|Oswald', 'ПЕТРОВНА|Oswald']);
  // Новый шрифт — новая раскладка столбиком: один кегль на все строки, строки идут сверху вниз.
  const laid = await rows(page);
  expect(new Set(laid.map((r) => r.fontSize.toFixed(6))).size).toBe(1);
  const ys = laid.map((r) => r.y).sort((a, b) => a - b);
  expect(ys[1] - ys[0]).toBeGreaterThan(0);
  expect(ys[2] - ys[1]).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Готово' }).click();
  // Кнопки строки списка слоёв появляются при наведении.
  const linked = page.getByRole('listitem').filter({ hasText: 'Текст, 3 строки' });
  await linked.hover();
  await linked.getByRole('button', { name: 'Удалить' }).click();
  await expect.poll(async () => (await rows(page)).length).toBe(0);
  await page.getByRole('button', { name: 'Отменить' }).click();
  await expect.poll(async () => (await rows(page)).length).toBe(3);
});
