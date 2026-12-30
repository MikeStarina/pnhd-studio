import { randomBytes } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { ORDERS_DIR, PORT } from '../playwright.config';

/**
 * Запрос к самому сайту (сервер тестов), а не к бэкенду каталога. Различаем по порту, а не по имени хоста:
 * на локальном стенде бэкенд тоже на localhost, и перехват «всё, кроме localhost» пропускал бы тестовые заказы в него.
 */
export const isSite = (url: URL) => url.hostname === 'localhost' && url.port === String(PORT);

/** PNG одного цвета без сторонних библиотек: RGBA, без фильтров строк. */
export function solidPng(width: number, height: number, [r, g, b]: [number, number, number]): Buffer {
  const row = Buffer.alloc(1 + width * 4);
  for (let x = 0; x < width; x++) row.set([r, g, b, 255], 1 + x * 4);
  return encodePng(width, height, Buffer.concat(Array.from({ length: height }, () => row)));
}

/** PNG из случайных непрозрачных точек: не сжимается, поэтому весит как фото с телефона (около 4 байт на точку). */
export function noisePng(width: number, height: number): Buffer {
  const raw = randomBytes(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    for (let x = 0; x < width; x++) raw[row + 4 + x * 4] = 255;
  }
  return encodePng(width, height, raw);
}

/** Строки точек (перед каждой — байт фильтра 0) → файл PNG. */
function encodePng(width: number, height: number, raw: Buffer): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const x of buf) c = table[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Открывает конструктор и ждёт каталог (живой API) и холст. */
export async function openConstructor(page: Page) {
  // Плашка cookie сайта закрывает экран подложкой — считаем, что согласие уже дано.
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/constructor');
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('input[type=file]').first()).toBeAttached();
  // Каталог загружен и модель выбрана: до этого конструктор файл не принимает.
  await expect(page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true })).toBeVisible({ timeout: 60_000 });
}

export async function uploadImage(page: Page, name: string, png: Buffer) {
  const before = await layerCount(page);
  // Файл кладём в поле так же, как это делает браузер при выборе: поле сразу очищается обработчиком,
  // и файл, выставленный извне через setInputFiles, к этому моменту уже не читается.
  await page.evaluate(([b64, fileName]) => {
    const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], fileName, { type: 'image/png' }));
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, [png.toString('base64'), name] as const);
  await expect.poll(() => layerCount(page)).toBe(before + 1);
}

/** Сколько слоёв дизайна на холсте (узлы Konva с именем design). */
export const layerCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { Konva?: { stages: Array<{ find(s: string): unknown[] }> } }).Konva?.stages[0]?.find('.design').length ?? 0);

/**
 * Выбранная модель: в раскрытом списке — отмеченный пункт, в свёрнутом (компьютер, после выбора или по ссылке
 * на товар) — строка «Изменить модель: OVERSIZE».
 */
export const chosenModel = (page: Page) =>
  page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true })
    .or(page.getByRole('button', { name: /^Изменить модель:/, expanded: false }))
    // Пока список сворачивается, в DOM ещё и пункт, и строка: строка — раньше по порядку.
    .first();

/** Кнопка строки инструментов внизу экрана телефона: главная строка или строка выбранного слоя. */
export const tool = (page: Page, name: string) =>
  page.getByRole('navigation', { name: /^(Инструменты|Настройки принта)$/ }).getByRole('button', { name, exact: true });

/** Телефон: открывает панель инструмента, если она закрыта. На компьютере строки инструментов нет — ничего не делает. */
export async function openPanel(page: Page, name: string) {
  const button = tool(page, name);
  if ((await button.isVisible()) && (await button.getAttribute('aria-pressed')) !== 'true') await button.click();
}

/** Цвета изделия. На телефоне они в панели «Цвет». */
export async function showColors(page: Page) {
  const group = page.getByRole('radiogroup', { name: 'Цвет изделия' });
  await openPanel(page, 'Цвет');
  await expect(group).toBeVisible();
  return group;
}

/** Каталог готовых принтов: на телефоне — «Принты» в строке инструментов. */
export const openTemplates = (page: Page, isMobile: boolean) =>
  (isMobile ? tool(page, 'Принты') : page.getByRole('button', { name: /Готовые\sпринты/ }).first()).click();

/** Главная кнопка внизу: её подпись ведёт по шагам. */
export const mainButton = (page: Page, name: RegExp) => page.getByRole('button', { name }).last();

/**
 * Открывает размеры главной кнопкой. Телефон: пока выбран слой (сразу после загрузки картинки), под изделием —
 * его настройки, а строки итога с кнопкой нет: «Назад» возвращает её, и кнопка там называется «В корзину»
 * (при правке позиции из корзины — «Сохранить в корзине»).
 */
export async function openSizes(page: Page) {
  const back = tool(page, 'Назад');
  if (await back.isVisible()) await back.click();
  await mainButton(page, /Выбрать\sразмеры|^В\sкорзину|^Сохранить\sв\sкорзине/i).click({ force: true });
}

/**
 * Размеры → «В корзину». Пока размеры не выбраны, главная кнопка ведёт к размерам; на телефоне «В корзину»
 * сначала открывает окно заказа с размерами.
 */
export async function addToCart(page: Page, sizes: Record<string, number>) {
  await openSizes(page);
  for (const [size, qty] of Object.entries(sizes)) {
    const plus = page.getByRole('button', { name: `Больше ${size}`, exact: true });
    await plus.scrollIntoViewIfNeeded();
    for (let i = 0; i < qty; i++) await plus.click();
  }
  // Точное имя: шаг подсказки «Положи в корзину» тоже содержит «в корзину».
  // На телефоне под окном заказа остаётся кнопка строки итога: нужна последняя — в окне.
  await page.getByRole('button', { name: 'В корзину', exact: true }).last().click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible({ timeout: 90_000 });
}

/**
 * Контакты и согласие на оформлении; отзыв о конструкторе — если поле есть (во время акции);
 * свой файл — по желанию, поле есть, когда в корзине изделие с принтом.
 */
export async function fillCheckout(page: Page, feedback = 'Автотест: всё понятно', printFile = true) {
  await page.goto('/checkout');
  await page.getByLabel('Имя', { exact: true }).fill('Тест');
  await page.getByLabel('Фамилия').fill('Автотестов');
  await page.getByLabel('Телефон').fill('9001234567');
  await page.getByLabel('Почта').fill('autotest@example.com');
  await page.getByLabel('Ник в Telegram').fill('@pinhead_test');
  const field = page.getByLabel(/Отзыв\sо\sконструкторе/);
  if (feedback && (await field.count())) await field.fill(feedback);
  if (printFile) await page.locator('input[type=file][multiple]').setInputFiles({ name: 'maket.png', mimeType: 'image/png', buffer: solidPng(400, 400, [0, 0, 0]) });
  await page.getByLabel(/согласие\sна\sобработку/).check();
}

/** Кладёт в корзину две разные вещи: футболку REGULAR (M×2) и футболку OVERSIZE (L×1) с другой картинкой. */
export async function twoDesignsInCart(page: Page) {
  await openConstructor(page);
  await uploadImage(page, 'first.png', solidPng(1200, 1200, [255, 0, 170]));
  await addToCart(page, { M: 2 });
  const dialog = page.getByRole('dialog', { name: 'Добавлено в корзину' });
  await dialog.getByRole('button', { name: 'Сделать ещё вариант' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio').filter({ hasText: /^OVERSIZE\s*\d/ }).filter({ hasNotText: '92/8' }).click();
  await uploadImage(page, 'second.png', solidPng(900, 900, [20, 120, 255]));
  await addToCart(page, { L: 1 });
  await dialog.getByRole('button', { name: 'Перейти в корзину' }).click();
  await expect(page).toHaveURL(/\/cart$/, { timeout: 90_000 });
  await expect(page.getByRole('listitem').filter({ hasText: 'свой принт' })).toHaveCount(2);
}

/**
 * Номер, под которым наш сервер принял заявку: выдаёт его `/api/orders/number`, а принятие видно по статусу
 * `/api/orders`. Саму заявку не перехватываем: в WebKit `route.fetch()` теряет тело multipart с файлами,
 * и заявка падает только в тесте. Тело ответа `/api/orders` не читаем — после успеха страница сразу уходит
 * на «Спасибо», и браузер его уже не отдаёт.
 */
export async function acceptedNumber(page: Page): Promise<() => Promise<string>> {
  // Номер — промисом: ответ заявки может прийти раньше, чем дочитано тело ответа с номером.
  let issued: Promise<string> = Promise.resolve('');
  let number = '';
  page.on('response', async (response) => {
    const url = new URL(response.url());
    if (!isSite(url) || response.request().method() !== 'POST' || !response.ok()) return;
    if (url.pathname === '/api/orders/number') issued = response.json().then((body) => String(body.number ?? ''));
    if (url.pathname === '/api/orders') number = await issued;
  });
  return async () => {
    await expect.poll(() => number, { timeout: 90_000 }).not.toBe('');
    return number;
  };
}

/** Конструктор → корзина → оформление. Возвращает номер, под которым сервер принял изделие с принтом. */
export async function orderAndSubmit(page: Page, sizes: Record<string, number>): Promise<string> {
  await addToCart(page, sizes);
  await fillCheckout(page);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  return number();
}

export interface StoredMeta {
  status: string;
  total: number;
  order: {
    qty: number;
    method: string;
    /** Печать по сторонам: формат прайса и габарит принта в сантиметрах. */
    prints: Array<{ side: string; format: string; wCm: number; hCm: number }>;
    lines: Array<{ qty: number; perItem: number; sizes: Array<[string, number]> }>;
    promo?: boolean;
    promocode?: { name: string; percent: number; fullTotal: number };
    warnings?: string[];
    rejectedFiles?: string[];
    contacts: { email: string; telegram?: string; comment?: string };
  };
  files: Array<{ name: string; type: string }>;
}

/** Заявка, как её сохранил сервер. */
export async function readStored(number: string) {
  const dir = path.resolve(ORDERS_DIR, number);
  const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')) as StoredMeta;
  const file = (part: string) => {
    const f = meta.files.find((x) => x.name.includes(part));
    if (!f) throw new Error(`в заявке нет файла ${part}: ${meta.files.map((x) => x.name).join(', ')}`);
    return readFile(path.join(dir, 'files', f.name)).then((buf) => ({ name: f.name, buf }));
  };
  return { meta, file };
}

/** Сколько заявок в хранилище: рядом с ними лежат журнал и черновики писем — их не считаем. */
export const storedCount = async () => (await readdir(path.resolve(ORDERS_DIR)).catch(() => [])).filter((n) => /^ST-/.test(n)).length;

/** Перетаскивает слой дизайна мышью: index — номер слоя на холсте (-1 — верхний), сдвиг — в долях его размера. */
export async function dragLayer(page: Page, index: number, dxParts: number, dyParts: number) {
  const locate = () => page.evaluate((i) => {
    type Node = { getClientRect(): { x: number; y: number; width: number; height: number } };
    const stage = (window as unknown as { Konva: { stages: Array<{ find(s: string): Node[]; container(): HTMLElement }> } }).Konva.stages[0];
    const nodes = stage.find('.design');
    const rect = nodes[i < 0 ? nodes.length + i : i].getClientRect();
    const box = stage.container().getBoundingClientRect();
    return { x: box.left + rect.x + rect.width / 2, y: box.top + rect.y + rect.height / 2, w: rect.width, h: rect.height };
  }, index);
  // Слой появляется с анимацией, а раскладка ещё двигается (сворачивается баннер шагов): ждём, пока встанет.
  let r = await locate();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(250);
    const next = await locate();
    const still = Math.abs(next.x - r.x) + Math.abs(next.y - r.y) + Math.abs(next.w - r.w) < 0.5;
    r = next;
    if (still) break;
  }
  await page.mouse.move(r.x, r.y);
  await page.mouse.down();
  await page.mouse.move(r.x + (r.w * dxParts) / 2, r.y + (r.h * dyParts) / 2, { steps: 6 });
  await page.mouse.move(r.x + r.w * dxParts, r.y + r.h * dyParts, { steps: 6 });
  await page.mouse.up();
}

/** Ждёт, пока в фоне соберутся файлы (превью и файлы печати) всех изделий корзины. */
export const designFilesReady = (page: Page) => expect.poll(() => page.evaluate(() => {
  const designs = JSON.parse(localStorage.getItem('cart-designs') ?? '[]') as Array<{ files?: string }>;
  return designs.length > 0 && designs.every((d) => !d.files);
}), { timeout: 60_000 }).toBe(true);
