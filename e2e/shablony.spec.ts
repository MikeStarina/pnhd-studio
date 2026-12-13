import { expect, test } from './fixtures';
import { layerCount } from './helpers';

/** Свой каталог: одна футболка с перёдом и спиной — тест не зависит от того, что сейчас в продаже. */
const FAKE_CATALOG = [{
  _id: 'id-tee-white', slug: 'tee-white', name: 'Футболка REGULAR белая', type: 'tshirt', price: 1000, color: 'белая', stageColor: '#ffffff',
  isForPrinting: true, photos: [], editor_front_view: '', editor_back_view: '', sizes: [{ name: 'M', qty: 5 }], description: '',
}];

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

/** Шаблон из ссылки заменяет принт только на своей стороне: о принте черновика на другой стороне конструктор напоминает. */
test('шаблон на спину поверх черновика с принтом спереди: напоминание про прежний принт не гаснет само', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('COOKIE_AGREEMENT', 'AGREED'));
  await page.route('**/api/products', (route) => route.fulfill({ json: { data: FAKE_CATALOG } }));
  await page.goto('/constructor?template=ny-deer');
  await expect.poll(() => layerCount(page), { timeout: 60_000 }).toBe(2);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pnhd-constructor-draft:1') ?? '')).toContain('"side":"front"');

  await page.goto('/constructor?template=ny-family-back');
  const prompt = page.getByRole('dialog', { name: 'Продолжить дизайн?' });
  await expect(prompt).toBeVisible({ timeout: 60_000 });
  await prompt.getByRole('button', { name: 'Продолжить' }).click();
  const notice = page.getByRole('status').filter({ hasText: 'прежний принт' });
  await expect(notice).toHaveText('Спереди остался твой прежний принт');
  // Короткие подсказки гаснут через 4 секунды, напоминание остаётся
  await page.waitForTimeout(5000);
  await expect(notice).toBeVisible();
  // Сменили сторону — напоминание больше не нужно
  await page.getByRole('button', { name: 'Перед', exact: true }).click();
  await expect(notice).toBeHidden();
});
