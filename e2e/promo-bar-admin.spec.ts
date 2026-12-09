import { expect, test, type Page } from '@playwright/test';

/**
 * Полоса над шапкой и карточка коллаба на главной включаются в админке, без выкладки.
 * Нужен настоящий бэкенд с /api/promo-bar (локальный стенд, порт 8100) и вход админа:
 *   NEXT_PUBLIC_API_URL=http://localhost:8100 E2E_ADMIN_EMAIL=… E2E_ADMIN_PASSWORD=… E2E_PORT=3114 \
 *   npx playwright test e2e/promo-bar-admin.spec.ts --project=desktop-1440
 * Адрес API для входа — E2E_API_URL (по умолчанию http://localhost:8100) и он должен совпадать с NEXT_PUBLIC_API_URL сайта.
 * Тест оставляет настройку выключенной.
 */
const API = process.env.E2E_API_URL ?? 'http://localhost:8100';
const EMAIL = process.env.E2E_ADMIN_EMAIL;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD;

const OFF = { enabled: false, kind: 'collab', collabSlug: 'deza', badge: '', textLong: '', textShort: '', link: '', showHomeCard: false, startsAt: null, endsAt: null };

const save = async (page: Page) => {
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText(/Сохранено\. На\sсайте обновится/)).toBeVisible();
};

/** Главная после сохранения: кэш сбрасывается действием сервера, но страницу перечитываем, пока не совпадёт */
const onHome = async (page: Page, check: () => Promise<void>) => {
  await expect(async () => {
    await page.goto('/');
    await check();
  }).toPass({ timeout: 30_000 });
};

test.skip(!EMAIL || !PASSWORD, 'нужны E2E_ADMIN_EMAIL и E2E_ADMIN_PASSWORD локального админа');

test('админ включает и выключает коллаб с карточкой и свою полосу', async ({ page, context }) => {
  const login = await context.request.post(`${API}/api/auth/login`, { data: { email: EMAIL, password: PASSWORD } });
  expect(login.ok()).toBeTruthy();

  try {
    await page.goto('/profile/promo-bar');
    const show = page.getByRole('checkbox', { name: /Показывать на\sсайте/ });
    await expect(show).toBeAttached();

    // Коллаб с карточкой
    await show.setChecked(true, { force: true });
    await page.getByLabel('Что показывать').selectOption({ label: 'Коллаб' });
    await page.getByRole('checkbox', { name: /Карточка на\sглавной/ }).setChecked(true, { force: true });
    await save(page);
    await onHome(page, async () => {
      await expect(page.locator('[data-source="collab-bar"]')).toBeVisible({ timeout: 3000 });
      await expect(page.locator('#collab-teaser-title')).toBeVisible({ timeout: 3000 });
    });

    // Выключено
    await page.goto('/profile/promo-bar');
    await show.setChecked(false, { force: true });
    await save(page);
    await onHome(page, async () => {
      await expect(page.locator('[data-source="collab-bar"]')).toHaveCount(0);
      await expect(page.locator('#collab-teaser-title')).toHaveCount(0);
    });

    // Своя полоса
    await page.goto('/profile/promo-bar');
    await show.setChecked(true, { force: true });
    await page.getByLabel('Что показывать').selectOption({ label: 'Своя полоса' });
    await page.getByLabel('Метка').fill('Новинка');
    await page.getByLabel(/Текст для\sкомпьютера/).fill('Осенняя коллекция уже в продаже');
    await page.getByLabel(/Текст для\sтелефона/).fill('Осенняя коллекция');
    await page.getByLabel('Ссылка').fill('/shop');
    await save(page);
    await onHome(page, async () => {
      const bar = page.locator('[data-source="announce-bar"]');
      await expect(bar).toBeVisible({ timeout: 3000 });
      await expect(bar).toHaveAttribute('href', '/shop');
      await expect(bar).toContainText('Осенняя коллекция уже в продаже');
    });

    // Ошибка ввода: ссылка без «/» и «https://» не уходит на сервер
    await page.goto('/profile/promo-bar');
    await page.getByLabel('Ссылка').fill('shop');
    await page.getByRole('button', { name: 'Сохранить' }).click();
    await expect(page.getByText(/Начинается с\s«\/»/)).toBeVisible();
  } finally {
    await context.request.put(`${API}/api/promo-bar`, { data: OFF });
  }
});
