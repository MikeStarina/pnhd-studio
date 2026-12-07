import { type Browser } from '@playwright/test';
import { expect, test } from './fixtures';
import { openConstructor, orderAndSubmit, readStored, solidPng, uploadImage } from './helpers';

/**
 * Сервер считает принт по ступеням тиража прайса студии. Цена изделия приходит из живого каталога и у всех трёх
 * заявок одна, поэтому разница цены за штуку между заявками — ровно разница цены принта DTF по прайсу.
 */
// На 25 шт принт DTF дешевле, чем на 1–9 шт, на 150 ₽ в любом формате
const DROP_25 = 150;
// На 120 шт (−10 % к ступени «от 80») — по формату: 400→162, 450→198, 550→270, 750→405, 900→585, 1100→720
const DROP_120: Record<string, number> = { Mini: 238, A6: 252, A5: 280, A4: 345, A3: 315, 'A3+': 380 };

async function order(browser: Browser, qty: number) {
  const page = await (await browser.newContext()).newPage();
  await openConstructor(page);
  await uploadImage(page, 'logo.png', solidPng(1200, 1200, [255, 0, 170]));
  const number = await orderAndSubmit(page, { M: qty });
  const { meta } = await readStored(number);
  await page.context().close();
  const [front] = meta.order.prints;
  expect(front.side).toBe('front');
  return { qty: meta.order.qty, method: meta.order.method, format: front.format, perItem: meta.order.lines[0].perItem };
}

test('сервер считает принт DTF по ступеням тиража: 1, 25 и 120 шт', async ({ browser, isMobile, browserName }) => {
  test.skip(isMobile || browserName !== 'chromium', 'расчёт на сервере не зависит от браузера — хватает одного прогона');
  test.setTimeout(480_000);

  const one = await order(browser, 1);
  const bulk25 = await order(browser, 25);
  const bulk120 = await order(browser, 120);

  expect([one.qty, bulk25.qty, bulk120.qty]).toEqual([1, 25, 120]);
  expect(one.method).toBe('dtf');
  expect(one.format).toMatch(/^(Mini|A6|A5|A4|A3|A3\+)$/);
  expect([bulk25.format, bulk120.format]).toEqual([one.format, one.format]);

  expect(one.perItem - bulk25.perItem).toBe(DROP_25);
  expect(one.perItem - bulk120.perItem).toBe(DROP_120[one.format]);
});
