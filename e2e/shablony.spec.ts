import { expect, test } from './fixtures';

/**
 * Окно помнило выбранный вариант после закрытия: в категории у карточки вариантов меньше,
 * и повторное открытие с прежним номером варианта роняло страницу.
 */
test('окно шаблона каждый раз открывается заново: первый вариант, белая ткань', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.goto('/shablony');

  const card = page.getByRole('button', { name: /Этикетка «Состав»/ });
  const dialog = page.getByRole('dialog', { name: /Этикетка «Состав»/ });
  await card.click();
  await dialog.getByRole('button', { name: 'Интроверт' }).click();
  await dialog.getByRole('button', { name: 'Ткань чёрная' }).click();
  await expect(dialog.getByRole('button', { name: 'Ткань чёрная' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Закрыть' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('group', { name: 'Категории шаблонов' }).getByRole('button', { name: 'Друзьям' }).click();
  await card.click();
  await expect(dialog).toBeVisible();
  const variants = dialog.getByRole('group', { name: 'Варианты' }).getByRole('button');
  await expect(variants).toHaveText(['Интроверт', 'Знак зодиака']);
  await expect(variants.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: 'Ткань белая' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('link', { name: /Открыть в\sконструкторе/ })).toHaveAttribute('href', '/constructor?template=label-introvert');
});

test('страница шаблонов открыта для поиска и есть в карте сайта', async ({ page, request }) => {
  await page.goto('/shablony');
  await expect(page.locator('meta[name=robots][content*=noindex]')).toHaveCount(0);
  expect(await (await request.get('/sitemap.xml')).text()).toContain('https://studio.pnhd.ru/shablony');
});
