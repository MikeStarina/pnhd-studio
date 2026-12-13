import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { addToCart, layerCount, mainButton, openConstructor, openTemplates, solidPng, uploadImage } from './helpers';

const agreed = (page: Page) => page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));

/** Первый слой дизайна на холсте: поворот в градусах и ширина на экране. */
const firstLayer = (page: Page) => page.evaluate(() => {
  type Node = { rotation(): number; getClientRect(): { width: number } };
  const stage = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[] }> } }).Konva.stages[0];
  const node = stage.find('.design')[0];
  return { rotation: Math.round(node.rotation()), width: Math.round(node.getClientRect().width) };
});

/** Подпись элемента с фокусом и то, лежит ли он в окне. */
const focused = (page: Page) => page.evaluate(() => {
  const el = document.activeElement as HTMLElement | null;
  return { name: el?.getAttribute('aria-label') ?? el?.textContent?.replace(/\s+/g, ' ').trim() ?? '', inDialog: !!el?.closest('[role="dialog"], [role="alertdialog"]') };
});

const NO_PRINT = 'Сначала добавь принт: картинку, текст или готовый принт.';

test('компьютер: «Добавить принт» при пустом макете показывает подсказку и подсвечивает блок «Принт»', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне подсказка была и раньше');
  await openConstructor(page);
  await mainButton(page, /Добавить\sпринт/).click();
  await expect(page.getByRole('status').filter({ hasText: NO_PRINT })).toBeVisible();
  await expect(page.locator('[data-section="design"][data-flash]')).toHaveCount(1);
});

test('повтор той же подсказки продлевает её показ', async ({ page, isMobile }) => {
  test.skip(isMobile, 'сценарий с кнопкой правой колонки — на компьютере');
  await openConstructor(page);
  const button = mainButton(page, /Добавить\sпринт/);
  const hint = page.getByRole('status').filter({ hasText: NO_PRINT });
  await button.click();
  await expect(hint).toBeVisible();
  await page.waitForTimeout(3000);
  await button.click();
  // Первый показ погас бы через 4 с после первого нажатия; повтор отсчитывает их заново.
  await page.waitForTimeout(2500);
  await expect(hint).toBeVisible();
});

test('пока макет сохраняется в корзину, размеры закрыты для правки', async ({ page, isMobile }) => {
  test.skip(isMobile, 'размеры рядом с холстом — на компьютере');
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  await page.evaluate(() => {
    const seen = window as unknown as { lockedSizes: boolean; busyApp: boolean };
    seen.lockedSizes = false;
    seen.busyApp = false;
    new MutationObserver(() => {
      if (document.querySelector('button[aria-label="Больше M"]')?.closest('[inert]')) seen.lockedSizes = true;
      if (document.querySelector('[data-canvas-zoom]')?.closest('[aria-busy="true"]')) seen.busyApp = true;
    }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['inert', 'aria-busy'] });
  });
  await addToCart(page, { M: 1 });
  expect(await page.evaluate(() => (window as unknown as { lockedSizes: boolean }).lockedSizes)).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { busyApp: boolean }).busyApp)).toBe(true);
  // После сохранения правки снова открыты.
  await page.getByRole('dialog', { name: 'Добавлено в корзину' }).getByRole('button', { name: 'Сделать ещё вариант' }).click();
  await expect(page.locator('[inert]')).toHaveCount(0);
});

test('корзина: каталог не загрузился — счётчики изделия с принтом оживают сами, когда сеть вернулась', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [0, 120, 255]));
  await addToCart(page, { M: 1 });

  await page.route('**/api/products', (route) => route.abort());
  await page.goto('/cart');
  const plus = page.getByRole('listitem').filter({ hasText: 'свой принт' }).getByRole('button', { name: /^Добавить\sM/ });
  await expect(plus).toBeDisabled({ timeout: 60_000 });

  await page.unroute('**/api/products');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(plus).toBeEnabled();
});

test('картинка слоя не загрузилась: об этом сказано, а «В корзину» сразу ведёт к ней', async ({ page, isMobile }) => {
  test.skip(isMobile, 'сценарий с размерами рядом с холстом — на компьютере');
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  await page.getByRole('button', { name: 'Больше M', exact: true }).click();
  await page.waitForTimeout(1200); // черновик сохраняется через 800 мс после правки
  // Картинка черновика больше не открывается (адрес отдаёт 404).
  await page.evaluate(() => {
    const draft = JSON.parse(localStorage.getItem('pnhd-constructor-draft:1')!) as { layers: Array<{ src: string }> };
    draft.layers[0].src = '/no-such-image.png';
    localStorage.setItem('pnhd-constructor-draft:1', JSON.stringify(draft));
  });
  await page.reload();
  await page.getByRole('dialog', { name: 'Продолжить дизайн?' }).getByRole('button', { name: 'Продолжить' }).click();

  const hint = page.getByRole('status').filter({ hasText: 'Картинка «logo.png» не загрузилась. Загрузи её заново или удали слой.' });
  await expect(hint).toBeVisible({ timeout: 30_000 });
  await expect(hint).toHaveCount(0, { timeout: 10_000 });

  await page.getByRole('button', { name: 'В корзину', exact: true }).last().click();
  // Сразу, а не после восьми секунд ожидания холста.
  await expect(hint).toBeVisible({ timeout: 3000 });
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toHaveCount(0);
});

test('фото HEIC с телефона встаёт одним слоем', async ({ page }) => {
  await openConstructor(page);
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'IMG_0001.HEIC', { type: 'image/heic' }));
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, solidPng(800, 600, [20, 200, 60]).toString('base64'));
  await expect.poll(() => layerCount(page)).toBe(1);
});

test('окно готовых принтов: фокус внутри, Tab по кругу, Escape возвращает фокус на кнопку', async ({ page, isMobile }) => {
  await openConstructor(page);
  await openTemplates(page, isMobile);
  const dialog = page.getByRole('dialog', { name: 'Готовые принты' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect.poll(() => focused(page)).toEqual({ name: 'Закрыть', inDialog: true });
  await page.keyboard.press('Shift+Tab');
  expect((await focused(page)).inDialog).toBe(true);
  await page.keyboard.press('Tab');
  await expect.poll(() => focused(page)).toEqual({ name: 'Закрыть', inDialog: true });

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await focused(page)).name).toMatch(isMobile ? /^Принты$/ : /^Готовые принты/);
});

test('подтверждение замены принта: фокус на «Отмена», Tab не уходит под окно', async ({ page, isMobile }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  if (isMobile) await page.getByRole('navigation', { name: 'Настройки принта' }).getByRole('button', { name: 'Назад', exact: true }).click();
  else await page.keyboard.press('Escape');
  await openTemplates(page, isMobile);
  const dialog = page.getByRole('dialog', { name: 'Готовые принты' });
  await dialog.getByRole('button', { name: 'Фотоплёнка' }).last().click();
  const confirm = page.getByRole('alertdialog', { name: 'Подтверждение замены' });
  await expect(confirm).toBeVisible();
  await expect.poll(() => focused(page)).toEqual({ name: 'Отмена', inDialog: true });
  await page.keyboard.press('Tab');
  expect((await focused(page)).name).toBe('Заменить');
  await page.keyboard.press('Tab');
  expect((await focused(page)).name).toBe('Отмена');
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(dialog).toBeVisible();
});

test('окно «Очистить всё?»: фокус на «Оставить», Tab по кругу, Escape возвращает фокус', async ({ page, isMobile }) => {
  test.skip(isMobile, 'список слоёв рядом с холстом — на компьютере');
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Очистить всё', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Очистить всё?' });
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect.poll(() => focused(page)).toEqual({ name: 'Оставить', inDialog: true });
  await page.keyboard.press('Tab');
  expect(await focused(page)).toEqual({ name: 'Очистить всё', inDialog: true });
  await page.keyboard.press('Shift+Tab');
  expect(await focused(page)).toEqual({ name: 'Оставить', inDialog: true });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => focused(page)).toEqual({ name: 'Очистить всё', inDialog: false });
  expect(await layerCount(page)).toBe(1);
});

test('вопрос о черновике: фокус на «Продолжить», Escape продолжает дизайн', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  await page.waitForTimeout(1200);
  await page.reload();
  const dialog = page.getByRole('dialog', { name: 'Продолжить дизайн?' });
  await expect(dialog).toBeVisible({ timeout: 60_000 });
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect.poll(() => focused(page)).toEqual({ name: 'Продолжить', inDialog: true });
  await page.keyboard.press('Shift+Tab');
  expect(await focused(page)).toEqual({ name: 'Начать новый', inDialog: true });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => layerCount(page), { timeout: 30_000 }).toBe(1);
});

test('окно кадрирования: Tab не уходит под окно, Escape возвращает фокус на «Кадрировать»', async ({ page, isMobile }) => {
  test.skip(isMobile, 'кнопка «Кадрировать» в правой колонке — на компьютере');
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  await page.getByRole('button', { name: 'Кадрировать', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Кадрирование' });
  await expect(dialog.getByRole('button', { name: 'Готово', exact: true })).toBeEnabled();
  await page.keyboard.press('Shift+Tab');
  expect(await focused(page)).toEqual({ name: 'Готово', inDialog: true });
  await page.keyboard.press('Tab');
  expect(await focused(page)).toEqual({ name: 'Свободно', inDialog: true });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => focused(page)).toEqual({ name: 'Кадрировать', inDialog: false });
});

test('кнопки на холсте «Повернуть» и «Изменить размер» работают стрелками', async ({ page, isMobile }) => {
  test.skip(isMobile, 'клавиатура — на компьютере');
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  const was = await firstLayer(page);
  expect(was.rotation).toBe(0);

  await page.getByRole('button', { name: 'Повернуть', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await firstLayer(page)).rotation).toBe(3);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(async () => (await firstLayer(page)).rotation).toBe(-12);
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await firstLayer(page)).rotation).toBe(0);

  // Размер — после появления слоя (он проявляется с увеличением) и возврата поворота.
  const full = (await firstLayer(page)).width;
  await page.getByRole('button', { name: 'Изменить размер', exact: true }).focus();
  await page.keyboard.press('Shift+ArrowDown');
  await expect.poll(async () => (await firstLayer(page)).width).toBeLessThan(full);
  const small = (await firstLayer(page)).width;
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await firstLayer(page)).width).toBeGreaterThan(small);
  // Правка с клавиатуры — шаг истории: её можно отменить.
  await expect(page.getByRole('button', { name: 'Отменить', exact: true })).toBeEnabled();
});

test('стороны, точка «есть принт» и цвета текста названы для скринридера', async ({ page, isMobile }) => {
  test.skip(isMobile, 'стороны и панель текста рядом с холстом — на компьютере');
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [255, 0, 170]));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Перед, есть принт', exact: true, pressed: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Спина', exact: true, pressed: false })).toBeVisible();

  await page.getByRole('button', { name: /Добавить\sтекст/ }).click();
  const colors = page.getByRole('group', { name: 'Цвет текста' });
  await expect(colors.getByRole('button', { name: 'Белый', exact: true })).toBeVisible();
  await expect(colors.getByRole('button', { name: 'Чёрный', exact: true })).toBeVisible();
  await expect(colors.getByRole('button', { name: 'Салатовый', exact: true })).toBeVisible();
});
