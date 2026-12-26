import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { acceptedNumber, addToCart, fillCheckout, mainButton, openConstructor, orderAndSubmit, solidPng, twoDesignsInCart, uploadImage } from './helpers';

/** Клиент получает номер сразу, а в Битрикс заявка уходит в фоне: журнал заглушки читаем после доставки. */
const delivered = (n: string) => expect.poll(async () =>
  (JSON.parse(await readFile(`data/e2e-orders-bitrix/${n}/meta.json`, 'utf8').catch(() => '{}')) as { status?: string }).status,
{ timeout: 60_000 }).toBe('delivered');

/** Схема полей сделки — от CRM Pinhead. Идёт только с playwright.bitrix.config.ts (там заглушка Битрикса). */
test('изделие из конструктора, оформленное в корзине, создаёт сделку в воронке «Студия» с полями аналитики', async ({ page, context }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await context.addCookies([{ name: 'roistat_visit', value: '4815162', url: 'http://localhost:3114' }]);
  // Метрика в тестах не грузится: подставляем её ответ на getClientID.
  await page.addInitScript(() => {
    (window as unknown as { ym: unknown }).ym = (_id: number, cmd: string, cb?: (id: string) => void) => {
      if (cmd === 'getClientID') cb?.('1732000000123456789');
    };
  });
  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  // По объявлению клиент приходит на главную, а в конструктор переходит уже без меток в адресе.
  await page.goto('/?utm_source=yandex&utm_medium=cpc');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
  const number = await orderAndSubmit(page, { M: 2 });
  await delivered(number);

  const calls = (await readFile(log!, 'utf8')).trim().split('\n').map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const deal = calls.find((c) => c.method === 'crm.deal.add')!.body.fields;
  expect(deal).toMatchObject({
    CATEGORY_ID: 52,
    CONTACT_ID: 7,
    CURRENCY_ID: 'RUB',
    UF_CRM_1700558521016: number,
    UF_CRM_DCT_YA_CID: '1732000000123456789',
    UF_CRM_ROISTAT: '4815162',
    UF_CRM_6A7B1BE7505A0: 2256,
    UF_CRM_DEAL_URL_PAGE: 2506, // заявка с принтом уходит с оформления корзины
    UTM_SOURCE: 'yandex',
    UTM_MEDIUM: 'cpc',
  });
  expect(deal.OPPORTUNITY).toBeGreaterThan(0);
  // Источник сделки ставит Roistat по визиту — сайт его не задаёт.
  expect(deal).not.toHaveProperty('SOURCE_ID');
  expect(deal).not.toHaveProperty('SOURCE_DESCRIPTION');
  const contact = calls.find((c) => c.method === 'crm.contact.add')!.body.fields;
  expect(contact).not.toHaveProperty('SOURCE_ID');
  // Ник — в стандартное поле «Мессенджеры» контакта, чтобы менеджер открыл чат из карточки; и строкой в сделке.
  expect(contact.IM).toEqual([{ VALUE: 'pinhead_test', VALUE_TYPE: 'TELEGRAM' }]);
  // Второй адрес почты из ника — по нему ChatApp связывает контакт с перепиской в Telegram.
  expect((contact.EMAIL as { VALUE: string }[]).map((e) => e.VALUE)).toContain('pinhead_test@telegram.chatapp.online');
  expect(deal.COMMENTS).toContain('Telegram: @pinhead_test');
  expect(calls.filter((c) => c.method === 'crm.timeline.comment.add').length).toBeGreaterThan(0);
});

test('описание сделки: позиции по цветам с заголовками и ценами, итог; без сводки, служебных строк и «Проверить», когда проверять нечего', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [230, 20, 20]));
  // Два цвета одной модели: размеры у каждого свои.
  await mainButton(page, /Выбрать\sразмеры/i).click({ force: true });
  await page.getByRole('button', { name: 'Больше M', exact: true }).click();
  await page.getByRole('button', { name: 'Больше L', exact: true }).click();
  await page.getByRole('button', { name: 'Больше L', exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Цвет изделия' }).getByRole('radio', { name: /^бел/i }).first().click();
  await page.getByRole('button', { name: 'Больше M', exact: true }).click();
  await page.getByRole('button', { name: 'В корзину', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Добавлено в корзину' })).toBeVisible({ timeout: 90_000 });
  await fillCheckout(page);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const n = await number();

  const calls = (await readFile(log!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const deal = calls.filter((c) => c.method === 'crm.deal.add').map((c) => c.body.fields).find((f) => f.UF_CRM_1700558521016 === n)!;
  const text = String(deal.COMMENTS);
  const rub = '[\\d\\u00a0\\u202f ]+ ₽';
  const position = (i: number, color: string, sizes: string, qty: number) =>
    `<b>Позиция ${i} из 2</b><br>Футболка [^<]+, ${color}[^<]* — ${rub} за шт<br>Размеры: ${sizes}<br>`
    + `Печать DT[FG]: перед, формат A\\d \\(примерно \\d+ × \\d+ см\\) — ${rub} за шт<br>`
    + `Сумма: ${rub} × ${qty} шт = ${rub}<br><br>`;
  expect(text).toMatch(new RegExp(
    `^🧩 Заявка № ${n} из конструктора<br><br>${position(1, 'черн', 'M — 1 шт, L — 2 шт', 3)}${position(2, 'бел', 'M — 1 шт', 1)}`
    + `<b>Итого: 4 шт, ${rub}</b><br>по расчёту конструктора, перед счётом проверить<br><br><b>Клиент</b>`,
  ));
  expect(text).not.toMatch(/Изделия|Расчёт/);
  expect(text).toContain('Telegram: @pinhead_test, https://t.me/pinhead_test');
  expect(text).not.toContain('Проверить</b>');
  expect(text).not.toContain('Служебное');
  expect(text).not.toContain('Источник входа');
});

test('несколько изделий со своим принтом — одна сделка: все позиции в описании, файлы всех изделий в ленте', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await twoDesignsInCart(page);
  await fillCheckout(page);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const n = await number();
  await delivered(n);

  const calls = (await readFile(log!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const deals = calls.filter((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === n);
  expect(deals).toHaveLength(1);
  const deal = deals[0].body.fields;
  expect(deal.TITLE).toBe(`Конструктор № ${n}: 2 изд., Футболка REGULAR, Футболка OVERSIZE, 3 шт`);
  const rub = '[\\d\\u00a0\\u202f ]+ ₽';
  const position = (i: number, name: string, sizes: string, qty: number) =>
    `<b>Изделие ${i} из 2</b><br>${name}, [^<]+ — ${rub} за шт<br>Размеры: ${sizes}<br>`
    + `Печать DT[FG]: перед, формат A\\d \\(примерно \\d+ × \\d+ см\\) — ${rub} за шт<br>`
    + `Сумма: ${rub} × ${qty} шт = ${rub}<br><br>`;
  expect(String(deal.COMMENTS)).toMatch(new RegExp(
    `^🧩 Заявка № ${n} из конструктора<br><br>${position(1, 'Футболка REGULAR', 'M — 2 шт', 2)}${position(2, 'Футболка OVERSIZE', 'L — 1 шт', 1)}`
    + `<b>Итого: 3 шт, ${rub}</b>`,
  ));
  expect(deal.OPPORTUNITY).toBe(6800);

  // Файлы обоих изделий — в ленте одной сделки; PDF заказа один.
  const sent = calls.filter((c) => c.method === 'crm.timeline.comment.add')
    .flatMap((c) => ((c.body.fields.FILES ?? []) as Array<[string, string]>).map(([name]) => name))
    .filter((name) => name.includes(n));
  for (const part of [`${n}_print_front.pdf`, `${n}_2_print_front.pdf`, `${n}_1_maket.jpg`, `${n}_2_maket.jpg`, 'first', 'second']) {
    expect(sent.some((name) => name.includes(part)), `${part} в ${sent.join(', ')}`).toBe(true);
  }
  expect(sent.filter((name) => name.includes(`order_${n}`))).toHaveLength(1);
});

/**
 * Заявка, сохранённая прошлым процессом и не доставленная: кладём её запись прямо в хранилище, цикл повтора
 * отправляет её в Битрикс. Возвращает описание созданной сделки.
 */
async function resendStored(number: string, order: Record<string, unknown>): Promise<string> {
  const dir = `data/e2e-orders-bitrix/${number}`;
  await mkdir(`${dir}/files`, { recursive: true });
  await writeFile(`${dir}/meta.json`, JSON.stringify({
    number, fingerprint: number, status: 'pending', receivedAt: new Date().toISOString(), attempts: 0,
    total: order.total, order: { number, fingerprint: number, ...order }, files: [],
  }));
  try {
    await delivered(number);
    const calls = (await readFile(process.env.BITRIX_STUB_LOG!, 'utf8')).trim().split('\n')
      .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
    return String(calls.filter((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === number).at(-1)?.body.fields.COMMENTS);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Заявка в том виде, как её сохранял сервер до разбивки цены по изделию и сторонам печати. */
const LEGACY_ORDER = {
  garment: { name: 'Футболка REGULAR' },
  method: 'dtf',
  lines: [{ color: 'черный', sizes: [['M', 2]], qty: 2, perItem: 1750, total: 3500 }],
  qty: 2,
  total: 3500,
  sides: ['перед A5 ≈15×15 см'],
  promo: false,
  contacts: {
    name: 'Тест Автотестов', phone: '+79001234567', email: 'autotest@example.com', telegram: '@pinhead_test',
    delivery: 'pickup', city: '', address: '', comment: '',
  },
  utm: {}, clientId: '', source: '', page: '', roistat: '', rejectedFiles: [],
};

test('заявка, сохранённая до разбивки цены, после перезапуска уходит в Битрикс в прежнем виде, а не застревает', async () => {
  test.skip(!process.env.BITRIX_STUB_LOG, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  const text = await resendStored('ST-9996', LEGACY_ORDER);
  expect(text).toBe('🧩 Заявка № ST-9996 из конструктора<br><br>'
    + '<b>Позиция</b><br>Футболка REGULAR, черный<br>Размеры: M — 2 шт<br>Печать DTF: перед A5 ≈15×15 см<br>Сумма: 1\u00a0750 ₽ × 2 шт = 3\u00a0500 ₽<br><br>'
    + '<b>Итого: 2 шт, 3\u00a0500 ₽</b><br>по расчёту конструктора, перед счётом проверить<br><br>'
    + '<b>Клиент</b><br>Тест Автотестов<br>+79001234567, autotest@example.com<br>Telegram: @pinhead_test, https://t.me/pinhead_test<br>Получение: самовывоз из студии');
});

test('заявка с несколькими изделиями, сохранённая на диске, после перезапуска уходит одной сделкой со всеми позициями', async () => {
  test.skip(!process.env.BITRIX_STUB_LOG, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  const item = (name: string, color: string, qty: number) => ({
    garment: { name }, method: 'dtf', qty, total: 1500 * qty, fullTotal: 1500 * qty, promo: false,
    lines: [{ color, sizes: [['M', qty]], qty, garment: 1000, garmentFull: 1000, sides: [{ side: 'front', price: 500 }], perItem: 1500, total: 1500 * qty }],
    prints: [{ side: 'front', method: 'dtf', format: 'A4', wCm: 21, hCm: 30 }],
  });
  const [first, second] = [item('Футболка REGULAR', 'черный', 2), item('Худи', 'белый', 1)];
  const text = await resendStored('ST-9994', {
    garment: first.garment, method: first.method, lines: first.lines, prints: first.prints, promo: false,
    items: [first, second], qty: 3, total: 4500, warnings: [], rejectedFiles: [],
    contacts: LEGACY_ORDER.contacts, utm: {}, clientId: '', source: '', page: '', roistat: '',
  });
  expect(text).toContain('<b>Изделие 1 из 2</b><br>Футболка REGULAR, черный — 1\u00a0000 ₽ за шт<br>Размеры: M — 2 шт<br>');
  expect(text).toContain('<b>Изделие 2 из 2</b><br>Худи, белый — 1\u00a0000 ₽ за шт<br>Размеры: M — 1 шт<br>');
  expect(text).toContain('Сумма: 1\u00a0500 ₽ × 2 шт = 3\u00a0000 ₽');
  expect(text).toContain('<b>Итого: 3 шт, 4\u00a0500 ₽</b>');
});

test('служебные строки оформления — в «Связанные заказы», слова клиента — отдельным блоком, «Проверить» они не включают', async () => {
  test.skip(!process.env.BITRIX_STUB_LOG, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  const text = await resendStored('ST-9995', {
    ...LEGACY_ORDER,
    contacts: {
      ...LEGACY_ORDER.contacts,
      comment: 'Отзыв о конструкторе: всё понятно, нужно к пятнице\nОформлено вместе с заказом каталога № 4815\nФайлы для печати от клиента — в заявке № ST-0001',
    },
  });
  expect(text).not.toContain('Проверить</b>');
  expect(text).toContain('<b>Клиент написал</b><br>Отзыв о конструкторе: всё понятно, нужно к пятнице<br><br><b>Позиция</b>');
  expect(text).toContain('<b>Связанные заказы</b><br>Оформлено вместе с заказом каталога № 4815<br>Файлы для печати от клиента — в заявке № ST-0001<br><br><b>Клиент</b>');
});

test('принт крупнее самого большого формата: в «Проверить» — подтвердить цену', async ({ page }) => {
  test.skip(!process.env.BITRIX_STUB_LOG, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(900, 900, [230, 20, 20]));
  // Зона переда REGULAR меньше A3+: размер принта из конструктора подменяем на 50 × 50 см. Сервер берёт больший
  // из заявленного и посчитанного по файлу печати — как при принте на всю спину OVERSIZE.
  await page.route('**/api/orders', async (route) => {
    const body = route.request().postDataBuffer()!.toString('latin1')
      .replace(/"printSizes":\[[^\]]*\]/, '"printSizes":[{"side":"front","wCm":50,"hCm":50}]');
    await route.continue({ postData: Buffer.from(body, 'latin1') });
  });
  const n = await orderAndSubmit(page, { M: 1 });
  await delivered(n);

  const calls = (await readFile(process.env.BITRIX_STUB_LOG!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const text = String(calls.find((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === n)!.body.fields.COMMENTS);
  expect(text).toMatch(/<b>⚠️ Проверить<\/b><br>Перед: принт крупнее формата A3\+ — цену подтвердить с клиентом<br><br><b>Позиция<\/b>/);
});

test('нечёткая картинка: в «Проверить» — разрешение стороны и выбор клиента с оформления', async ({ page }) => {
  test.skip(!process.env.BITRIX_STUB_LOG, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'small.png', solidPng(200, 200, [230, 20, 20]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page);
  await page.getByRole('group', { name: 'Как печатать нечёткую картинку' }).getByText(/^Студия поможет с\sфайлом$/).click();
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const n = await number();
  await delivered(n);

  const calls = (await readFile(process.env.BITRIX_STUB_LOG!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const text = String(calls.find((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === n)!.body.fields.COMMENTS);
  expect(text).toMatch(/<b>⚠️ Проверить<\/b><br>Перед: картинка \d+ dpi, принт выйдет нечётким<br>Клиент просит помочь с макетом — связаться до печати<br><br>/);
});

test('файлы заявки идут в сделку тремя комментариями: файлы клиента, одна картинка макетов, PDF печати; без JSON и PNG печати', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'red.png', solidPng(900, 900, [230, 20, 20]));
  await page.getByRole('button', { name: 'Рукав Л' }).click();
  await uploadImage(page, 'blue.png', solidPng(900, 450, [20, 20, 230]));
  const n = await orderAndSubmit(page, { M: 1 });
  await delivered(n);

  const calls = (await readFile(log!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const deal = calls.filter((c) => c.method === 'crm.deal.add').map((c) => c.body.fields).find((f) => f.UF_CRM_1700558521016 === n)!;
  expect(String(deal.COMMENTS)).toContain('<b>Клиент</b>');

  const comments = calls
    .filter((c) => c.method === 'crm.timeline.comment.add')
    .map((c) => ({ text: String(c.body.fields.COMMENT), files: (c.body.fields.FILES as string[][] | undefined) ?? [] }))
    .filter((c) => c.files.some(([name]) => name.startsWith(`${n}_`)));
  expect(comments.map((c) => c.text.split('\n')[0])).toEqual(['Файлы клиента', 'Макет на изделии', 'Файлы печати PDF в размер']);
  // Картинки из конструктора и файл, приложенный на оформлении (fillCheckout прикладывает maket.png).
  expect(comments[0].files.map(([name]) => name)).toEqual([`${n}_0_red.png`, `${n}_1_blue.png`, `${n}_file_0_maket.png`]);
  expect(comments[1].files.map(([name]) => name)).toEqual([`${n}_maket.jpg`]);
  expect(Buffer.from(comments[1].files[0][1], 'base64').subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  expect(comments[2].files.map(([name]) => name)).toEqual([
    `${n}_print_front.pdf`, `${n}_print_sleeve_left.pdf`, `${n}_order_${n}.pdf`,
  ]);
});

test('крупные файлы клиента уходят в сделку несколькими комментариями до 30 МБ, а не одним запросом', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page, undefined, false);
  const pdf = (mb: number) => Buffer.concat([Buffer.from('%PDF-1.6\n'), Buffer.alloc(mb * 1024 * 1024, 0x20)]);
  await page.locator('input[type=file][multiple]').setInputFiles([
    { name: 'a.pdf', mimeType: 'application/pdf', buffer: pdf(20) },
    { name: 'b.pdf', mimeType: 'application/pdf', buffer: pdf(20) },
  ]);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const n = await number();
  await delivered(n);

  const comments = (await readFile(log!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } })
    .filter((c) => c.method === 'crm.timeline.comment.add')
    .map((c) => ({ text: String(c.body.fields.COMMENT), files: ((c.body.fields.FILES as string[][] | undefined) ?? []).map(([name]) => name) }))
    .filter((c) => c.files.some((name) => name.startsWith(`${n}_`)) && c.text.startsWith('Файлы клиента'));
  expect(comments).toEqual([
    { text: 'Файлы клиента (1 из 2)', files: [`${n}_0_logo.png`, `${n}_file_0_a.pdf`] },
    { text: 'Файлы клиента (2 из 2)', files: [`${n}_file_1_b.pdf`] },
  ]);
});

test('файлы для печати, приложенные на оформлении, приходят в сделку; файл с чужим содержимым — нет', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page, undefined, false);
  const pdf = Buffer.from('%PDF-1.6\n% Adobe Illustrator\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  await page.locator('input[type=file][multiple]').setInputFiles([
    { name: 'Логотип.ai', mimeType: 'application/postscript', buffer: pdf },
    { name: 'макет.pdf', mimeType: 'application/pdf', buffer: pdf },
    { name: 'фото.psd', mimeType: '', buffer: Buffer.concat([Buffer.from('8BPS'), Buffer.alloc(40)]) },
    { name: 'вирус.ai', mimeType: '', buffer: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(40)]) },
  ]);
  await expect(page.getByRole('list', { name: 'Приложенные файлы' }).getByRole('listitem')).toHaveCount(4);
  // Формат, которого нет в списке, в форму не добавляется.
  await page.locator('input[type=file][multiple]').setInputFiles([{ name: 'setup.exe', mimeType: '', buffer: Buffer.from('MZ') }]);
  await expect(page.getByText('setup.exe: такой формат не принимаем')).toBeVisible();

  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const n = await number();
  await delivered(n);

  const calls = (await readFile(log!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const deal = calls.filter((c) => c.method === 'crm.deal.add').map((c) => c.body.fields).find((f) => f.UF_CRM_1700558521016 === n)!;
  // Непринятый файл — в блоке «Проверить» сразу под шапкой, до изделий.
  expect(String(deal.COMMENTS)).toMatch(/^🧩 Заявка № [^<]+ из конструктора<br><br><b>⚠️ Проверить<\/b><br>Не приняты файлы клиента \(формат не распознан\): вирус\.ai/);
  const clientFiles = calls
    .filter((c) => c.method === 'crm.timeline.comment.add' && c.body.fields.COMMENT === 'Файлы клиента')
    .flatMap((c) => (c.body.fields.FILES as string[][]).map(([name]) => name))
    .filter((name) => name.startsWith(`${n}_file_`));
  expect(clientFiles).toEqual([`${n}_file_0_Логотип.ai`, `${n}_file_1_макет.pdf`, `${n}_file_2_фото.psd`]);
});

test('DTF с надписью: в сделку приходит PDF файла печати, где текст — кривые, а не шрифт', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await page.getByRole('button', { name: 'Готово' }).click();
  await page.getByRole('button', { name: 'Добавить текст' }).click();
  await page.getByLabel('Текст', { exact: true }).fill('Пинхэд Studio');
  const n = await orderAndSubmit(page, { L: 1 });
  await delivered(n);

  const calls = (await readFile(log!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const printComment = calls.find((c) => c.method === 'crm.timeline.comment.add'
    && (c.body.fields.FILES as string[][] | undefined)?.some(([name]) => name === `${n}_print_front_vector.pdf`));
  expect(String(printComment!.body.fields.COMMENT)).toBe(`Файлы печати PDF в размер\n${n}_print_front_vector.pdf — DTF, текст в кривых`);
  const vector = (printComment!.body.fields.FILES as string[][]).find(([name]) => name === `${n}_print_front_vector.pdf`)!;
  const pdf = Buffer.from(vector[1], 'base64');
  await writeFile('data/e2e-vector.pdf', pdf);
  const raw = pdf.toString('latin1');
  expect(raw.startsWith('%PDF-')).toBe(true);
  // Шрифт в файл не встроен: буквы нарисованы контурами. Картинка клиента — растром под ними.
  expect(raw).not.toContain('/Font');
  expect(raw).toContain('/Subtype /Image');
});

test('файл, который Битрикс не принял, остаётся на сервере; принятые удаляются', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page, undefined, false);
  const pdf = Buffer.from('%PDF-1.6\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  await page.locator('input[type=file][multiple]').setInputFiles([
    { name: 'слишком-большой.pdf', mimeType: 'application/pdf', buffer: pdf },
    { name: 'обычный.pdf', mimeType: 'application/pdf', buffer: pdf },
  ]);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const n = await number();

  const dir = `data/e2e-orders-bitrix/${n}`;
  await expect.poll(async () => (JSON.parse(await readFile(`${dir}/meta.json`, 'utf8')) as { status: string }).status).toBe('delivered');
  expect(await readdir(`${dir}/files`)).toEqual([`${n}_file_0_слишком-большой.pdf`]);
});

test('медленный Битрикс: клиент сразу получает номер, а заявка уходит в Битрикс один раз', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page, undefined, false);
  const pdf = Buffer.from('%PDF-1.6\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  await page.locator('input[type=file][multiple]').setInputFiles([{ name: 'медленный.pdf', mimeType: 'application/pdf', buffer: pdf }]);
  const number = await acceptedNumber(page);
  const accepted = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/orders' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const sentAt = Date.now();
  await accepted;
  // Заглушка держит файл 15 с; ответ клиенту не ждёт Битрикс.
  expect(Date.now() - sentAt).toBeLessThan(10_000);
  const n = await number();

  const dir = `data/e2e-orders-bitrix/${n}`;
  await expect.poll(async () => (JSON.parse(await readFile(`${dir}/meta.json`, 'utf8')) as { status: string }).status, { timeout: 60_000 })
    .toBe('delivered');
  // Ещё два тика повторной отправки: заявка, которая уже отправлялась, второй раз не уходит.
  await page.waitForTimeout(7000);
  const deals = (await readFile(log!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } })
    .filter((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === n);
  expect(deals).toHaveLength(1);
});

test('заявка, у которой сделка уже создана, после перезапуска догружается в ту же сделку, а не создаёт вторую', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page, undefined, false);
  const pdf = Buffer.from('%PDF-1.6\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  // Медленный файл держит заявку недоставленной: пока она лежит на диске с файлами, снимаем копию.
  await page.locator('input[type=file][multiple]').setInputFiles([{ name: 'медленный.pdf', mimeType: 'application/pdf', buffer: pdf }]);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const n = await number();

  // Копия — заявка прошлого процесса: сделка 4242 создана, файлы клиента уже ушли, сервер перезапустился.
  const copy = 'ST-9997';
  const dir = `data/e2e-orders-bitrix/${copy}`;
  await cp(`data/e2e-orders-bitrix/${n}`, dir, { recursive: true });
  const meta = JSON.parse(await readFile(`${dir}/meta.json`, 'utf8')) as { order: Record<string, unknown> } & Record<string, unknown>;
  await writeFile(`${dir}/meta.json`, JSON.stringify({
    ...meta, number: copy, fingerprint: 'copy', order: { ...meta.order, number: copy },
    bitrix: { dealId: 4242, comments: ['Файлы клиента'], failed: [] },
  }));
  try {
    await expect.poll(async () => (JSON.parse(await readFile(`${dir}/meta.json`, 'utf8')) as { status: string }).status, { timeout: 60_000 })
      .toBe('delivered');
    const calls = (await readFile(log!, 'utf8')).trim().split('\n')
      .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
    expect(calls.filter((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === copy)).toHaveLength(0);
    const comments = calls.filter((c) => c.method === 'crm.timeline.comment.add' && c.body.fields.ENTITY_ID === 4242)
      .map((c) => String(c.body.fields.COMMENT).split('\n')[0]);
    expect(comments).toEqual(['Макет на изделии', 'Файлы печати PDF в размер']);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  await delivered(n);
});

test('вторая заявка того же клиента берёт его контакт из Битрикса по телефону, а не создаёт новый', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');

  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  const order = async (nick: string) => {
    await openConstructor(page);
    await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
    await addToCart(page, { M: 1 });
    await fillCheckout(page);
    await page.getByLabel('Телефон').fill('9005550101');
    // Своя почта и ники: по общим с другими тестами сайт привязал бы заявку к их контакту.
    await page.getByLabel('Почта').fill('same-client@example.com');
    await page.getByLabel('Ник в Telegram').fill(nick);
    const number = await acceptedNumber(page);
    await page.getByRole('button', { name: 'Оформить заказ' }).click();
    const n = await number();
    await delivered(n);
    return n;
  };
  const first = await order('@same_client');
  const second = await order('@second_nick');

  const calls = (await readFile(log!, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { fields: Record<string, unknown> } });
  const created = calls.filter((c) => c.method === 'crm.contact.add'
    && (c.body.fields.PHONE as { VALUE: string }[])[0].VALUE === '+79005550101');
  expect(created).toHaveLength(1);
  const contactOf = (n: string) => calls.find((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === n)!.body.fields.CONTACT_ID;
  expect(contactOf(second)).toBe(contactOf(first));
  // В сделке сказано, на чём основан выбор контакта: менеджер сразу видит спорные случаи.
  const secondDeal = calls.find((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === second)!.body.fields;
  expect(String(secondDeal.COMMENTS)).toContain('Привязан существующий контакт. Совпали: телефон, почта, имя. Не совпали: Telegram');

  // Ник из новой заявки дописывается найденному контакту: по нему менеджер открывает чат, а ChatApp связывает переписку.
  // Почта и то, что в контакте уже есть, второй раз не добавляются.
  const updates = calls.filter((c) => c.method === 'crm.contact.update').map((c) => c.body as unknown as { id: number; fields: unknown });
  expect(updates).toEqual([{
    id: contactOf(first),
    fields: {
      EMAIL: [{ VALUE: 'second_nick@telegram.chatapp.online', VALUE_TYPE: 'OTHER' }],
      IM: [{ VALUE: 'second_nick', VALUE_TYPE: 'TELEGRAM' }],
    },
  }]);
});

/** Контакт, который в Битриксе уже есть: заводим его прямо в заглушке. @returns id контакта */
const seedContact = async (fields: Record<string, unknown>) => {
  const res = await fetch('http://localhost:3115/rest/1/test/crm.contact.add.json', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fields }),
  });
  return ((await res.json()) as { result: number }).result;
};

/** Одна заявка с изделием из конструктора; телефон, почта и ник — из аргументов. @returns поля созданной сделки и все вызовы */
const orderWith = async (page: Page, log: string, phone: string, email: string, nick: string) => {
  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(800, 800, [0, 120, 255]));
  await addToCart(page, { M: 1 });
  await fillCheckout(page);
  await page.getByLabel('Телефон').fill(phone);
  await page.getByLabel('Почта').fill(email);
  await page.getByLabel('Ник в Telegram').fill(nick);
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  const n = await number();
  await delivered(n);
  const calls = (await readFile(log, 'utf8')).trim().split('\n')
    .map((l) => JSON.parse(l) as { method: string; body: { id?: number; fields: Record<string, unknown> } });
  return { calls, deal: calls.find((c) => c.method === 'crm.deal.add' && c.body.fields.UF_CRM_1700558521016 === n)!.body.fields };
};

test('общий телефон: совпал только номер, имя и почта другие — создаётся новый контакт, в сделке пометка', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');
  const office = await seedContact({
    NAME: 'Пётр', LAST_NAME: 'Офисный', PHONE: [{ VALUE: '+79005550202', VALUE_TYPE: 'WORK' }], EMAIL: [{ VALUE: 'petr@office.example', VALUE_TYPE: 'WORK' }],
  });

  const { deal } = await orderWith(page, log!, '9005550202', 'shared-phone@example.com', '@shared_phone');

  expect(deal.CONTACT_ID).not.toBe(office);
  expect(deal.CONTACT_ID).toBeGreaterThan(office);
  expect(String(deal.COMMENTS)).toContain(
    `Создан новый контакт. Телефон совпал с контактом «Пётр Офисный» (ID ${office}), но имя, почта и Telegram другие — возможно, общий номер`,
  );
});

test('клиент сменил номер: совпала почта — сделка привязана к его контакту, новый телефон дописан', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');
  const known = await seedContact({
    NAME: 'Автотестов Тест', PHONE: [{ VALUE: '+79005550303', VALUE_TYPE: 'WORK' }], EMAIL: [{ VALUE: 'New-Phone@example.com', VALUE_TYPE: 'WORK' }],
  });

  const { deal, calls } = await orderWith(page, log!, '9005550404', 'new-phone@example.com', '@new_phone');

  expect(deal.CONTACT_ID).toBe(known);
  expect(String(deal.COMMENTS)).toContain('Привязан существующий контакт. Совпали: почта, имя. Не совпали: телефон, Telegram');
  const update = calls.find((c) => c.method === 'crm.contact.update' && c.body.id === known)!.body.fields;
  expect(update.PHONE).toEqual([{ VALUE: '+79005550404', VALUE_TYPE: 'WORK' }]);
});

test('совпала только почта, имя и телефон другие: сделка привязана, но чужие телефон и ник в контакт не дописаны', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');
  const known = await seedContact({
    NAME: 'Другой', LAST_NAME: 'Человек', PHONE: [{ VALUE: '+79005550505', VALUE_TYPE: 'WORK' }], EMAIL: [{ VALUE: 'one-sign@example.com', VALUE_TYPE: 'WORK' }],
  });

  const { deal, calls } = await orderWith(page, log!, '9005550606', 'one-sign@example.com', '@one_sign');

  expect(deal.CONTACT_ID).toBe(known);
  expect(String(deal.COMMENTS)).toContain(
    'Привязан существующий контакт. Совпали: почта. Не совпали: телефон, Telegram, имя (в контакте — «Другой Человек»). Данные контакта не менялись: совпал один признак',
  );
  expect(calls.filter((c) => c.method === 'crm.contact.update' && c.body.id === known)).toHaveLength(0);
});

test('карточку одного из найденных контактов Битрикс не отдал: сверка идёт по остальным', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');
  const phone = [{ VALUE: '+79005550707', VALUE_TYPE: 'WORK' }];
  await seedContact({ NAME: 'Недоступный', PHONE: phone });
  const known = await seedContact({ NAME: 'Тест', LAST_NAME: 'Автотестов', PHONE: phone });

  const { deal } = await orderWith(page, log!, '9005550707', 'card-denied@example.com', '@card_denied');

  expect(deal.CONTACT_ID).toBe(known);
});

test('имя из одного слова не считается совпадением с полным именем: при общем телефоне создаётся новый контакт', async ({ page }) => {
  const log = process.env.BITRIX_STUB_LOG;
  test.skip(!log, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');
  // В заявке «Тест Автотестов», в контакте — только «Тест».
  const namesake = await seedContact({ NAME: 'Тест', PHONE: [{ VALUE: '+79005550808', VALUE_TYPE: 'WORK' }] });

  const { deal } = await orderWith(page, log!, '9005550808', 'one-word@example.com', '@one_word');

  expect(deal.CONTACT_ID).toBeGreaterThan(namesake);
  expect(String(deal.COMMENTS)).toContain(`Создан новый контакт. Телефон совпал с контактом «Тест» (ID ${namesake})`);
});

test('проверка связи с Битриксом закрыта паролем журнала и показывает, дошёл ли вызов, без ключа вебхука', async ({ request }) => {
  test.skip(!process.env.BITRIX_STUB_LOG, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');
  const auth = (p: string) => ({ authorization: `Basic ${Buffer.from(`report:${p}`).toString('base64')}` });

  expect((await request.get('/api/orders/ledger/bitrix')).status()).toBe(401);
  const res = await request.get('/api/orders/ledger/bitrix', { headers: auth('e2e-bitrix-ledger') });
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { webhook: { host: string; user: string; clean: boolean }; bitrix: { ok: boolean } };
  expect(body.webhook).toEqual({ host: 'localhost:3115', user: '1', clean: true });
  expect(body.bitrix.ok).toBe(true);
  expect(JSON.stringify(body)).not.toContain('/rest/1/test');
});

/** Тестовое хранилище без записей о непринятых файлах: их оставляют другие тесты, а это — предупреждение здоровья. */
const clearKeptFiles = async () => {
  const root = 'data/e2e-orders-bitrix';
  for (const name of await readdir(root).catch(() => [] as string[])) {
    const meta = await readFile(`${root}/${name}/meta.json`, 'utf8').catch(() => '');
    if (meta.includes('"filesKept"')) await rm(`${root}/${name}`, { recursive: true, force: true });
  }
};

test('страница здоровья: 200, пока всё работает; 503, если заявка застряла; без ключей и данных клиентов', async ({ request }) => {
  test.skip(!process.env.BITRIX_STUB_LOG, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');
  await clearKeptFiles();
  const healthy = await request.get('/api/health');
  expect(healthy.status()).toBe(200);
  const healthyBody = await healthy.json();
  expect(healthyBody).toEqual({
    ok: true, version: 'dev',
    checks: { bitrix: 'ok', orders: 'ok', disk: 'ok', space: 'ok', backend: 'ok', retry: 'ok', pages: 'ok' },
  });
  // Слово warning в ответе — сигнал для проверки по ключевому слову: без предупреждений его нет.
  expect(JSON.stringify(healthyBody)).not.toContain('warning');

  // Заявка, которую сервер больше не пытается отправить (60 попыток) и которая лежит дольше 15 минут.
  const dir = 'data/e2e-orders-bitrix/ST-9999';
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/meta.json`, JSON.stringify({
    number: 'ST-9999', fingerprint: 'x', status: 'pending', receivedAt: new Date(Date.now() - 3600_000).toISOString(),
    attempts: 60, lastAttemptAt: new Date().toISOString(), total: 1000,
    order: { contacts: { name: 'Клиент Скрытый', phone: '+79990000000' } },
  }));
  try {
    const stuck = await request.get('/api/health');
    expect(stuck.status()).toBe(503);
    const body = await stuck.json();
    expect(body).toMatchObject({ ok: false, checks: { orders: '1 stuck' } });
    expect(JSON.stringify(body)).not.toContain('Скрытый');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  expect((await request.get('/api/health')).status()).toBe(200);
});

test('страница здоровья: файл, который Битрикс не принял за последние сутки, — предупреждение без аварии', async ({ request }) => {
  test.skip(!process.env.BITRIX_STUB_LOG, 'нужна заглушка Битрикса: npx playwright test -c playwright.bitrix.config.ts');
  await clearKeptFiles();
  const dir = 'data/e2e-orders-bitrix/ST-9998';
  await mkdir(dir, { recursive: true });
  await writeFile(`${dir}/meta.json`, JSON.stringify({
    number: 'ST-9998', fingerprint: 'x', status: 'delivered', receivedAt: new Date().toISOString(), attempts: 1,
    deliveredAt: new Date().toISOString(), channel: 'bitrix', total: 1000, filesKept: ['ST-9998_file_0_maket.pdf'],
  }));
  try {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, warnings: ['files_not_delivered: 1'] });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
