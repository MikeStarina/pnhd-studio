import { expect, test } from './fixtures';
import { openConstructor } from './helpers';

test('шаг сверху прокручивает только панель: шапка сайта и шаги остаются на месте', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне шагов сверху нет');
  // Невысокое окно ноутбука: левая панель прокручивается.
  await page.setViewportSize({ width: 1280, height: 620 });
  await openConstructor(page);
  // Страница длиннее экрана, как было с текстом под конструктором: scrollIntoView сдвинул бы её вместе с панелью.
  await page.evaluate(() => document.body.append(Object.assign(document.createElement('div'), { style: 'height: 2000px' })));

  const guide = page.getByRole('navigation', { name: 'Как заказать' });
  await guide.getByRole('button', { name: /Положи в корзину/ }).click();
  // Размеры не выбраны — шаг ведёт к ним в левую колонку. Ждём, пока панель докрутится до раздела и остановится.
  const panel = page.locator('[data-section="sizes"]').locator('..');
  const scrollTop = () => panel.evaluate((el) => el.scrollTop);
  await expect.poll(async () => {
    const before = await scrollTop();
    await page.waitForTimeout(150);
    return before > 0 && before === (await scrollTop());
  }).toBe(true);

  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(guide).toBeInViewport();
  await expect(page.locator('header').first()).toBeInViewport();
});

test('под конструктором нет текста: страница не длиннее экрана', async ({ page }) => {
  await openConstructor(page);
  const height = page.viewportSize()!.height;
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height);
});
