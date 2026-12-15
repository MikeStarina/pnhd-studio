import { expect, test } from './fixtures';

// Внутри окна новогоднего сезона (season.ts): иначе метки сезона не ставятся вовсе
const IN_SEASON = new Date('2026-12-20T12:00:00+03:00');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(IN_SEASON);
});

test('Safari не делает ссылками телефоны, адреса и почту', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="format-detection"]')).toHaveAttribute('content', 'telephone=no, address=no, email=no');
});

test('метки на <html> переживают перерисовку страницы после расхождения с HTML сервера', async ({ page }) => {
  // Ответ о роли не приходит: иначе без входа сайт сам снимет data-staff, и проверка ничего не скажет
  await page.route('**/api/auth/me', () => undefined);
  await page.addInitScript(() => {
    localStorage.setItem('pinhead_staff', '1');
    // Как автоссылки Safari: до гидратации в подвале появляется ссылка, которой нет в HTML сервера
    document.addEventListener('DOMContentLoaded', () => {
      const footer = document.querySelector('footer');
      const link = document.createElement('a');
      link.href = 'tel:0000000000';
      link.textContent = '0000000000';
      footer?.prepend(link);
    });
  });
  const recovered = page.waitForEvent('console', (message) => /hydrat/i.test(message.text()));
  await page.goto('/');
  await recovered;

  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-season', 'newyear');
  await expect(html).toHaveAttribute('data-season-window', '');
  await expect(html).toHaveAttribute('data-staff', '');
  await expect(html).toHaveClass(/js-reveal/);
});
