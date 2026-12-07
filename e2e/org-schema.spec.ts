import { type APIRequestContext } from '@playwright/test';
import { expect, test } from './fixtures';

const orgId = 'https://studio.pnhd.ru/#organization';
const orgCard = 'https://yandex.ru/maps/org/183887374171';

type Node = Record<string, unknown>;

const jsonLdNodes = async (request: APIRequestContext, path: string) => {
  const html = await (await request.get(path)).text();
  const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  return blocks.flatMap((block) => {
    const data = JSON.parse(block[1]) as Node | Node[];
    return (Array.isArray(data) ? data : [data]).flatMap((item) =>
      Array.isArray(item['@graph']) ? (item['@graph'] as Node[]) : [item],
    );
  });
};

for (const path of ['/', '/contacts']) {
  test(`${path}: одна организация с @id, координатами и карточкой в Яндекс Картах`, async ({ request }) => {
    const nodes = await jsonLdNodes(request, path);
    const orgs = nodes.filter((node) => node['@id'] === orgId);
    expect(orgs).toHaveLength(1);
    const org = orgs[0];
    expect(org.geo).toEqual({ '@type': 'GeoCoordinates', latitude: 59.97262, longitude: 30.30643 });
    expect(org.sameAs).toContain(orgCard);
    expect(org.hasMap).toBe(orgCard);
    expect(org.openingHoursSpecification).toBeTruthy();
    expect(org.priceRange).toBeUndefined();
    expect(nodes.filter((node) => node['@type'] === 'LocalBusiness' && node['@id'] !== orgId)).toHaveLength(0);
  });
}

test('страница метода: provider ссылается на организацию по @id', async ({ request }) => {
  const nodes = await jsonLdNodes(request, '/methods/dtf-pechat');
  const service = nodes.find((node) => node['@type'] === 'Service');
  expect(service?.provider).toEqual({ '@id': orgId });
});

for (const path of ['/', '/contacts']) {
  test(`${path}: «Открыть в Картах» ведёт на карточку организации`, async ({ request }) => {
    const html = await (await request.get(path)).text();
    const link = html.match(/<a[^>]*href="([^"]*)"[^>]*>\s*Открыть в(?:&nbsp;|\s| )Картах/);
    expect(link?.[1]).toBe(orgCard);
  });
}

test('у организации телефон из карточки Яндекс Карт и годы основания', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const org = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)]
    .map((match) => JSON.parse(match[1]))
    .find((block) => block['@id'] === 'https://studio.pnhd.ru/#organization');
  expect(org.telephone).toBe('+78123198169');
  expect(org.foundingDate).toBe('2021');
  expect(org.parentOrganization).toMatchObject({ name: 'Пинхэд', url: 'https://pnhd.ru', foundingDate: '2015' });
});
