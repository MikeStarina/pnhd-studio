import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

/**
 * Уход с оформления после принятого заказа: пока грузится «Спасибо», покупатель не видит пустую корзину,
 * а оформленная корзина не возвращается на странице, которую браузер достал из своей памяти.
 * Заказ на api.pnhd.ru не уходит: запрос `/api/orders` перехватывается. Переход на «Спасибо» придерживается на 2 с.
 * Пока переход не завершён, Playwright страницу не опрашивает — она сама записывает, что видела.
 */
const PRODUCT = '/shop/futbolka-regular-chernaya';

/**
 * Наблюдатель на /checkout: ловит момент, когда сохранённая корзина стёрта, и после него следит за «пусто».
 * Записи — в sessionStorage: они переживают переход, а сообщения консоли на переходе теряются.
 */
const watchLeave = (fakeRestore: boolean) => {
  if (location.pathname !== '/checkout') return;
  const log = (line: string) =>
    sessionStorage.setItem('leave-log', JSON.stringify([...JSON.parse(sessionStorage.getItem('leave-log') ?? '[]'), line]));
  const emptyShown = () => (document.body?.textContent ?? '').includes('корзине пока пусто');
  let cleared = false;
  const removeItem = Storage.prototype.removeItem;
  Storage.prototype.removeItem = function (key: string) {
    removeItem.call(this, key);
    if (cleared || this !== localStorage || key !== 'order' || !sessionStorage.getItem('leave-armed')) return;
    cleared = true;
    log('cleared');
    if (fakeRestore) {
      // Так браузер сообщает странице, что достал её из своей памяти по кнопке «Назад».
      setTimeout(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })), 0);
      setTimeout(() => log(`restored-empty ${emptyShown()}`), 500);
      return;
    }
    new MutationObserver((_, observer) => {
      if (!emptyShown()) return;
      log('empty-shown');
      observer.disconnect();
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  };
};

/** Оформляет заказ готовой футболки; возвращает записи наблюдателя, когда «Спасибо» открылось. */
const order = async (page: Page, fakeRestore: boolean): Promise<string[]> => {
  await page.addInitScript(watchLeave, fakeRestore);
  await page.route('**/api/orders', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"test","paymentUrl":""}' }));
  await page.route(/\/thanks\?from=checkout$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.continue();
  });

  await page.goto(PRODUCT);
  await page.getByRole('button', { name: 'Добавить M' }).click();
  await page.getByRole('button', { name: 'В корзину' }).click();
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 1' })).toBeVisible();
  await page.goto('/checkout');
  await page.getByLabel('Имя', { exact: true }).fill('Тест');
  await page.getByLabel('Фамилия').fill('Тестов');
  await page.getByLabel('Телефон').fill('9991234567');
  await page.getByLabel('Почта').fill('autotest@example.com');
  await page.getByLabel('Ник в Telegram').fill('@pinhead_test');
  await page.getByLabel(/согласие\sна\sобработку/).check();
  await page.evaluate(() => sessionStorage.setItem('leave-armed', '1'));
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'Спасибо за заказ' })).toBeVisible();
  return page.evaluate(() => JSON.parse(sessionStorage.getItem('leave-log') ?? '[]') as string[]);
};

test('пока грузится «Спасибо», оформление не показывает пустую корзину', async ({ page }) => {
  const seen = await order(page, false);

  expect(seen).toEqual(['cleared']);
  await expect(page.getByRole('link', { name: 'Корзина, товаров: 0' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('order'))).toBeNull();
});

test('страница, которую браузер вернул из памяти после заказа, показывает пустую корзину', async ({ page }) => {
  const seen = await order(page, true);

  expect(seen).toEqual(['cleared', 'restored-empty true']);
  expect(await page.evaluate(() => localStorage.getItem('order'))).toBeNull();
});
