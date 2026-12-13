import { SITE_INFO } from '@/app/constants';
import { getShopData } from '@/app/utils/constants';
import { productMainPhotoUrl } from '@/app/utils/product-photos';
import { colorName } from '@/app/utils/product-colors';
import type { IProduct } from '@/app/utils/types';
import { CATALOG_CATEGORIES, inStock, sortForShop } from '@/components/catalog/data';
import { siteContacts } from '@/components/site/contacts';

// Фид для Яндекс Товаров и Яндекс Бизнеса (формат YML). Данные те же, что у каталога.
export const revalidate = 3600;

const BRAND = 'Пинхэд Студия';
const MAX_DESCRIPTION = 3000;
/** Типы вне разделов каталога для печати: готовые вещи коллабов */
const EXTRA_TYPE_LABELS: Record<string, string> = { mug: 'Кружки', keychain: 'Брелоки', scarf: 'Платки и банданы' };

const escapeXml = (value: string) =>
  value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const plainText = (value: string) =>
  value
    .replace(/<[^>]*>/g, ' ')
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DESCRIPTION);

/** Формат YML: «ГГГГ-ММ-ДД чч:мм» по московскому времени */
const catalogDate = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Moscow' }).slice(0, 16);

const offerXml = (item: IProduct, categoryId: number) => {
  const description = plainText(item.description ?? '');
  const color = colorName(item.color);
  return [
    `<offer id="${escapeXml(item.oneCCode || item._id)}" available="${inStock(item)}">`,
    `<url>${escapeXml(`${SITE_INFO.domain}/shop/${item.slug}`)}</url>`,
    `<price>${item.price}</price>`,
    '<currencyId>RUB</currencyId>',
    `<categoryId>${categoryId}</categoryId>`,
    `<picture>${escapeXml(productMainPhotoUrl(item))}</picture>`,
    `<name>${escapeXml(item.name)}</name>`,
    `<vendor>${BRAND}</vendor>`,
    ...(description ? [`<description>${escapeXml(description)}</description>`] : []),
    ...(color ? [`<param name="Цвет">${escapeXml(color)}</param>`] : []),
    '</offer>',
  ].join('');
};

export async function GET() {
  const products = sortForShop((await getShopData()) ?? []).filter((product) => product.type);
  const typeLabels = new Map<string, string>(CATALOG_CATEGORIES.map((category) => [category.type, category.label]));
  const types = Array.from(new Set(products.map((product) => product.type)));
  const categoryIds = new Map(types.map((type, index) => [type, index + 1]));

  const categories = types
    .map((type) => `<category id="${categoryIds.get(type)}">${escapeXml(typeLabels.get(type) ?? EXTRA_TYPE_LABELS[type] ?? type)}</category>`)
    .join('');
  const offers = products.map((product) => offerXml(product, categoryIds.get(product.type) ?? 0)).join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<yml_catalog date="${catalogDate()}">`,
    '<shop>',
    `<name>${BRAND}</name>`,
    `<company>${escapeXml(siteContacts.company)}</company>`,
    `<url>${SITE_INFO.domain}</url>`,
    '<currencies><currency id="RUB" rate="1"/></currencies>',
    `<categories>${categories}</categories>`,
    `<offers>${offers}</offers>`,
    '</shop>',
    '</yml_catalog>',
  ].join('\n');

  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
