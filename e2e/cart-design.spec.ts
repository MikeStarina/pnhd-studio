import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { ORDERS_DIR } from '../playwright.config';
import { acceptedNumber, addToCart, fillCheckout, isSite, openConstructor, openSizes, readStored, solidPng, storedCount, uploadImage } from './helpers';

/**
 * Изделие из конструктора идёт в корзину (adr/0001): позиция «свой принт» с превью и окончательной ценой,
 * переживает перезагрузку, удаляется вместе со своими картинками в IndexedDB.
 */

/**
 * Главная кнопка итога. Точное имя: шаг подсказки «Положите в корзину» тоже содержит «в корзину».
 * Телефон: кнопка строки итога открывает окно заказа, в корзину кладёт такая же кнопка окна — она последняя.
 */
const addButton = (page: Page) => page.getByRole('button', { name: 'В корзину', exact: true }).last();

/** Размер из корзины перенёсся: в итоге — «1 шт по …». Телефон эту строку не показывает, там количество видно в окне заказа. */
const sizeMoved = (page: Page, isMobile: boolean) => {
  const line = page.getByText(/^1\sшт\sпо\s/).first();
  return isMobile ? expect(line).toBeAttached({ timeout: 60_000 }) : expect(line).toBeVisible({ timeout: 60_000 });
};

/** Телефон: окно заказа с размерами, в нём M — одна штука. На компьютере размеры уже на экране. */
async function openOrder(page: Page, isMobile: boolean) {
  if (!isMobile) return;
  await openSizes(page);
  await expect(page.getByLabel('Количество M', { exact: true })).toHaveValue('1');
}

/** Сколько картинок позиций лежит в IndexedDB корзины. */
const storedAssets = (page: Page) => page.evaluate(() => new Promise<number>((resolve, reject) => {
  const open = indexedDB.open('pnhd-cart-designs');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains('assets')) return resolve(0);
    const count = db.transaction('assets').objectStore('assets').count();
    count.onsuccess = () => resolve(count.result);
    count.onerror = () => reject(count.error);
  };
}));

test('изделие с принтом попадает в корзину и переживает перезагрузку', async ({ page }) => {
  await openConstructor(page);
  // Модель — сразу: на телефоне после загрузки картинки выбор модели скрыт.
  const model = (await page.getByRole('radiogroup', { name: 'Модель' }).getByRole('radio', { checked: true }).getAttribute('title'))!;
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));

  await openSizes(page);
  for (const [size, qty] of Object.entries({ M: 2, L: 1 })) {
    const plus = page.getByRole('button', { name: `Больше ${size}`, exact: true });
    await plus.scrollIntoViewIfNeeded();
    for (let i = 0; i < qty; i++) await plus.click();
  }
  // Сумма в итоге «досчитывается» анимацией — берём, когда перестала меняться.
  // Телефон: итог есть и в строке под изделием, и в окне заказа — нужен последний.
  const sum = page.getByTestId('constructor-total').last();
  let total = '';
  await expect.poll(async () => {
    const prev = total;
    total = (await sum.textContent())!.trim();
    return total === prev;
  }, { intervals: [600] }).toBe(true);

  await addButton(page).click();
  await page.getByRole('dialog', { name: 'Добавлено в корзину' }).getByRole('button', { name: 'Перейти в корзину' }).click({ timeout: 90_000 });
  await expect(page).toHaveURL(/\/cart$/);

  const item = page.getByRole('listitem').filter({ hasText: 'свой принт' });
  await expect(item.getByRole('heading', { name: new RegExp(model, 'i') })).toBeVisible();
  await expect(item.getByText('3 шт.')).toBeVisible();
  await expect(item.getByText(total).first()).toBeVisible();
  await expect(item.getByRole('button', { name: /^Рассмотреть\sпринт\sкрупно:\s.*,\sперед/ }).locator('img')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 1' })).toBeVisible();
  expect(await storedAssets(page)).toBeGreaterThan(0);

  await page.reload();
  await expect(item.getByText(total).first()).toBeVisible();
  await expect(item.getByRole('button', { name: /^Рассмотреть\sпринт\sкрупно:\s.*,\sперед/ }).locator('img')).toBeVisible();

  await item.getByRole('button', { name: /Удалить/ }).click();
  await expect(page.getByText('свой принт')).toHaveCount(0);
  await expect.poll(() => storedAssets(page)).toBe(0);
});

test('«Нанести принт» у товара в корзине: та же вещь и размеры, изделие с принтом заменяет её; правка позиции', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await page.goto('/cart');
  await page.getByRole('main').getByRole('link', { name: 'Нанести принт', exact: true }).click();

  await expect(page).toHaveURL(/\/constructor/);
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  // Размер из корзины перенёсся (итог — за 1 шт. с выбранным размером): можно загружать принт.
  await sizeMoved(page, isMobile);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await openOrder(page, isMobile);
  await addButton(page).click();
  await page.getByRole('dialog', { name: 'Добавлено в корзину' }).getByRole('button', { name: 'Перейти в корзину' }).click({ timeout: 90_000 });
  await expect(page).toHaveURL(/\/cart$/);
  const item = page.getByRole('listitem').filter({ hasText: 'свой принт' });
  // Размер M перенёсся в позицию с принтом: у неё степпер M и всего 1 шт.
  await expect(item.getByRole('button', { name: /^Добавить\sM/ })).toBeVisible();
  await expect(item.getByText('1 шт.', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 1' })).toBeVisible();

  // Правка: макет открывается, «Сохранить в корзине» заменяет позицию, а не добавляет вторую.
  await item.getByRole('link', { name: 'Изменить принт' }).click();
  const save = page.getByRole('button', { name: 'Сохранить в корзине', exact: true }).last();
  await expect(save).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await save.click();
  // Телефон: первое нажатие открыло окно заказа, сохраняет кнопка окна.
  if (isMobile) await save.click();
  await expect(page).toHaveURL(/\/cart$/, { timeout: 90_000 });
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 1' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'свой принт' })).toHaveCount(1);
});

test('«Нанести принт» у товара, чей размер записан в каталоге по-своему («m»): размер переезжает в конструктор', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('order') ?? '')).toContain('"name":"M"');
  const productId: string = await page.evaluate(() => JSON.parse(localStorage.getItem('order')!)[0].item._id);

  // В админке размер бывает записан как угодно («m», «2Xl»): каталог в браузере и корзина хранят его так же,
  // а конструктор приводит к «M», «XXL».
  await page.route((url) => url.pathname === '/api/products' && !isSite(url), async (route) => {
    const res = await route.fetch();
    const json = await res.json();
    for (const product of json.data) {
      if (product._id === productId) for (const size of product.sizes) if (size.name === 'M') size.name = 'm';
    }
    await route.fulfill({ response: res, json });
  });
  await page.evaluate(() => {
    const order = JSON.parse(localStorage.getItem('order')!);
    for (const size of order[0].item.sizes) if (size.name === 'M') size.name = 'm';
    localStorage.setItem('order', JSON.stringify(order));
  });
  await page.goto('/cart');
  await page.getByRole('main').getByRole('link', { name: 'Нанести принт', exact: true }).click();

  await expect(page).toHaveURL(/\/constructor/);
  await sizeMoved(page, isMobile);
  if (!isMobile) return;
  // Телефон: окно заказа открывается только с принтом.
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await openOrder(page, isMobile);
});

test('«Сделать ещё вариант» оставляет макет, размеры — заново: второе нажатие кладёт вторую позицию', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(600, 600, [20, 200, 60]));
  await openSizes(page);
  const plus = page.getByRole('button', { name: 'Больше M', exact: true });
  await plus.scrollIntoViewIfNeeded();
  await plus.click();

  const dialog = page.getByRole('dialog', { name: 'Добавлено в корзину' });
  await addButton(page).click();
  await expect(dialog.getByText(/свой принт,\s1\sшт/)).toBeVisible({ timeout: 90_000 });
  await dialog.getByRole('button', { name: 'Сделать ещё вариант' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/constructor/);

  await openSizes(page);
  await plus.scrollIntoViewIfNeeded();
  await plus.click();
  await addButton(page).click();
  await dialog.getByRole('button', { name: 'Перейти в корзину' }).click({ timeout: 90_000 });
  await expect(page.getByRole('listitem').filter({ hasText: 'свой принт' })).toHaveCount(2);
});

test('«Нанести принт» из корзины: перезагрузка не теряет работу; Escape закрывает «Добавлено» и возвращает фокус', async ({ page, isMobile }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await page.goto('/cart');
  await page.getByRole('main').getByRole('link', { name: 'Нанести принт', exact: true }).click();
  await sizeMoved(page, isMobile);
  await uploadImage(page, 'logo.png', solidPng(700, 700, [250, 120, 0]));
  await page.waitForTimeout(1200); // черновик сохраняется через 800 мс после правки

  await page.reload();
  // Принт и размер вернулись: главная кнопка сразу «В корзину» (без принта была бы «Добавить принт»).
  const add = addButton(page);
  await expect(add).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('dialog', { name: 'Продолжить дизайн?' })).toHaveCount(0);
  // Кнопка появляется раньше холста, а без холста превью для корзины снять не с чего — нажатие ничего не делает.
  await expect(page.locator('canvas').first()).toBeVisible({ timeout: 60_000 });

  // Нажатие мышью: Safari на macOS сам фокус на кнопку не ставит — конструктор ставит его сам, чтобы было куда вернуть.
  await add.click();
  // Телефон: первое нажатие открыло окно заказа, в корзину кладёт кнопка окна.
  if (isMobile) await add.click();
  const dialog = page.getByRole('dialog', { name: 'Добавлено в корзину' });
  await expect(dialog).toBeVisible({ timeout: 90_000 });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  if (!isMobile) await expect(add).toBeFocused();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 1' })).toBeVisible();
});

test('ссылка на правку позиции, которой уже нет, открывает обычный конструктор с подсказкой', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/constructor?edit=d-1-gone');
  await expect(page.getByText('Этого изделия уже нет в корзине — собери новое.')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: /Сохранить\sв\sкорзине/i })).toHaveCount(0);
});

test('количество изделия с принтом меняется в корзине: сумма пересчитывается, переживает перезагрузку', async ({ page }) => {
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [0, 120, 255]));
  await openSizes(page);
  const plusM = page.getByRole('button', { name: 'Больше M', exact: true });
  await plusM.scrollIntoViewIfNeeded();
  await plusM.click();
  await plusM.click();
  await addButton(page).click();
  await page.getByRole('dialog', { name: 'Добавлено в корзину' }).getByRole('button', { name: 'Перейти в корзину' }).click({ timeout: 90_000 });

  const item = page.getByRole('listitem').filter({ hasText: 'свой принт' });
  await expect(item.getByText('2 шт.')).toBeVisible();
  const unitText = (await item.getByText(/за\sшт\./).first().textContent())!;
  const unit = Number(unitText.replace(/\D/g, ''));
  const rub = (n: number) => `${n.toLocaleString('ru-RU').replace(/\s/g, ' ')} ₽`;

  // Позиции, добавленные раньше, несут в количестве размеры других моделей (хвост конструктора): степпер работает и с ними
  await page.evaluate(() => {
    const designs = JSON.parse(localStorage.getItem('cart-designs')!);
    designs[0].quantities['000000000000000000000000'] = { XL: 1 };
    localStorage.setItem('cart-designs', JSON.stringify(designs));
  });
  await page.reload();
  await expect(item.getByText('2 шт.')).toBeVisible();

  // Последнюю штуку «−» не убирает — для этого кнопка удаления; пока штук две, «−» доступна
  await item.getByRole('button', { name: /^Добавить\sM/ }).click();
  await expect(item.getByText('3 шт.')).toBeVisible();
  await expect.poll(async () => (await item.textContent())!.replace(/\s/g, ' ')).toContain(rub(unit * 3));

  await page.reload();
  await expect(item.getByText('3 шт.')).toBeVisible();

  // Превью открывает просмотр крупно: одна сторона — один кадр, листать нечего; Escape закрывает
  await item.getByRole('button', { name: /^Рассмотреть\sпринт\sкрупно/ }).click();
  const viewer = page.getByRole('dialog', { name: /Фото:/ });
  await expect(viewer.getByRole('img', { name: 'Перед: изделие с принтом' })).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Следующее фото' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();

  await item.getByRole('button', { name: /^Убрать\sM/ }).click();
  await item.getByRole('button', { name: /^Убрать\sM/ }).click();
  await expect(item.getByText('1 шт.')).toBeVisible();
  await expect(item.getByRole('button', { name: /^Убрать\sM/ })).toBeDisabled();
});

test('оформление отправляет изделие с принтом в заявку вместе с файлами; повтор шлёт только неотправленное', async ({ page }) => {
  // Заказ каталога (api.pnhd.ru) перехватываем: в настоящий бэкенд тестовые заказы не уходят.
  const catalogOrders: Array<Record<string, unknown>> = [];
  await page.route((url) => url.pathname === '/api/orders' && !isSite(url), async (route) => {
    catalogOrders.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"cat-777","paymentUrl":""}' });
  });
  // Первая отправка изделия на наш сервер срывается, вторая проходит.
  let designPosts = 0;
  await page.route((url) => url.pathname === '/api/orders' && isSite(url), async (route) => {
    designPosts += 1;
    if (designPosts === 1) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false}' });
    return route.continue();
  });

  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1000, 1000, [255, 0, 170]));
  await openSizes(page);
  const plus = page.getByRole('button', { name: 'Больше M', exact: true });
  await plus.scrollIntoViewIfNeeded();
  await plus.click();
  await plus.click();
  await addButton(page).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible({ timeout: 90_000 });

  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 2' })).toBeVisible();

  await page.goto('/checkout');
  await expect(page.getByText('свой принт').first()).toBeVisible();
  await page.getByLabel('Имя', { exact: true }).fill('Тест');
  await page.getByLabel('Фамилия').fill('Тестов');
  await page.getByLabel('Телефон').fill('9991234567');
  await page.getByLabel('Почта').fill('autotest@example.com');
  await page.getByLabel('Ник в Telegram').fill('@pinhead_test');
  // Во время акции отзыв о конструкторе — обязательное поле оформления.
  const feedback = page.getByLabel(/Отзыв\sо\sконструкторе/);
  if (await feedback.count()) await feedback.fill('Автотест: всё понятно');
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'maket.png', mimeType: 'image/png', buffer: solidPng(400, 400, [0, 0, 0]) });
  await page.getByLabel(/согласие\sна\sобработку/).check();
  const before = await storedCount();
  await page.getByRole('button', { name: 'Оформить заказ' }).click();

  await expect(page.getByRole('alert').filter({ hasText: 'Не удалось оформить заказ' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });

  // Заказ каталога ушёл один раз и без изделия из конструктора.
  expect(catalogOrders).toHaveLength(1);
  expect(JSON.stringify(catalogOrders[0])).not.toContain('свой принт');
  expect(designPosts).toBe(2);

  // Наш сервер сохранил заявку с файлами печати, превью, исходником, PDF и макетом.
  await expect.poll(storedCount).toBe(before + 1);
  // Рядом с заявками лежат журнал и черновики писем — берём только папки заявок.
  const dirs = (await readdir(path.resolve(ORDERS_DIR))).filter((d) => /^ST-/.test(d));
  const newest = (await Promise.all(dirs.map(async (d) => ({ d, t: (await stat(path.resolve(ORDERS_DIR, d))).mtimeMs }))))
    .sort((a, b) => b.t - a.t)[0].d;
  const { meta } = await readStored(newest);
  expect(meta.order.qty).toBe(2);
  expect(meta.order.contacts.email).toBe('autotest@example.com');
  expect((meta.order.contacts as { comment?: string }).comment).toContain('cat-777');
  const names = meta.files.map((f) => f.name).join(' ');
  for (const part of ['preview_0_front', 'print_front', 'logo', 'order_', 'design']) expect(names).toContain(part);

  await expect(page.getByRole('link', { name: 'Корзина, товаров: 0' })).toBeVisible();
  await expect.poll(() => storedAssets(page)).toBe(0);
});

test('каталог принят, изделие сорвалось, страницу перезагрузили: повторное оформление не создаёт второй заказ каталога', async ({ page }) => {
  const catalogOrders: unknown[] = [];
  await page.route((url) => url.pathname === '/api/orders' && !isSite(url), async (route) => {
    catalogOrders.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"cat-778","paymentUrl":""}' });
  });
  let designPosts = 0;
  await page.route((url) => url.pathname === '/api/orders' && isSite(url), async (route) => {
    designPosts += 1;
    if (designPosts === 1) return route.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false}' });
    return route.continue();
  });

  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1000, 1000, [255, 0, 170]));
  await addToCart(page, { M: 1 });
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 2' })).toBeVisible();

  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Не удалось оформить заказ' })).toBeVisible({ timeout: 60_000 });

  // Перезагрузка стирает память страницы; корзина остаётся полной.
  await fillCheckout(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  expect(catalogOrders).toHaveLength(1);
  expect(designPosts).toBe(2);
});

test('промокод действует на весь чек: изделие с принтом уходит в заявку со скидкой, сумма совпадает с экраном', async ({ page }) => {
  // Браузер проверяет код в api.pnhd.ru (перехват), сервер сайта — в заглушке e2e/promocode-stub.mjs: там тот же E2E10.
  await page.route('**/api/promocodes/**', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ promocode: [{ name: 'E2E10', mechanic: 'discount', discounted_item: 'all', discount_ratio: 0.9, message: '', _id: 'e2e-1' }] }),
  }));
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1000, 1000, [255, 0, 170]));
  await addToCart(page, { M: 2 });

  await fillCheckout(page);
  await page.getByLabel('Промокод').fill('E2E10');
  await page.getByRole('button', { name: 'Применить' }).click();
  const status = page.getByRole('status').filter({ hasText: 'E2E10' });
  await expect(status).toHaveText(/^Промокод\sE2E10\sприменён$/);

  const amount = async (label: string) =>
    Number((await page.locator('dt', { hasText: label }).locator('+ dd').innerText()).replace(/\D/g, ''));
  const full = await amount('Товары');
  const discounted = await amount('Со скидкой');
  expect(discounted).toBeLessThan(full);

  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });

  const { meta } = await readStored(await number());
  expect(meta.total).toBe(discounted);
  expect(meta.order.promocode).toEqual({ name: 'E2E10', percent: 10, fullTotal: full });
});

test('скидке от браузера сервер не верит: код, которого нет в бэкенде, оставляет полную цену и предупреждение менеджеру', async ({ page }) => {
  // Браузеру «подтверждаем» FAKE20, а в бэкенде (заглушке сервера) такого кода нет.
  await page.route('**/api/promocodes/**', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ promocode: [{ name: 'FAKE20', mechanic: 'discount', discounted_item: 'all', discount_ratio: 0.8, message: '', _id: 'fake' }] }),
  }));
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1000, 1000, [255, 0, 170]));
  await addToCart(page, { M: 1 });

  await fillCheckout(page);
  await page.getByLabel('Промокод').fill('FAKE20');
  await page.getByRole('button', { name: 'Применить' }).click();
  const full = Number((await page.locator('dt', { hasText: 'Товары' }).locator('+ dd').innerText()).replace(/\D/g, ''));

  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });

  const { meta } = await readStored(await number());
  expect(meta.total).toBe(full);
  expect(meta.order.promocode).toBeUndefined();
  expect(meta.order.warnings).toContain('Промокод FAKE20 не действует — цена без скидки, сверить с клиентом');
});

test('просмотр крупно: по одному кадру на сторону, в счётчике — название стороны', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'Стороны переключаются одинаково; на телефоне проверен сам просмотр');
  await openConstructor(page);
  await uploadImage(page, 'front.png', solidPng(900, 900, [0, 120, 255]));
  await page.getByRole('button', { name: 'Спина', exact: true }).click();
  await uploadImage(page, 'back.png', solidPng(900, 900, [255, 120, 0]));
  await openSizes(page);
  await page.getByRole('button', { name: 'Больше M', exact: true }).click();
  await addButton(page).click();
  await page.getByRole('dialog', { name: 'Добавлено в корзину' }).getByRole('button', { name: 'Перейти в корзину' }).click({ timeout: 90_000 });

  const viewer = page.getByRole('dialog', { name: /Фото:/ });
  await page.getByRole('button', { name: /^Рассмотреть\sпринт\sкрупно/ }).click();
  await expect(viewer.getByRole('status')).toHaveText(/^Перед, 1\sиз\s2$/);
  await viewer.getByRole('button', { name: 'Следующее фото' }).click();
  await expect(viewer.getByRole('status')).toHaveText(/^Спина, 2\sиз\s2$/);
  await expect(viewer.getByRole('img', { name: 'Спина: изделие с принтом' })).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Следующее фото' })).toBeDisabled();
});
