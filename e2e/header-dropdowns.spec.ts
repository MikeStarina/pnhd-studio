import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
});

const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Основное меню' });

test('шапка: «Методы нанесения» — список методов, подстраницы выезжают сбоку и ведут на страницу', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне меню в бургере');
  await page.goto('/');
  await mainNav(page).getByRole('link', { name: 'Методы нанесения' }).hover();
  const panel = page.getByRole('region', { name: 'Методы нанесения' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('link', { name: 'DTF', exact: true })).toHaveAttribute('href', '/methods/dtf-pechat');
  // Подстраницы метода скрыты, пока не наведёшь на метод: выезжают сбоку вторым меню
  await expect(panel.getByRole('link', { name: 'На худи' }).first()).toBeHidden();
  await panel.getByRole('link', { name: 'DTG', exact: true }).hover();
  await panel.getByRole('link', { name: 'На худи' }).first().click();
  await expect(page).toHaveURL(/\/methods\/pryamaya-dtg-pechat\/dtg-pechat-na-hudi$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('шапка: подменю «Каталог» открывается с клавиатуры и закрывается по Escape', async ({ page, isMobile, browserName }) => {
  test.skip(isMobile, 'на телефоне меню в бургере');
  await page.goto('/');
  const link = mainNav(page).getByRole('link', { name: 'Каталог', exact: true });
  const panel = page.getByRole('region', { name: 'Каталог' });
  await link.focus();
  await expect(panel.getByRole('link', { name: 'Худи' })).toBeVisible();
  // Safari по умолчанию переходит Tab'ом только по полям и кнопкам, по ссылкам — с Option
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(panel.getByRole('link', { name: 'Футболки' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(link).toBeFocused();
});

test('шапка: «Блог» — пункт основного меню', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне меню в бургере');
  await page.goto('/');
  await mainNav(page).getByRole('link', { name: 'Блог' }).click();
  await expect(page).toHaveURL(/\/blog$/);
});

test('бургер: «Каталог» раскрывается списком разделов', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'бургер — меню телефона');
  await page.goto('/');
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  const menu = page.getByRole('navigation', { name: 'Меню' });
  await menu.getByRole('button', { name: 'Каталог' }).click();
  await menu.getByRole('link', { name: 'Худи' }).click();
  await expect(page).toHaveURL(/\/hudi$/);
});

test('все ссылки подменю шапки открывают страницы', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'список ссылок один на все экраны');
  await page.goto('/');
  const hrefs = await mainNav(page).locator('[role=region] a').evaluateAll((links) => [...new Set(links.map((a) => a.getAttribute('href')!))]);
  expect(hrefs.length).toBe(32);
  for (const href of hrefs) {
    expect((await request.get(href, { maxRedirects: 0 })).status(), href).toBe(200);
  }
});

test('шапка: после клика мышью по пункту подменю не остаётся открытым на новой странице', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне меню в бургере');
  await page.goto('/');
  await mainNav(page).getByRole('link', { name: 'Методы нанесения' }).click();
  await expect(page).toHaveURL(/\/methods$/);
  await page.mouse.move(700, 600);
  await expect(page.getByRole('region', { name: 'Методы нанесения' })).toBeHidden();
});

test.describe('сенсорный планшет шире 1280', () => {
  test.use({ viewport: { width: 1366, height: 1024 }, hasTouch: true, isMobile: true });

  test('без наведения меню уходит в бургер, разделы доступны', async ({ page }) => {
    await page.goto('/');
    await expect(mainNav(page)).toBeHidden();
    await page.getByRole('button', { name: 'Открыть меню' }).click();
    const menu = page.getByRole('navigation', { name: 'Меню' });
    await menu.getByRole('button', { name: 'Методы нанесения' }).click();
    await expect(menu.getByRole('link', { name: 'DTG' })).toBeVisible();
  });
});
