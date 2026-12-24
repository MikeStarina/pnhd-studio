import { expect, test } from './fixtures';

/** Кнопка чата белеет над чёрным блоком, но не мигает, когда тонкая чёрная строка пролетает под ней при скролле. */
test('быстрый скролл над бегущей строкой не меняет тон кнопки чата, остановка — меняет', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Отказаться' }).click();
  const root = page.getByRole('button', { name: 'Написать нам' }).locator('..');
  // Прокрутка, при которой чёрная бегущая строка оказывается ровно под кнопкой
  const under = await page.locator('[role="region"][data-surface="dark"]').first().evaluate((strip) => {
    const button = document.querySelector('button[aria-label="Написать нам"]')!.getBoundingClientRect();
    const box = strip.getBoundingClientRect();
    return window.scrollY + box.top + box.height / 2 - (button.top + button.height / 2);
  });
  await page.evaluate((y) => window.scrollTo(0, y - 200), under);
  await page.waitForTimeout(1500);
  const flips = await root.evaluate(async (el, y) => {
    let count = 0;
    const observer = new MutationObserver((records) => (count += records.length));
    observer.observe(el, { attributes: true, attributeFilter: ['data-on-dark'] });
    for (const shift of [-120, 0, 120]) {
      window.scrollTo(0, y + shift);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }
    await new Promise((done) => setTimeout(done, 500));
    observer.disconnect();
    return count;
  }, under);
  expect(flips).toBe(0);

  await page.evaluate((y) => window.scrollTo(0, y), under);
  await expect(root).toHaveAttribute('data-on-dark', 'true');
});
