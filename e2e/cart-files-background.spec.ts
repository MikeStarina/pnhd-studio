import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { designFilesReady, fillCheckout, isSite, openConstructor, openSizes, solidPng, uploadImage } from './helpers';

/**
 * «В корзину» кладёт изделие сразу, а превью и файлы печати собираются в фоне на невидимом холсте:
 * открытый макет не переключается, перезагрузка и переход в корзину работу не прерывают, заказ без файлов не уходит.
 */

/** Файл невидимого холста: имя задано в redux/design-files. */
const RENDERER_CHUNK = /design-renderer/;

const product = (slug: string, color: string, stageColor: string) => ({
  _id: `id-${slug}`, slug, name: `Футболка OVERSIZE ${color}`, type: 'tshirt', price: 1000, color, stageColor, isForPrinting: true, photos: [],
  editor_front_view: '', editor_back_view: '', sizes: [{ name: 'M', qty: 50 }], description: '',
});

async function openWithCatalog(page: Page) {
  await page.route('**/api/products', (route) => route.fulfill({
    json: { data: [product('futbolka-over-black', 'черная', '#1c1c1c'), product('futbolka-over-white', 'белая', '#ffffff')] },
  }));
  await openConstructor(page);
}

const addButton = (page: Page) => page.getByRole('button', { name: 'В корзину', exact: true }).last();
const plusM = (page: Page) => page.getByRole('button', { name: 'Больше M', exact: true });

/** Картинка спереди, одна штука. */
async function oneSide(page: Page, open = openWithCatalog) {
  await open(page);
  await uploadImage(page, 'front.png', solidPng(2400, 2400, [0, 120, 255]));
  await openSizes(page);
  await plusM(page).click();
}

const design = (page: Page) => page.evaluate(() => {
  const [d] = JSON.parse(localStorage.getItem('cart-designs') ?? '[]') as Array<{ files?: string; sides: string[]; prints: Array<{ side: string }> }>;
  return d ? { files: d.files ?? 'ready', sides: d.sides, prints: d.prints.map((p) => p.side) } : null;
});

/** Имена файлов позиций в IndexedDB. */
const assets = (page: Page) => page.evaluate(() => new Promise<string[]>((resolve) => {
  const open = indexedDB.open('pnhd-cart-designs');
  open.onsuccess = () => {
    const keys = open.result.transaction('assets').objectStore('assets').getAllKeys();
    keys.onsuccess = () => resolve(keys.result.map((k) => String(k).split('/')[1]).sort());
  };
}));

/** Держит файл невидимого холста, пока не позовут release. */
async function holdRenderer(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(RENDERER_CHUNK, async (route) => { await held; await route.continue(); });
  return () => release();
}

test('три стороны в двух цветах: пока собираются файлы, открытый макет не переключается', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'Стороны и цвета набираются в колонках компьютера; код подготовки общий');
  await openWithCatalog(page);
  await uploadImage(page, 'front.png', solidPng(900, 900, [0, 120, 255]));
  await page.getByRole('button', { name: 'Спина', exact: true }).click();
  await uploadImage(page, 'back.png', solidPng(900, 900, [255, 120, 0]));
  await page.getByRole('button', { name: 'Рукав П', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить текст' }).click();
  await page.keyboard.type('Пинхэд');
  await page.keyboard.press('Escape');
  const colors = page.getByRole('radiogroup', { name: 'Цвет изделия' }).getByRole('radio');
  await colors.nth(0).click();
  await plusM(page).click();
  await colors.nth(1).click();
  await plusM(page).click();

  // Что нажато на экране: вкладка стороны и цвет. При добавлении в корзину меняется только число штук.
  await page.evaluate(() => {
    const w = window as unknown as { changes: string[] };
    w.changes = [];
    const pressed = () => [...document.querySelectorAll('main button[aria-pressed="true"], [aria-label="Цвет изделия"] [aria-checked="true"]')].map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').replace(/, \d+\sшт$/, '')).join(', ');
    let last = pressed();
    new MutationObserver(() => {
      const now = pressed();
      if (now !== last) w.changes.push(`${last} → ${now}`);
      last = now;
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await addButton(page).click();
  const dialog = page.getByRole('dialog', { name: 'Добавлено в корзину' });
  await expect(dialog.locator('img')).toBeVisible();
  // Невидимый холст обходит все стороны и цвета — открытый макет при этом стоит на месте.
  await designFilesReady(page);
  expect(await page.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual([]);
  await dialog.getByRole('button', { name: 'Перейти в корзину' }).click();
  await expect(page).toHaveURL(/\/cart$/);

  expect(await design(page)).toEqual({
    files: 'ready', sides: ['front', 'back', 'sleeve_right'], prints: ['front', 'back', 'sleeve_right'],
  });
  expect(await assets(page)).toEqual([
    'original_0_front.png', 'original_1_back.png',
    'preview_0_back.png', 'preview_0_front.png', 'preview_0_sleeve_right.png',
    'preview_1_back.png', 'preview_1_front.png', 'preview_1_sleeve_right.png',
    'print_back_300dpi.png', 'print_front_300dpi.png', 'print_sleeve_right_300dpi.png', 'print_sleeve_right_vector.pdf',
  ]);
});

test('перезагрузка до готовности файлов: подготовка продолжается, фото в корзине появляется', async ({ page }) => {
  const release = await holdRenderer(page);
  await oneSide(page);
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible();
  expect(await design(page)).toEqual({ files: 'pending', sides: ['front'], prints: [] });

  await page.goto('/cart', { waitUntil: 'domcontentloaded' });
  const photo = page.getByRole('button', { name: /^Рассмотреть\sпринт\sкрупно/ });
  await expect(photo).toBeDisabled();
  release();
  await expect(photo.locator('img')).toBeVisible({ timeout: 30_000 });
  await expect(photo).toBeEnabled();
  await expect.poll(() => design(page)).toEqual({ files: 'ready', sides: ['front'], prints: ['front'] });
});

test('следующая страница отвечает медленно: оборванная загрузка холста не считается сбоем', async ({ page }) => {
  const release = await holdRenderer(page);
  await oneSide(page);
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible();
  // Прежняя страница живёт, пока сервер не ответит, и всё это время Safari отказывает ей в загрузках.
  await page.route('**/cart', async (route) => {
    await new Promise((resolve) => { setTimeout(resolve, 4000); });
    await route.continue();
  });
  await page.goto('/cart', { waitUntil: 'domcontentloaded' });
  expect(await design(page)).toEqual({ files: 'pending', sides: ['front'], prints: [] });
  release();
  await expect.poll(() => design(page), { timeout: 30_000 }).toEqual({ files: 'ready', sides: ['front'], prints: ['front'] });
});

test('перезагрузка, пока холст грузит картинку вещи: подготовка продолжается', async ({ page }) => {
  const release = await holdRenderer(page);
  await oneSide(page);
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible();
  await page.goto('/cart', { waitUntil: 'domcontentloaded' });
  let letImages = () => {};
  const imagesHeld = new Promise<void>((resolve) => { letImages = resolve; });
  let asked = 0;
  await page.route(/\/mockups\//, async (route) => { asked += 1; await imagesHeld; await route.continue(); });
  release();
  await expect.poll(() => asked).toBeGreaterThan(0);

  await page.reload({ waitUntil: 'domcontentloaded' });
  expect(await design(page)).toEqual({ files: 'pending', sides: ['front'], prints: [] });
  letImages();
  await expect.poll(() => design(page), { timeout: 30_000 }).toEqual({ files: 'ready', sides: ['front'], prints: ['front'] });
});

test('оформили раньше, чем собрались файлы: заказ ждёт их и уходит с файлом печати', async ({ page }) => {
  const release = await holdRenderer(page);
  let sent = 0;
  await page.route((url) => url.pathname === '/api/orders' && isSite(url), async (route) => {
    sent += 1;
    expect(route.request().postDataBuffer()!.includes('name="print_front"')).toBe(true);
    await route.continue();
  });
  // Сервер сверяет товар с каталогом: выдуманный он не примет.
  await oneSide(page, openConstructor);
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible();
  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByRole('button', { name: 'Готовим макет…' })).toBeDisabled();
  expect(sent).toBe(0);

  release();
  await expect(page).toHaveURL(/\/thanks/, { timeout: 45_000 });
  expect(sent).toBe(1);
});

test('файлы не собрались: корзина говорит об этом, «Повторить» собирает их заново', async ({ page }) => {
  let failing = true;
  await page.route(RENDERER_CHUNK, (route) => (failing ? route.abort() : route.continue()));
  await oneSide(page);
  await addButton(page).click();
  await page.getByRole('dialog', { name: 'Добавлено в корзину' }).getByRole('button', { name: 'Перейти в корзину' }).click();
  const failed = page.getByRole('alert').filter({ hasText: /Не\sполучилось подготовить макет к\sпечати/ });
  await expect(failed).toBeVisible();

  failing = false;
  await failed.getByRole('button', { name: 'Повторить' }).click();
  await expect(failed).toHaveCount(0);
  await expect.poll(() => design(page), { timeout: 30_000 }).toEqual({ files: 'ready', sides: ['front'], prints: ['front'] });
});

/** Считает заявки, которые ушли на сервер. Отчёты о сбое (client-error, failed) и выдача номера — не заявки. */
async function countOrders(page: Page) {
  const sent = { orders: 0 };
  await page.route((url) => url.pathname === '/api/orders' && isSite(url), async (route) => {
    sent.orders += 1;
    await route.continue();
  });
  return sent;
}

const prepareFailed = (page: Page) => page.getByText(/Не\sполучилось подготовить макет к\sпечати/);

test('файлы не собрались и на оформлении: заказ не уходит, «Повторить» собирает их и отправляет', async ({ page }) => {
  let failing = true;
  await page.route(RENDERER_CHUNK, (route) => (failing ? route.abort() : route.continue()));
  const sent = await countOrders(page);
  await oneSide(page, openConstructor);
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible();
  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(prepareFailed(page)).toBeVisible();
  expect(sent.orders).toBe(0);

  failing = false;
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page).toHaveURL(/\/thanks/, { timeout: 45_000 });
});

test('ушли с оформления, пока готовились файлы: заказ за спиной не отправляется', async ({ page }) => {
  const release = await holdRenderer(page);
  const sent = await countOrders(page);
  await oneSide(page, openConstructor);
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible();
  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByRole('button', { name: 'Готовим макет…' })).toBeDisabled();
  await page.getByRole('link', { name: 'Корзина, товаров: 1' }).click();
  await expect(page).toHaveURL(/\/cart$/);

  release();
  await designFilesReady(page);
  // Прежде в этот момент оформление, с которого ушли, отправляло заказ и чистило корзину.
  await page.waitForTimeout(3000);
  expect(sent.orders).toBe(0);
  await expect(page.getByRole('listitem').filter({ hasText: 'свой принт' })).toHaveCount(1);
});

test('у стороны нет файла печати: заказ не уходит', async ({ page }) => {
  const sent = await countOrders(page);
  await oneSide(page, openConstructor);
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible();
  await designFilesReady(page);
  await page.evaluate(() => {
    const designs = JSON.parse(localStorage.getItem('cart-designs')!) as Array<{ prints: unknown[] }>;
    designs[0].prints = [];
    localStorage.setItem('cart-designs', JSON.stringify(designs));
  });
  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(prepareFailed(page)).toBeVisible();
  expect(sent.orders).toBe(0);
});

test('позицию заняла вкладка, которая не работает: файлы собираются без неё', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440', 'Ждём 45 с, пока вкладка отзовётся; код общий');
  test.setTimeout(240_000);
  const release = await holdRenderer(page);
  await oneSide(page);
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible();
  const id = await page.evaluate(() => (JSON.parse(localStorage.getItem('cart-designs')!) as Array<{ id: string }>)[0].id);

  // Вторая вкладка того же сайта без самого сайта: она только держит замок позиции и ничего не собирает.
  await context.route('**/e2e-lock', (route) => route.fulfill({ contentType: 'text/html', body: '<title>lock</title>' }));
  const other = await context.newPage();
  await other.goto('/e2e-lock');
  await other.evaluate((name) => { navigator.locks.request(name, () => new Promise(() => {})); }, `design-files-${id}`);

  release();
  await expect.poll(() => design(page), { timeout: 120_000, intervals: [2000] }).toEqual({ files: 'ready', sides: ['front'], prints: ['front'] });
});

test('картинка на другой стороне не грузится: «В корзину» ведёт к ней, в корзину ничего не уходит', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'Стороны переключаются вкладками компьютера; проверка общая');
  // Адреса картинок в памяти браузера: по ним тест «теряет» картинку спины.
  await page.addInitScript(() => {
    const w = window as unknown as { urls: string[] };
    w.urls = [];
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (source) => {
      const url = make(source);
      w.urls.push(url);
      return url;
    };
  });
  await openWithCatalog(page);
  await uploadImage(page, 'front.png', solidPng(900, 900, [0, 120, 255]));
  await page.getByRole('button', { name: 'Спина', exact: true }).click();
  const before = await page.evaluate(() => (window as unknown as { urls: string[] }).urls.length);
  await uploadImage(page, 'back.png', solidPng(900, 900, [255, 120, 0]));
  await page.getByRole('button', { name: 'Перед, есть принт', exact: true }).click();
  await page.evaluate((from) => (window as unknown as { urls: string[] }).urls.slice(from).forEach((url) => URL.revokeObjectURL(url)), before);
  await plusM(page).click();
  await addButton(page).click();

  await expect(page.getByText(/Картинка «back\.png» не\sзагрузилась/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Спина, есть принт', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await design(page)).toBeNull();
});
