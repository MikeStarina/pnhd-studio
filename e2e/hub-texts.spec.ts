import { expect, test } from '@playwright/test';

/** Слов в <main> после удаления тегов, скриптов и стилей */
const wordsInMain = (html: string) => {
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1] ?? '';
  const text = main
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#x27;|&amp;/g, ' ');
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
};

test('/constructor: под редактором нет текста и вопросов, разметка WebApplication в HTML', async ({ request }) => {
  // Типограф ставит неразрывные пробелы: для сравнения с обычным текстом приводим их к пробелам
  const html = (await (await request.get('/constructor')).text()).replace(/ /g, ' ');
  expect(html).not.toContain('Как собрать изделие с принтом в конструкторе');
  expect(html).not.toContain('"@type":"FAQPage"');
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const app = ld.find((item) => item['@type'] === 'WebApplication');
  expect(app).toMatchObject({ name: 'Конструктор одежды с принтом', applicationCategory: 'DesignApplication', operatingSystem: 'Web' });
  expect(app.provider).toEqual({ '@id': 'https://studio.pnhd.ru/#organization' });
  expect(html).toMatch(/<title>[^<]{20,65}<\/title>/);
});

for (const path of ['/textile', '/prints', '/methods']) {
  test(`${path}: во вводном тексте хаба не меньше 250 слов`, async ({ request }) => {
    const html = await (await request.get(path)).text();
    expect(wordsInMain(html)).toBeGreaterThanOrEqual(250);
  });
}
