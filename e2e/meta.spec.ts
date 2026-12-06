import { type APIRequestContext } from '@playwright/test';
import { expect, test } from './fixtures';

/** Содержимое тега: <title> и <meta name="description"> из HTML страницы, как их видит поисковик */
const readMeta = async (request: APIRequestContext, path: string) => {
  const html = await (await request.get(path)).text();
  const title = (html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '').replace(/\u00a0/g, ' ');
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
  return { title, description: description.replace(/&amp;/g, '&').replace(/&#x27;/g, "'") };
};

test('описание товара — чистая фраза: название не повторяется, не длиннее 170 знаков', async ({ request }) => {
  const { description } = await readMeta(request, '/shop/longsliv-classic-chernyj-woman');
  expect(description.length).toBeLessThanOrEqual(170);
  expect(description.startsWith('Лонгслив FREEFIT черный - ')).toBe(false);
  expect(description.startsWith('Наш летний бестселлер.')).toBe(true);
  expect(description.endsWith('…')).toBe(true);
});

test('короткое описание товара дополняется про печать своего принта', async ({ request }) => {
  const { description } = await readMeta(request, '/shop/futbolka-classic-red');
  expect(description).toBe('Плотная кулирка 220-230гр 100 хб. Печать своего принта от 1 шт.');
});

test('описание статьи блога не короче 70 знаков', async ({ request }) => {
  for (const slug of ['ne-delay-merch', 'chengelog01']) {
    const { description } = await readMeta(request, `/blog/${slug}`);
    expect(description.length, slug).toBeGreaterThanOrEqual(70);
  }
});

test('заголовок статьи капсом в <title> пишется обычным предложением', async ({ request }) => {
  const { title } = await readMeta(request, '/blog/chengelog01');
  expect(title).toBe('Что нового? | Пинхэд Студия');
});

test('на /methods h1 — только ключ, слоган и подзаголовок — отдельные абзацы', async ({ page }) => {
  await page.goto('/methods');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Методы печати на одежде');
  await expect(page.getByText('Воплощай смелые идеи')).not.toHaveRole('heading');
  await expect(page.locator('h1')).not.toContainText('Воплощай');
});
