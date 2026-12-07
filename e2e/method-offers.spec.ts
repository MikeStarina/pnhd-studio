import { type APIRequestContext } from '@playwright/test';
import { expect, test } from './fixtures';

/** Разметка Service на страницах способов печати: цены только этого способа, из прайса студии на 1–9 шт.
 *  У шелкографии цен в прайсе нет — предложений нет совсем. */
const serviceOffers = async (request: APIRequestContext, path: string) => {
  const html = await (await request.get(path)).text();
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((match) => JSON.parse(match[1]));
  const service = blocks.find((block) => block['@type'] === 'Service');
  return (service?.offers ?? []) as { description: string; price: string }[];
};

test('DTF: только цены DTF', async ({ request }) => {
  const offers = await serviceOffers(request, '/methods/dtf-pechat');
  expect(offers.map((offer) => offer.description)).toEqual(['DTF Мини', 'DTF А6', 'DTF А5', 'DTF А4', 'DTF А3', 'DTF А3+']);
  expect(offers.at(-1)).toMatchObject({ description: 'DTF А3+', price: '1100' });
});

test('DTG на футболках: только цены DTG', async ({ request }) => {
  const offers = await serviceOffers(request, '/methods/pryamaya-dtg-pechat/dtg-pechat-na-futbolkah');
  expect(offers).toHaveLength(10);
  expect(offers[0]).toMatchObject({ description: 'DTG А6 на белой ткани', price: '450' });
  expect(offers[1]).toMatchObject({ description: 'DTG А6 на цветной ткани', price: '550' });
});

test('шелкография: без цен', async ({ request }) => {
  expect(await serviceOffers(request, '/methods/shelkografiya')).toEqual([]);
});
