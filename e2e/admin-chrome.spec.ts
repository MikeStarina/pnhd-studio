import { expect, test, type Page } from '@playwright/test';

/**
 * Обвязка админки и аналитика в кабинете.
 * Запуск: E2E_PORT=3113 npx playwright test e2e/admin-chrome.spec.ts --project=desktop-1440 (поднимает свой сервер).
 * Входа нет: ответ «кто вошёл» подставной, остальные запросы админки к API каталога отклоняются.
 */
const ANALYTICS_HOSTS = /(^|\.)(yandex\.ru|yandex\.net|roistat\.com|uiscom\.ru)$/;
const SITE_HEADER = 'header[data-source="header"]';
const COOKIE_NOTICE = 'section[aria-label="Уведомление о cookie"]';
const COUNTER_OFF_FLAG = 'disableYaCounter86217584';

/** Запросы аналитики не уходят наружу, но записываются по имени хоста. */
const watchAnalytics = async (page: Page) => {
  const hosts = new Set<string>();
  await page.route(
    (url) => ANALYTICS_HOSTS.test(url.hostname),
    (route) => {
      hosts.add(new URL(route.request().url()).hostname);
      return route.abort();
    },
  );
  return hosts;
};

const signInAs = async (page: Page, origin: string, role: 'admin' | 'user', delayMs = 0) => {
  await page.route('**/api/auth/me', async (route) => {
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' },
      body: JSON.stringify({ user: { _id: 'e2e', email: 'e2e@example.com', name: 'E2E', role } }),
    });
  });
};

const counterOff = (page: Page) =>
  page.evaluate((flag) => (window as unknown as Record<string, unknown>)[flag], COUNTER_OFF_FLAG);

test('админка: нет шапки сайта, уведомления о cookie и аналитики; после выхода на сайт аналитика догружается', async ({ page, baseURL }) => {
  const hosts = await watchAnalytics(page);
  await signInAs(page, baseURL!, 'admin');

  await page.goto('/profile/products');
  await expect(page.getByRole('link', { name: 'На сайт' })).toBeVisible();
  await expect(page.locator(SITE_HEADER)).toHaveCount(0);
  await expect(page.locator('footer[data-source="footer"]')).toHaveCount(0);
  await page.waitForTimeout(4000); // отложенные загрузчики (lazyOnload) успели бы сработать
  await expect(page.locator(COOKIE_NOTICE)).toHaveCount(0);
  expect([...hosts]).toEqual([]);
  expect(await counterOff(page)).toBe(true);

  // Выход на сайт без перезагрузки: счётчик включён, загрузчики срабатывают.
  await page.getByRole('link', { name: 'На сайт' }).click();
  await expect(page.locator(SITE_HEADER)).toBeVisible();
  await expect.poll(() => [...hosts].some((host) => host.endsWith('yandex.ru'))).toBe(true);
  await expect.poll(() => [...hosts].some((host) => host.endsWith('roistat.com'))).toBe(true);
  await expect.poll(() => [...hosts].some((host) => host.endsWith('uiscom.ru'))).toBe(true);
  expect(await counterOff(page)).toBe(false);
});

test('сайт: аналитика загружается, шапка и уведомление о cookie на месте', async ({ page }) => {
  const hosts = await watchAnalytics(page);
  await page.goto('/shop');
  await expect(page.locator(SITE_HEADER)).toBeVisible();
  await expect(page.locator(COOKIE_NOTICE)).toBeVisible();
  await expect.poll(() => [...hosts].some((host) => host.endsWith('yandex.ru'))).toBe(true);
  await expect.poll(() => [...hosts].some((host) => host.endsWith('roistat.com'))).toBe(true);
});

test('отказ от аналитики не снимается при переходе, даже если хранилище недоступно', async ({ page }) => {
  await watchAnalytics(page);
  // Приватный режим: запись в хранилище падает, отказ живёт только на странице.
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error('storage is off');
    };
  });
  await page.goto('/shop');
  await page.locator(COOKIE_NOTICE).getByRole('button', { name: 'Отказаться' }).click();
  expect(await counterOff(page)).toBe(true);

  await page.locator(`${SITE_HEADER} a[aria-label="Пинхэд Студия — на главную"]`).click();
  await page.waitForURL((url) => url.pathname === '/');
  await page.waitForTimeout(500);
  expect(await counterOff(page)).toBe(true);
});

test('администратор на /profile: шапка сайта не мелькает, пока роль не пришла', async ({ page, baseURL }) => {
  await watchAnalytics(page);
  // Подсказка с прошлого визита: в этом браузере работал администратор.
  await page.addInitScript(() => localStorage.setItem('pinhead_staff', '1'));
  await signInAs(page, baseURL!, 'admin', 3000);

  await page.goto('/profile');
  // Ответа о роли ещё нет (он задержан на 3 с): обвязка админки уже на месте.
  await expect(page.getByRole('link', { name: 'На сайт' })).toBeVisible({ timeout: 2000 });
  await expect(page.locator(SITE_HEADER)).toBeHidden();
  await expect(page.locator(COOKIE_NOTICE)).toHaveCount(0);
});

test('покупатель на /profile: шапка сайта остаётся, полосы админки нет', async ({ page, baseURL }) => {
  await watchAnalytics(page);
  await signInAs(page, baseURL!, 'user');

  await page.goto('/profile');
  await expect(page.getByRole('heading', { level: 1, name: 'Профиль' })).toBeVisible();
  await expect(page.locator(SITE_HEADER)).toBeVisible();
  await expect(page.getByRole('link', { name: 'На сайт' })).toHaveCount(0);
});
