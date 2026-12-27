import { expect, test } from './fixtures';
import { layerCount, openConstructor, openTemplates } from './helpers';

/** Пока у принтов нет фото вживую, карточка — одно превью без карусели, а применение шаблона работает как раньше. */
test('готовый принт без фото вживую: одно превью, без карусели, применяется к изделию', async ({ page, isMobile }) => {
  await openConstructor(page);
  await openTemplates(page, isMobile);
  const dialog = page.getByRole('dialog', { name: 'Готовые принты' });
  await expect(dialog).toBeVisible();

  await expect(dialog.getByRole('group', { name: /вживую/ })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Полароид', exact: true })).toHaveCount(1);

  const before = await layerCount(page);
  await dialog.getByRole('button', { name: 'Полароид', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => layerCount(page)).toBeGreaterThan(before);
});

test('шаблон для спины из окна «Готовые принты» встаёт на спину, принт спереди остаётся', async ({ page, isMobile }) => {
  const sides = () => page.evaluate(() => {
    const raw = localStorage.getItem('pnhd-constructor-draft:1');
    const layers: Array<{ side: string }> = raw ? JSON.parse(raw).layers ?? [] : [];
    return [...new Set(layers.map((l) => l.side))].sort();
  });
  await openConstructor(page);
  await openTemplates(page, isMobile);
  const dialog = page.getByRole('dialog', { name: 'Готовые принты' });
  await dialog.getByRole('button', { name: 'Полароид', exact: true }).click();
  await expect.poll(sides).toEqual(['front']);

  if (isMobile) await page.getByRole('navigation', { name: 'Настройки принта' }).getByRole('button', { name: 'Назад', exact: true }).click({ timeout: 3000 }).catch(() => {});
  await openTemplates(page, isMobile);
  await dialog.getByRole('tab', { name: 'Новый год' }).click();
  await dialog.getByRole('button', { name: /на\sспину/ }).click();
  await expect.poll(sides).toEqual(['back', 'front']);
});
