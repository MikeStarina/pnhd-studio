import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { acceptedNumber, addToCart, designFilesReady, fillCheckout, openConstructor, readStored, solidPng, uploadImage } from './helpers';

/**
 * Тираж считается по всем вещам с одинаковым принтом: та же картинка и тот же способ печати, вещь может быть любой.
 * У вещи с несколькими принтами каждый принт считается по своему тиражу.
 * Цены — из прайса студии, формат A6: DTF 450 ₽ за 1–9 шт и 350 ₽ от 10 шт, DTG на белом 450 и 400 ₽.
 */
const CATALOG_API = process.env.NEXT_PUBLIC_PNHD_API_URL || 'https://api.pnhd.ru';
const CONTACTS = { name: 'Тест', phone: '9001234567', email: 'autotest@example.com', delivery: 'pickup', consent: true };
const PINK = solidPng(400, 400, [255, 0, 170]);
const BLUE = solidPng(400, 400, [20, 120, 255]);
const GREEN = solidPng(400, 400, [20, 200, 90]);

interface ApiProduct { _id: string; name: string; color: string; type: string; isForPrinting?: boolean; sizes: Array<{ name: string }> }
type PrintSide = 'front' | 'back';
interface Item {
  garment: 'tshirt' | 'hoodie';
  qty: number;
  method?: 'dtf' | 'dtg';
  prints: Partial<Record<PrintSide, Buffer>>;
  /** Поверх слоя картинки: поворот, кадр, отражение. */
  layer?: Record<string, unknown>;
  text?: string;
  /** Поверх слоя надписи: выравнивание, межстрочный шаг. */
  textLayer?: Record<string, unknown>;
  /** Размеры, которых нет в каталоге: в заказ они не попадают. */
  unknownSizes?: Record<string, number>;
}
interface StoredItem { qty: number; total: number; lines: Array<{ sides: Array<{ side: string; price: number }> }> }

async function whiteProduct(request: APIRequestContext, type: Item['garment']): Promise<string> {
  const { data } = (await (await request.get(`${CATALOG_API}/api/products`)).json()) as { data: ApiProduct[] };
  const found = data.find((p) => p.isForPrinting && p.type === type && /REGULAR/.test(p.name) && /^бел/i.test(p.color) && p.sizes.some((s) => s.name === 'M'));
  if (!found) throw new Error(`в каталоге нет белой вещи ${type} REGULAR с размером M`);
  return found._id;
}

const issueNumber = async (request: APIRequestContext) => String((await (await request.post('/api/orders/number')).json()).number);

/** Шлёт заявку так же, как оформление; возвращает ответ сервера. */
async function sendOrder(
  request: APIRequestContext, number: string, items: Item[], extra: (item: Item, i: number) => Record<string, unknown> = () => ({}),
): Promise<{ number: string; duplicate?: boolean }> {
  const ids = { tshirt: await whiteProduct(request, 'tshirt'), hoodie: await whiteProduct(request, 'hoodie') };
  const files: Record<string, { name: string; mimeType: string; buffer: Buffer }> = {};
  const parts = items.map((item, i) => {
    const field = (name: string) => (i ? `i${i}_${name}` : name);
    const prints = Object.entries(item.prints) as Array<[PrintSide, Buffer]>;
    prints.forEach(([side, buffer], n) => {
      files[field(`print_${side}`)] = { name: `print_${side}.png`, mimeType: 'image/png', buffer };
      // Имя файла у каждой вещи своё: одинаковый принт узнаётся по содержимому.
      files[field(`original_${n}`)] = { name: `file-${i}-${n}.png`, mimeType: 'image/png', buffer };
    });
    const layers = prints.flatMap(([side], n) => [
      { kind: 'image', id: `l${i}${n}`, side, x: 0.1 * i, y: 0.2, width: 0.3, rotation: 0, fileName: 'x.png', original: n, isVector: false, naturalWidth: 400, naturalHeight: 400, ...item.layer },
      ...(item.text ? [{ kind: 'text', id: `t${i}${n}`, side, x: 0.5, y: 0.5, rotation: 0, text: item.text, fontFamily: 'Roboto', fontSize: 0.1, fill: '#000000', ...item.textLayer }] : []),
    ]);
    files[field('design_json')] = { name: 'design.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, method: item.method ?? 'dtf', layers })) };
    return {
      method: item.method ?? 'dtf', lines: [{ productId: ids[item.garment], sizes: { M: item.qty, ...item.unknownSizes } }],
      printSizes: prints.map(([side]) => ({ side, wCm: 9, hCm: 9 })), ...extra(item, i),
    };
  });
  const res = await request.post('/api/orders', {
    multipart: { order: JSON.stringify({ number, ...parts[0], ...(parts.length > 1 ? { items: parts.slice(1) } : {}), contacts: CONTACTS }), ...files },
  });
  expect(res.status(), await res.text()).toBe(200);
  return res.json();
}

/** Цена печати за штуку по вещам и сторонам, как её посчитал сервер. */
async function serverPrices(request: APIRequestContext, items: Item[], extra?: Parameters<typeof sendOrder>[3]) {
  const number = await issueNumber(request);
  await sendOrder(request, number, items, extra);
  const { meta } = await readStored(number);
  const order = meta.order as unknown as StoredItem & { items?: StoredItem[] };
  return {
    prices: (order.items ?? [order]).map((x) => Object.fromEntries(x.lines[0].sides.map((s) => [s.side, s.price]))),
    warnings: meta.order.warnings ?? [],
  };
}

test.describe('сервер', () => {
  test.skip(({ isMobile, browserName }) => !!isMobile || browserName !== 'chromium', 'расчёт на сервере не зависит от браузера');

  test('6 футболок и 5 худи с одним принтом: тираж 11, у обоих цена «от 10 шт»', async ({ request }) => {
    const { prices } = await serverPrices(request, [
      { garment: 'tshirt', qty: 6, prints: { front: PINK } }, { garment: 'hoodie', qty: 5, prints: { front: PINK } },
    ]);
    expect(prices).toEqual([{ front: 350 }, { front: 350 }]);
  });

  test('6 футболок и 5 худи с разными принтами: тиражи 6 и 5', async ({ request }) => {
    const { prices } = await serverPrices(request, [
      { garment: 'tshirt', qty: 6, prints: { front: PINK } }, { garment: 'hoodie', qty: 5, prints: { front: BLUE } },
    ]);
    expect(prices).toEqual([{ front: 450 }, { front: 450 }]);
  });

  test('одна картинка разными способами печати считается отдельно', async ({ request }) => {
    const { prices } = await serverPrices(request, [
      { garment: 'tshirt', qty: 6, method: 'dtf', prints: { front: PINK } }, { garment: 'hoodie', qty: 5, method: 'dtg', prints: { front: PINK } },
    ]);
    expect(prices).toEqual([{ front: 450 }, { front: 450 }]);
  });

  test('совпал только логотип на груди: дешевле он, а спины считаются по своим тиражам', async ({ request }) => {
    const { prices } = await serverPrices(request, [
      { garment: 'tshirt', qty: 6, prints: { front: PINK, back: BLUE } }, { garment: 'hoodie', qty: 5, prints: { front: PINK, back: GREEN } },
    ]);
    expect(prices).toEqual([{ front: 350, back: 450 }, { front: 350, back: 450 }]);
  });

  test('одна картинка на груди и спине — одна вещь в тираже, а не две', async ({ request }) => {
    const { prices } = await serverPrices(request, [{ garment: 'tshirt', qty: 6, prints: { front: PINK, back: PINK } }]);
    expect(prices).toEqual([{ front: 450, back: 450 }]);
  });

  test('место на вещи принт не меняет, а надпись, кадр и отражение меняют', async ({ request }) => {
    const pair = (a: Partial<Item>, b: Partial<Item>): Item[] => [
      { garment: 'tshirt', qty: 6, prints: { front: PINK }, ...a }, { garment: 'hoodie', qty: 5, prints: { front: PINK }, ...b },
    ];
    expect((await serverPrices(request, pair({}, { prints: { back: PINK }, layer: { rotation: 15 } }))).prices).toEqual([{ front: 350 }, { back: 350 }]);
    expect((await serverPrices(request, pair({ text: 'Петя' }, { text: 'Петя' }))).prices).toEqual([{ front: 350 }, { front: 350 }]);
    expect((await serverPrices(request, pair({ text: 'Петя' }, { text: 'Вася' }))).prices).toEqual([{ front: 450 }, { front: 450 }]);
    expect((await serverPrices(request, pair({}, { layer: { flipX: true } }))).prices).toEqual([{ front: 450 }, { front: 450 }]);
    expect((await serverPrices(request, pair({}, { layer: { cropped: true, crop: { x: 0, y: 0, width: 200, height: 200 } } }))).prices)
      .toEqual([{ front: 450 }, { front: 450 }]);
  });

  test('у надписи в несколько строк выравнивание и межстрочный шаг меняют принт, у надписи в одну строку — нет', async ({ request }) => {
    const pair = (text: string, a: Record<string, unknown>, b: Record<string, unknown>): Item[] => [
      { garment: 'tshirt', qty: 6, prints: { front: PINK }, text, textLayer: { align: 'left', lineHeight: 1.1, ...a } },
      { garment: 'hoodie', qty: 5, prints: { front: PINK }, text, textLayer: { align: 'left', lineHeight: 1.1, ...b } },
    ];
    const prices = async (...args: Parameters<typeof pair>) => (await serverPrices(request, pair(...args))).prices;
    expect(await prices('Команда\nмечты', {}, {})).toEqual([{ front: 350 }, { front: 350 }]);
    expect(await prices('Команда\nмечты', {}, { align: 'center' })).toEqual([{ front: 450 }, { front: 450 }]);
    expect(await prices('Команда\nмечты', {}, { lineHeight: 1.6 })).toEqual([{ front: 450 }, { front: 450 }]);
    expect(await prices('Команда', {}, { align: 'center', lineHeight: 1.6 })).toEqual([{ front: 350 }, { front: 350 }]);
  });

  test('размер, которого нет в каталоге, в тираж не входит', async ({ request }) => {
    const { prices } = await serverPrices(request, [{ garment: 'tshirt', qty: 1, prints: { front: PINK }, unknownSizes: { 'Нет такого': 50 } }]);
    expect(prices).toEqual([{ front: 450 }]);
  });

  test('повтор принятой заявки узнаётся, даже если изменилась соседняя часть заказа', async ({ request }) => {
    const number = await issueNumber(request);
    const items: Item[] = [{ garment: 'tshirt', qty: 2, prints: { front: PINK } }, { garment: 'hoodie', qty: 2, prints: { front: PINK } }];
    await sendOrder(request, number, items, () => ({ runExtra: { front: 10 } }));
    expect(await sendOrder(request, number, items, () => ({ runExtra: { front: 11 } }))).toMatchObject({ number, duplicate: true });
    // Изменилась сама заявка — это уже другой заказ.
    const changed = await sendOrder(request, number, [{ ...items[0], qty: 3 }, items[1]], () => ({ runExtra: { front: 10 } }));
    expect(changed.number).not.toBe(number);
  });

  test('заявка со старой страницы, без данных о картинках: вещи считаются по отдельности', async ({ request }) => {
    const { prices } = await serverPrices(request, [
      { garment: 'tshirt', qty: 6, prints: { front: PINK }, layer: { original: undefined } },
      { garment: 'hoodie', qty: 5, prints: { front: PINK }, layer: { original: undefined } },
    ]);
    expect(prices).toEqual([{ front: 450 }, { front: 450 }]);
  });

  test('часть большого заказа: вещи из других заявок входят в тираж, менеджер видит, что сверить', async ({ request }) => {
    const { prices, warnings } = await serverPrices(request, [{ garment: 'tshirt', qty: 2, prints: { front: PINK } }], () => ({ runExtra: { front: 10 } }));
    expect(prices).toEqual([{ front: 350 }]);
    expect(warnings.join('\n')).toContain('цена за тираж 12 шт вместе с другими заявками');
  });
});

/** Открывает чистый конструктор: принт прошлой вещи остаётся в черновике, его не продолжаем. */
async function freshConstructor(page: Page) {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/constructor');
  const draft = page.getByRole('button', { name: 'Начать новый' });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await draft.click({ timeout: 5_000 }).catch(() => undefined);
}

const pickHoodie = async (page: Page) => {
  const list = page.getByRole('radiogroup', { name: 'Модель' });
  if (!(await list.isVisible())) await page.getByRole('button', { name: /^Изменить модель:/ }).click();
  const hoodies = page.getByRole('button', { name: /^Худи/ }).or(page.getByRole('tab', { name: /^Худи/ })).or(page.getByRole('radio', { name: /^Худи/ })).first();
  if (await hoodies.isVisible()) await hoodies.click();
  await list.getByRole('radio').filter({ hasText: /^REGULAR/ }).first().click();
};

const note = (page: Page) => page.getByText(/^Один принт на\s\d+\sвещ/);

test('корзина: общий тираж виден и пересчитывается сразу, сервер считает ту же сумму', async ({ page, isMobile }) => {
  test.skip(isMobile, 'выбор модели на телефоне идёт другими шагами; строка корзины на телефоне — в скриншотах');
  test.setTimeout(150_000);
  await openConstructor(page);
  await uploadImage(page, 'logo.png', PINK);
  await addToCart(page, { M: 6 });

  // Тот же файл под другим именем: второй раз загружен отдельно.
  await freshConstructor(page);
  await pickHoodie(page);
  await uploadImage(page, 'copy.png', PINK);
  await page.getByRole('button', { name: 'Больше M', exact: true }).click();
  // Конструктор уже знает про шесть футболок в корзине: 6 + 1 — ещё базовая цена.
  await expect(page.getByText(/Цена печати за\sтираж от/)).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Больше M', exact: true }).click();
  // Разбивка цены при выбранном слое свёрнута — проверяем, что строка есть.
  await expect(page.getByText(/Цена печати за\sтираж от 10\sшт/)).toBeAttached();
  await page.getByRole('button', { name: 'В корзину', exact: true }).click();
  await page.getByRole('button', { name: 'Перейти в корзину' }).click({ timeout: 60_000 });
  await expect(page).toHaveURL(/\/cart$/, { timeout: 90_000 });

  await expect(note(page)).toHaveText([/^Один принт на\s11\sвещах, цена за\sтираж$/, /^Один принт на\s11\sвещах, цена за\sтираж$/]);
  const less = page.getByRole('button', { name: /^Убрать M/ });
  await less.first().click();
  await expect(note(page).first()).toHaveText(/на\s10\sвещах/);
  await less.first().click();
  await expect(note(page)).toHaveCount(0);
  const more = page.getByRole('button', { name: /^Добавить M/ });
  await more.first().click();
  await expect(note(page)).toHaveCount(2);

  // Корзина, собранная до выкладки: отпечатков принтов в ней нет, сайт дописывает их сам.
  const dropKeys = (target: Page) => target.evaluate(() => {
    const items = JSON.parse(localStorage.getItem('cart-designs')!) as Array<{ printKeys?: unknown }>;
    localStorage.setItem('cart-designs', JSON.stringify(items.map(({ printKeys, ...item }) => item)));
  });
  await dropKeys(page);
  await page.reload();
  await expect(note(page)).toHaveCount(2);

  // Соседняя вкладка со старой версией сайта записала корзину без отпечатков: дописываем без перезагрузки.
  const other = await page.context().newPage();
  await other.goto('/robots.txt');
  await dropKeys(other);
  await expect.poll(() => other.evaluate(() => (JSON.parse(localStorage.getItem('cart-designs')!) as Array<{ printKeys?: object }>)
    .map((d) => Object.keys(d.printKeys ?? {})))).toEqual([['front'], ['front']]);
  await other.close();
  await expect(note(page)).toHaveCount(2);

  // Картинка один раз не прочиталась: неполные отпечатки не сохраняются, следующая загрузка пробует снова.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-broken-images')) return;
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function broken(key) {
      if (String(key).includes('/original_')) throw new DOMException('e2e', 'UnknownError');
      return get.call(this, key);
    };
  });
  await dropKeys(page);
  await page.evaluate(() => sessionStorage.setItem('e2e-broken-images', '1'));
  await page.reload();
  await expect(page.getByRole('link', { name: 'Изменить принт' })).toHaveCount(2);
  await expect(page.getByRole('button', { name: /^Добавить M/ }).first()).toBeEnabled();
  await expect(note(page)).toHaveCount(0);
  await page.evaluate(() => sessionStorage.removeItem('e2e-broken-images'));
  await page.reload();
  await expect(note(page)).toHaveCount(2);

  await fillCheckout(page, undefined, false);
  // Картинка мельче 150 dpi: оформление ждёт выбора, как её печатать.
  const asIs = page.getByText(/^Печатать как\sесть$/);
  if (await asIs.isVisible()) await asIs.click();
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const { meta } = await readStored(await number());
  expect(meta.order.qty).toBe(10);
  // «Спасибо» показывает сумму, которую видел покупатель: сервер посчитал ту же.
  await expect(page.getByRole('main')).toContainText(new RegExp(`${meta.total.toLocaleString('ru-RU').replace(/\s/g, '\\s')}\\s₽`));
});

test('12 изделий с одним принтом уходят двумя заявками, а цена за тираж — по всем двенадцати', async ({ page, isMobile }) => {
  test.skip(isMobile, 'деление на заявки не зависит от экрана');
  test.setTimeout(150_000);
  await openConstructor(page);
  await uploadImage(page, 'logo.png', PINK);
  await addToCart(page, { M: 1 });
  await designFilesReady(page);
  // Ещё одиннадцать таких же позиций: картинки у них общие с первой.
  await page.evaluate(() => {
    const [design] = JSON.parse(localStorage.getItem('cart-designs')!) as Array<{ id: string }>;
    localStorage.setItem('cart-designs', JSON.stringify([design, ...Array.from({ length: 11 }, (_, i) => ({ ...design, id: `${design.id}-${i}` }))]));
  });
  await fillCheckout(page, undefined, false);
  const asIs = page.getByText(/^Печатать как\sесть$/);
  if (await asIs.isVisible()) await asIs.click();
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  await expect(page.getByRole('main')).toContainText(/ST-\d+[^]*ST-\d+/);
  const numbers = [...new Set((await page.getByRole('main').textContent())!.match(/ST-\d+/g))];
  expect(numbers).toHaveLength(2);
  const orders = await Promise.all(numbers.map(async (n) => (await readStored(n)).meta.order as unknown as StoredItem & { items: StoredItem[]; warnings: string[] }));
  orders.sort((a, b) => b.qty - a.qty);
  expect(orders.map((x) => x.qty)).toEqual([10, 2]);
  // REGULAR 1 200 ₽ и печать A6 от 10 шт — 350 ₽: две вещи второй заявки не дороже остальных.
  expect(orders.map((x) => x.total)).toEqual([15_500, 3_100]);
  for (const x of orders) expect(x.warnings.join('\n')).toContain('цена за тираж 12 шт вместе с другими заявками');
});

test('главная: тираж считается по вещам с одинаковым принтом', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toContainText(/Тираж считается по\sвсем вещам с\sодинаковым принтом/);
  await expect(page.locator('body')).not.toContainText(/Тираж считается по\sвсему заказу/);
});
