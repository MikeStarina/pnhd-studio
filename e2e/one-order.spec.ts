import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from './fixtures';
import { MAIL_DIR } from '../playwright.config';
import { acceptedNumber, fillCheckout, isSite, readStored, solidPng, storedCount, twoDesignsInCart } from './helpers';

/**
 * Несколько изделий со своим принтом из одного оформления — одна заявка: один номер, один набор файлов, одно ТЗ
 * (api/orders/_lib/parse.ts). Прежде на каждое изделие уходила отдельная заявка и отдельная сделка.
 */

test('две вещи со своим принтом в корзине уходят одной заявкой: один номер, все файлы и позиции', async ({ page, isMobile }) => {
  test.skip(isMobile, 'сборка заявки на сервере не зависит от экрана; выбор модели на телефоне идёт другими шагами');
  const posts: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && isSite(new URL(r.url())) && new URL(r.url()).pathname === '/api/orders') posts.push(r.url());
  });
  await twoDesignsInCart(page);
  await fillCheckout(page);
  // Вторая картинка мельче 150 dpi: оформление ждёт выбора, как её печатать.
  await page.getByText(/^Печатать как\sесть$/).click();
  const before = await storedCount();
  const number = await acceptedNumber(page);
  await page.getByRole('button', { name: 'Оформить заказ' }).click();
  await expect(page).toHaveURL(/\/thanks\?from=checkout$/, { timeout: 60_000 });
  const n = await number();

  expect(posts).toHaveLength(1);
  expect(await storedCount()).toBe(before + 1);
  const { meta, file } = await readStored(n);
  const stored = meta.order as unknown as { qty: number; items: Array<{ garment: { name: string }; qty: number }> };
  expect(meta.order.qty).toBe(3);
  expect(stored.items.map((i) => [i.garment.name, i.qty])).toEqual([['Футболка REGULAR', 2], ['Футболка OVERSIZE', 1]]);
  const names = meta.files.map((f) => f.name);
  // Файлы первого изделия — как у обычной заявки, второго — с номером изделия в имени.
  for (const part of [`${n}_print_front`, `${n}_2_print_front`, 'first', 'second', `${n}_2_preview_0_front`, 'order_']) {
    expect(names.some((x) => x.includes(part)), `${part} в ${names.join(', ')}`).toBe(true);
  }
  expect(names.filter((x) => x.includes('order_') && x.endsWith('.pdf'))).toHaveLength(1);
  expect(names.filter((x) => x.includes('maket.png') || x.includes('_file_0_'))).toHaveLength(1);

  // ТЗ — один PDF, по странице на изделие.
  const pdf = (await file(`order_${n}`)).buf.toString('latin1');
  expect(pdf.match(/\/Type \/Page /g)).toHaveLength(2);

  // Клиенту — один номер на «Спасибо» и одно письмо со всеми изделиями.
  await expect(page.locator('body')).toContainText(n);
  await expect.poll(async () => (await mailsFor(n)).length, { timeout: 30_000 }).toBe(1);
  const [mail] = await mailsFor(n);
  expect(mail.text).toContain('Футболка REGULAR — свой принт');
  expect(mail.text).toContain('Футболка OVERSIZE — свой принт');
  expect(mail.text).toMatch(/Итого: 6\s800\s₽/);
});

/** Письма, в которых упомянута заявка: проекты Playwright идут параллельно и пишут в одну папку. */
async function mailsFor(number: string): Promise<Array<{ text: string }>> {
  const names = await readdir(path.resolve(MAIL_DIR)).catch(() => []);
  const mails = await Promise.all(names.map(async (n) => JSON.parse(await readFile(path.resolve(MAIL_DIR, n), 'utf8')) as { text: string }));
  return mails.filter((m) => m.text.includes(number));
}

test('файл изделия, которого в заявке нет, сервер отклоняет', async ({ request }) => {
  const res = await request.post('/api/orders', {
    multipart: {
      order: JSON.stringify({ number: 'ST-0000', method: 'dtf', lines: [], contacts: {} }),
      i1_print_front: { name: 'print.png', mimeType: 'image/png', buffer: solidPng(20, 20, [0, 0, 0]) },
    },
  });
  expect(res.status()).toBe(400);
  expect(await res.json()).toEqual({ ok: false, error: 'bad_file_field' });
});
