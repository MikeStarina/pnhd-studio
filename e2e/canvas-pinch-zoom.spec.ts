import { expect, test } from '@playwright/test';
import { openConstructor } from './helpers';

// Щипок на тачпаде браузер присылает колесом с зажатым Ctrl; Ctrl+колесо мыши — то же событие.
test.skip(({ isMobile }) => isMobile, 'на телефоне масштаб — щипком пальцами (mobile-sheet.spec)');

const reset = (page: import('@playwright/test').Page) => page.getByRole('group', { name: 'Масштаб' }).getByRole('button', { name: 'Сбросить масштаб' });

/** Крутит колесо над серединой холста с зажатым Ctrl и говорит, отменён ли браузерный зум страницы. */
async function pinch(page: import('@playwright/test').Page, deltaY: number) {
  const box = (await page.locator('canvas').first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  return page.evaluate(([x, y, deltaY]) => {
    const target = document.elementFromPoint(x, y)!;
    const event = new WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: x, clientY: y, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }, [x, y, deltaY] as const);
}

test('щипок на тачпаде над изделием приближает и отдаляет холст, страница браузера не масштабируется', async ({ page }) => {
  await openConstructor(page);
  await expect(reset(page)).toHaveText('100%');

  expect(await pinch(page, -10)).toBe(true);
  for (let i = 0; i < 5; i++) await pinch(page, -10);
  await expect(reset(page)).not.toHaveText('100%');
  const zoomed = Number((await reset(page).textContent())!.replace('%', ''));
  expect(zoomed).toBeGreaterThan(100);

  for (let i = 0; i < 20; i++) await pinch(page, 10);
  await expect(reset(page)).toHaveText('100%');
});

test('Ctrl+колесо мыши: один щелчок — один шаг кнопки «+», не больше 300%', async ({ page }) => {
  await openConstructor(page);
  await pinch(page, -100);
  await expect(reset(page)).toHaveText('125%');
  for (let i = 0; i < 10; i++) await pinch(page, -100);
  await expect(reset(page)).toHaveText('300%');
});

test('щипок на тачпаде в Safari (gesture-события) масштабирует холст, а не страницу', async ({ page }) => {
  await openConstructor(page);
  const box = (await page.locator('canvas').first().boundingBox())!;
  const prevented = await page.evaluate(([x, y]) => {
    const target = document.elementFromPoint(x, y)!;
    const fire = (type: string, scale: number) => {
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    return [fire('gesturestart', 1), fire('gesturechange', 2), fire('gestureend', 2)];
  }, [box.x + box.width / 2, box.y + box.height / 2] as const);
  expect(prevented.slice(0, 2)).toEqual([true, true]);
  await expect(reset(page)).toHaveText('200%');
});
