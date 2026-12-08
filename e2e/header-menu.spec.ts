import { expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
});

test('меню-бургер: открытое меню не уводит шапку за верх экрана', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'бургер — меню телефона');

  await page.goto('/');
  await page.evaluate(() => window.scrollTo({ top: 1500, behavior: 'instant' }));
  const header = page.locator('header[data-source="header"]');
  const burger = page.getByRole('button', { name: 'Открыть меню' });

  await burger.click();
  await expect(page.getByRole('button', { name: 'Закрыть меню' })).toBeInViewport();
  expect(Math.round((await header.boundingBox())!.y)).toBe(0);

  await page.getByRole('button', { name: 'Закрыть меню' }).click();
  await expect(burger).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(1500);
});

test('меню-бургер: Tab не уходит под открытое меню', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'бургер — меню телефона');

  await page.goto('/');
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  const contacts = page.locator('#site-menu a[href^="mailto:"]');
  await contacts.focus();
  // После последних ссылок меню фокус не попадает на страницу под ним
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('main, footer'))).toBe(false);
  }

  await page.getByRole('button', { name: 'Закрыть меню' }).click();
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0);
});

test.describe('без ответа про cookie', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('COOKIE_AGREEMENT'));
  });

  test('меню-бургер: уведомление о cookie поверх открытого меню нажимается', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'бургер — меню телефона');

    await page.goto('/');
    const notice = page.getByRole('region', { name: 'Уведомление о cookie' });
    await expect(notice).toBeVisible();
    await page.getByRole('button', { name: 'Открыть меню' }).click();
    await notice.getByRole('button', { name: 'Хорошо' }).click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Закрыть меню' })).toBeVisible();
  });
});
