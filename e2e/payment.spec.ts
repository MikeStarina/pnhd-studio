import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { acceptedNumber, addToCart, fillCheckout, isSite, openConstructor, solidPng, uploadImage } from './helpers';

/**
 * Онлайн-оплата (СБП, Т-Банк): бэкенд и страница банка — заглушки. Бэкенд каталога — это всё, что не наш сервер
 * (isSite), поэтому перехватываем по пути, а не по хосту.
 */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.route(/mc\.yandex\.ru/, (r) => r.abort());
  // Страница банка: настоящую не открываем.
  await page.route('https://bank.test/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Банк</title><h1>Страница банка</h1>' }));
});

type PaymentsReply = { status?: number; body: unknown };

/** Конфиг оплаты и очередь ответов `POST /api/payments`; возвращает то, что получил «бэкенд». */
async function mockPayments(page: Page, { enabled, replies = [], delayMs = 0 }: { enabled: boolean; replies?: PaymentsReply[]; delayMs?: number }) {
  const posts: Array<{ orders: string[] }> = [];
  const queue = [...replies];
  await page.route((url) => url.pathname === '/api/payments/config' && !isSite(url), (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ enabled }) }));
  await page.route((url) => url.pathname === '/api/payments' && !isSite(url), async (route) => {
    posts.push(route.request().postDataJSON());
    const reply = queue.length > 1 ? queue.shift()! : queue[0];
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill({ status: reply.status ?? 200, contentType: 'application/json', body: JSON.stringify(reply.body) });
  });
  return posts;
}

/** Заказ каталога перехватываем, номер заказа выдаём свой: в настоящий бэкенд тестовые заказы не уходят. */
async function catalogOrderWithNumber(page: Page) {
  await page.route((url) => url.pathname === '/api/orders' && !isSite(url), (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"cat-900","paymentUrl":""}' }));
  await page.route((url) => url.pathname === '/api/orders/number' && isSite(url), (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"number":"ST-7001"}' }));
}

async function checkoutWithCatalogItem(page: Page) {
  await catalogOrderWithNumber(page);
  await page.goto('/shop/futbolka-regular-chernaya');
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await expect(page.getByRole('link', { name: /Корзина,\sтоваров:\s[1-9]/ })).toBeVisible();
  await fillCheckout(page, undefined, false);
}

const awaiting = { body: { status: 'awaiting', id: 'pay-1', key: 'key-1', paymentUrl: 'https://bank.test/pay/abc', amount: 3500 } };

test.describe('оформление', () => {
  test('оплата выключена: «Спасибо», запроса оплаты нет, кнопка прежняя', async ({ page }) => {
    const posts = await mockPayments(page, { enabled: false, replies: [awaiting] });
    await checkoutWithCatalogItem(page);
    await expect(page.getByRole('button', { name: 'Оформить заказ' })).toBeVisible();
    await expect(page.getByText('откроется оплата через СБП')).toHaveCount(0);
    await page.getByRole('button', { name: 'Оформить заказ' }).click();
    await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
    expect(posts).toHaveLength(0);
  });

  test('оплата включена: кнопка и подпись говорят про СБП, после заказа — запрос оплаты и переход в банк', async ({ page }) => {
    const posts = await mockPayments(page, { enabled: true, replies: [awaiting] });
    await checkoutWithCatalogItem(page);
    await expect(page.getByText('После оформления откроется оплата через СБП')).toBeVisible();
    await page.getByRole('button', { name: 'Оформить и оплатить' }).click();
    await expect(page).toHaveURL('https://bank.test/pay/abc', { timeout: 60_000 });
    expect(posts).toEqual([{ orders: ['ST-7001'] }]);
    // Корзина очищена, как после обычного оформления.
    await page.goto('/cart');
    await expect(page.getByRole('link', { name: /Корзина,\sтоваров:\s[1-9]/ })).toHaveCount(0);
  });

  test('кнопка во время подготовки оплаты занята, второго запроса нет', async ({ page }) => {
    const posts = await mockPayments(page, { enabled: true, replies: [awaiting], delayMs: 2000 });
    await checkoutWithCatalogItem(page);
    const submit = page.getByRole('button', { name: 'Оформить и оплатить' });
    await submit.dblclick();
    await expect(page.getByRole('button', { name: 'Готовим оплату…' })).toBeDisabled();
    await expect(page).toHaveURL('https://bank.test/pay/abc', { timeout: 60_000 });
    expect(posts).toHaveLength(1);
  });

  test('копия заявки не дошла (409 not_ready) дважды: повторы, потом переход в банк', async ({ page }) => {
    const notReady = { status: 409, body: { reason: 'not_ready' } };
    const posts = await mockPayments(page, { enabled: true, replies: [notReady, notReady, awaiting] });
    await checkoutWithCatalogItem(page);
    await page.getByRole('button', { name: 'Оформить и оплатить' }).click();
    await expect(page).toHaveURL('https://bank.test/pay/abc', { timeout: 60_000 });
    expect(posts).toHaveLength(3);
  });

  test('409 not_ready без конца: после четырёх повторов — «Спасибо»', async ({ page }) => {
    const posts = await mockPayments(page, { enabled: true, replies: [{ status: 409, body: { reason: 'not_ready' } }] });
    await checkoutWithCatalogItem(page);
    await page.getByRole('button', { name: 'Оформить и оплатить' }).click();
    await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
    expect(posts).toHaveLength(5);
  });

  test('оплаты не будет (unavailable): «Спасибо», менеджер выставит счёт', async ({ page }) => {
    const posts = await mockPayments(page, { enabled: true, replies: [{ body: { status: 'unavailable', reason: 'unpriced' } }] });
    await checkoutWithCatalogItem(page);
    await page.getByRole('button', { name: 'Оформить и оплатить' }).click();
    await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
    expect(posts).toHaveLength(1);
  });

  test('бэкенд оплаты упал: заказ принят, покупатель на «Спасибо»', async ({ page }) => {
    await mockPayments(page, { enabled: true, replies: [{ status: 500, body: { error: 'boom' } }] });
    await checkoutWithCatalogItem(page);
    await page.getByRole('button', { name: 'Оформить и оплатить' }).click();
    await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  });

  test('уже оплачено (paid): страница оплаты заказа', async ({ page }) => {
    await mockPayments(page, { enabled: true, replies: [{ body: { status: 'paid', id: 'pay-1', key: 'key-1' } }] });
    await page.route((url) => url.pathname === '/api/payments/pay-1' && !isSite(url), (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'paid', amount: 3500, numbers: ['ST-7001'] }) }));
    await checkoutWithCatalogItem(page);
    await page.getByRole('button', { name: 'Оформить и оплатить' }).click();
    await expect(page).toHaveURL(/\/pay\/pay-1\?k=key-1$/, { timeout: 60_000 });
    await expect(page.getByRole('heading', { name: 'Заказ оплачен' })).toBeVisible();
  });

  test('заказ каталога и изделие с принтом: в оплату уходят оба номера', async ({ page }) => {
    const posts = await mockPayments(page, { enabled: true, replies: [awaiting] });
    await page.route((url) => url.pathname === '/api/orders' && !isSite(url), (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"cat-900","paymentUrl":""}' }));
    await page.goto('/shop/futbolka-regular-chernaya');
    await page.getByRole('button', { name: 'Добавить M' }).click();
    await page.getByRole('button', { name: 'В корзину' }).click();
    await expect(page.getByRole('link', { name: /Корзина,\sтоваров:\s[1-9]/ })).toBeVisible();
    // Каталог конструктора боевой API отдаёт только с разрешённых адресов (localhost:3200): на порту теста разрешаем сами.
    await page.route((url) => ['/api/products', '/api/categories'].includes(url.pathname) && !isSite(url), async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } });
    });
    await openConstructor(page);
    await uploadImage(page, 'logo.png', solidPng(800, 800, [255, 0, 170]));
    await addToCart(page, { M: 1 });
    await fillCheckout(page);
    const number = await acceptedNumber(page);
    await page.getByRole('button', { name: 'Оформить и оплатить' }).click();
    await expect(page).toHaveURL('https://bank.test/pay/abc', { timeout: 90_000 });
    const designNumber = await number();
    expect(posts).toHaveLength(1);
    expect(posts[0].orders).toHaveLength(2);
    expect(posts[0].orders).toContain(designNumber);
  });
});

const info = (status: string, extra: Record<string, unknown> = {}) =>
  ({ status, amount: 3500, numbers: ['ST-7001', 'ST-7002'], ...extra });

/**
 * Ответ `GET /api/payments/pay-1` задаёт тест и может поменять по ходу. Счёт запросов не по очереди ответов:
 * dev-режим React запускает эффект дважды, и первый запрос уходит «впустую».
 */
async function mockPayment(page: Page, first: PaymentsReply | 'abort') {
  const state = { reply: first, calls: 0 };
  await page.route((url) => /^\/api\/payments\/pay-1$/.test(url.pathname) && !isSite(url), (route) => {
    state.calls += 1;
    if (state.reply === 'abort') return route.abort();
    return route.fulfill({ status: state.reply.status ?? 200, contentType: 'application/json', body: JSON.stringify(state.reply.body) });
  });
  return state;
}

test.describe('страница оплаты', () => {
  test('ждём оплату: «Проверяем оплату…», потом по опросу «Заказ оплачен» с суммой и номерами', async ({ page }) => {
    const payment = await mockPayment(page, { body: info('awaiting') });
    await page.goto('/pay/pay-1?k=key-1');
    await expect(page.getByRole('heading', { name: 'Проверяем оплату…' })).toBeVisible();
    payment.reply = { body: info('paid') };
    await expect(page.getByRole('heading', { name: 'Заказ оплачен' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Мы получили 3 500 ₽. Менеджер свяжется с тобой, чек придёт на почту.')).toBeVisible();
    await expect(page.getByText('ST-7001, ST-7002')).toBeVisible();
    await expect(page.getByRole('link', { name: 'На главную', exact: true })).toBeVisible();
  });

  test('оплата не приходит минуту: «Оплата ещё не пришла», можно перейти к оплате и проверить ещё раз', async ({ page }) => {
    await page.clock.install();
    const payment = await mockPayment(page, { body: info('awaiting', { paymentUrl: 'https://bank.test/pay/abc' }) });
    await page.goto('/pay/pay-1?k=key-1');
    await expect(page.getByRole('heading', { name: 'Проверяем оплату…' })).toBeVisible();
    // Часы идут быстрее настоящих: каждый опрос ждёт настоящий ответ, поэтому прокручиваем по шагам.
    const wait = async () => {
      for (let i = 0; i < 25; i += 1) {
        await page.clock.runFor(3100);
        await page.waitForTimeout(40);
      }
    };
    await wait();
    await expect(page.getByRole('heading', { name: 'Оплата ещё не пришла' })).toBeVisible();
    const before = payment.calls;
    await page.getByRole('button', { name: 'Проверить ещё раз' }).click();
    await expect(page.getByRole('heading', { name: 'Проверяем оплату…' })).toBeVisible();
    expect(payment.calls).toBeGreaterThan(before);
    await wait();
    await page.getByRole('button', { name: 'Перейти к оплате' }).click();
    await expect(page).toHaveURL('https://bank.test/pay/abc');
  });

  test('оплата не прошла: «Оплатить снова» шлёт один повтор даже при двойном нажатии и ведёт в банк', async ({ page }) => {
    await mockPayment(page, { body: info('failed') });
    let retries = 0;
    await page.route((url) => url.pathname === '/api/payments/pay-1/retry' && !isSite(url), async (route) => {
      retries += 1;
      expect(new URL(route.request().url()).searchParams.get('k')).toBe('key-1');
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"awaiting","paymentUrl":"https://bank.test/pay/new"}' });
    });
    await page.goto('/pay/pay-1?k=key-1');
    await expect(page.getByRole('heading', { name: 'Оплата не прошла' })).toBeVisible();
    await expect(page.getByText('Деньги не списаны. Попробуй ещё раз или выбери другой банк.')).toBeVisible();
    await page.getByRole('button', { name: 'Оплатить снова' }).dblclick();
    await expect(page).toHaveURL('https://bank.test/pay/new');
    expect(retries).toBe(1);
  });

  test('повтор не удался: текст ошибки и можно нажать ещё раз', async ({ page }) => {
    await mockPayment(page, { body: info('expired') });
    let retries = 0;
    await page.route((url) => url.pathname === '/api/payments/pay-1/retry' && !isSite(url), (route) => {
      retries += 1;
      return retries === 1
        ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' })
        : route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"awaiting","paymentUrl":"https://bank.test/pay/new"}' });
    });
    await page.goto('/pay/pay-1?k=key-1');
    await expect(page.getByRole('heading', { name: 'Ссылка на оплату истекла' })).toBeVisible();
    await expect(page.getByText('Заказ сохранён. Нажми «Оплатить снова», и мы создадим новую ссылку.')).toBeVisible();
    await page.getByRole('button', { name: 'Оплатить снова' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Не удалось создать новую ссылку' })).toBeVisible();
    await page.getByRole('button', { name: 'Оплатить снова' }).click();
    await expect(page).toHaveURL('https://bank.test/pay/new');
    expect(retries).toBe(2);
  });

  test('отменённый платёж: повторить нельзя, написать нам', async ({ page }) => {
    await mockPayment(page, { body: info('canceled') });
    await page.goto('/pay/pay-1?k=key-1');
    await expect(page.getByRole('heading', { name: 'Оплата отменена' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Оплатить снова' })).toHaveCount(0);
  });

  for (const status of ['refunded', 'partially_refunded']) {
    test(`возврат (${status}): «Деньги возвращены»`, async ({ page }) => {
      await mockPayment(page, { body: info(status) });
      await page.goto('/pay/pay-1?k=key-1');
      await expect(page.getByRole('heading', { name: 'Деньги возвращены' })).toBeVisible();
    });
  }

  test('неверная ссылка (404): «Ссылка на оплату не найдена» и контакты', async ({ page }) => {
    await mockPayment(page, { status: 404, body: { error: 'not_found' } });
    await page.goto('/pay/pay-1?k=wrong');
    await expect(page.getByRole('heading', { name: 'Ссылка на оплату не найдена' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Контакты' })).toBeVisible();
  });

  test('без ключа в ссылке: «не найдена», запросов нет', async ({ page }) => {
    const payment = await mockPayment(page, { body: info('paid') });
    await page.goto('/pay/pay-1');
    await expect(page.getByRole('heading', { name: 'Ссылка на оплату не найдена' })).toBeVisible();
    expect(payment.calls).toBe(0);
  });

  test('сеть оборвалась: «Не удалось проверить оплату», «Повторить» перепроверяет', async ({ page }) => {
    const payment = await mockPayment(page, 'abort');
    await page.goto('/pay/pay-1?k=key-1');
    await expect(page.getByRole('heading', { name: 'Не удалось проверить оплату' })).toBeVisible();
    payment.reply = { body: info('paid') };
    await page.getByRole('button', { name: 'Повторить' }).click();
    await expect(page.getByRole('heading', { name: 'Заказ оплачен' })).toBeVisible();
  });

  test('страница оплаты закрыта от индексации', async ({ page }) => {
    await mockPayment(page, { body: info('paid') });
    await page.goto('/pay/pay-1?k=key-1');
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  });
});
