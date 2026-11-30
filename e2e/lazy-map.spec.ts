import { expect, test } from '@playwright/test';

const isMapHost = (url: URL) => /(^|\.)(api-maps\.yandex\.ru|yastatic\.net)$/.test(url.hostname);

// Запуск: E2E_PORT=3162 npx playwright test e2e/lazy-map.spec.ts --project=desktop-1440
test('карта Яндекса грузится только когда блок подходит к экрану', async ({ page }) => {
  const requested: string[] = [];
  await page.route(isMapHost, (route) => {
    requested.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));

  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(requested).toEqual([]);

  const link = page.locator('a[href^="https://yandex.ru/maps/?text="]').first();
  await expect(link).toBeAttached();
  await link.scrollIntoViewIfNeeded();
  await expect.poll(() => requested.length).toBeGreaterThan(0);
  await expect(link).toBeVisible();
});
