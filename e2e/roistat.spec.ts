import { expect, test } from '@playwright/test';

// Бот берёт номер визита из параметра start и пишет его в сделку: по нему Roistat ставит источник.
test.beforeEach(async ({ page, context, baseURL }) => {
  await page.route((url) => url.hostname.endsWith('roistat.com'), (route) => route.abort());
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await context.addCookies([{ name: 'roistat_visit', value: '777123', url: baseURL! }]);
});

for (const path of ['/', '/contacts']) {
  test(`все ссылки на бота на ${path} несут номер визита Roistat`, async ({ page }) => {
    await page.goto(path);
    const links = page.locator('a[href^="https://t.me/pnhd_studio_bot"]');
    await expect(links.first()).toBeAttached();
    await expect
      .poll(async () => links.evaluateAll((els) => els.map((el) => el.getAttribute('href'))))
      .toEqual(expect.arrayContaining(['https://t.me/pnhd_studio_bot?start=v777123']));
    const hrefs = await links.evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    expect(hrefs.filter((h) => h !== 'https://t.me/pnhd_studio_bot?start=v777123')).toEqual([]);
  });
}
