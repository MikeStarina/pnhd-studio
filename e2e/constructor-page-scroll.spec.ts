import { expect, test } from '@playwright/test';
import { openConstructor } from './helpers';

// Невысокое окно ноутбука: панели конструктора прокручиваются, сама страница — ровно в экран.
test.use({ viewport: { width: 1280, height: 620 } });
test.skip(({ isMobile }) => isMobile, 'на телефоне шагов сверху нет');

test('шаг сверху прокручивает только панель: шапка сайта и шаги остаются на месте', async ({ page }) => {
  await openConstructor(page);
  const guide = page.getByRole('navigation', { name: 'Как заказать' });
  await guide.getByRole('button', { name: /Положи в корзину/ }).click();
  await page.waitForTimeout(800);

  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(guide).toBeInViewport();
  await expect(page.locator('header').first()).toBeInViewport();
});

test('под конструктором нет текста: страница не длиннее экрана', async ({ page }) => {
  await openConstructor(page);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(620);
});
