import { getCategoriesData, getShopData } from '@/app/utils/constants';
import { colorName } from '@/app/utils/product-colors';
import type { IProduct } from '@/app/utils/types';
import { collabCategoryIds } from '@/components/collab/collabs';
import { groupProducts } from '@/features/constructor/api/catalog';
import { SHAPES, type ShapeId } from '@/features/constructor/config/garment-shapes';
import { priceListFor } from '@/features/constructor/config/pricing';
import { promoPrice } from '@/features/constructor/config/promo';
import type { PrintTemplate } from '@/features/constructor/config/templates';
import { formatFor } from '@/features/constructor/model/pricing';
import { templateSizeCm } from '@/features/constructor/model/templateLayers';
import type { ApiProduct } from '@/features/constructor/model/types';

/** Вещи, на которых показываем шаблоны, в порядке выбора. */
const GARMENTS: Array<{ shape: ShapeId; label: string }> = [
  { shape: 'tshirt_regular', label: 'Футболка' },
  { shape: 'tshirt_oversize', label: 'Оверсайз' },
  { shape: 'longsleeve', label: 'Лонгслив' },
  { shape: 'sweatshirt', label: 'Свитшот' },
  { shape: 'hoodie', label: 'Худи' },
  { shape: 'totebag', label: 'Шоппер' },
];

/** Вещь каталога под шаблон: цвета в наличии, у каждого — свой товар и цена без печати. */
export interface GarmentOffer {
  shape: ShapeId;
  label: string;
  colors: Array<{ slug: string; color: string; hex: string; price: number }>;
}

const isKids = (sizes: string[]) => sizes.some((size) => /\d\s*(лет|года?)/.test(size));

/** Вещи для печати из каталога студии. Каталог не ответил — пустой список: шаблоны видны без цен. */
export async function getOffers(): Promise<GarmentOffer[]> {
  const [products, categories] = await Promise.all([getShopData() as Promise<IProduct[]>, getCategoriesData()]);
  const garments = groupProducts(products as unknown as ApiProduct[], collabCategoryIds(categories));
  return GARMENTS.flatMap(({ shape, label }) => {
    const variants = garments
      .filter((garment) => garment.shapeId === shape)
      .flatMap((garment) => garment.variants.map((variant) => ({ ...variant, color: colorName(variant.colorName), price: promoPrice(variant.price, garment.type) })))
      .filter((variant) => !isKids(variant.sizes) && Object.values(variant.stock ?? {}).some((qty) => qty > 0));
    const colors = variants
      // Один цвет — одна вещь: модели идут от базовой, её и берём.
      .filter((variant, i) => variants.findIndex((other) => other.color === variant.color) === i)
      .map(({ slug, color, hex, price }) => ({ slug, color, hex, price }));
    return colors.length ? [{ shape, label, colors }] : [];
  });
}

/** Цена печати одной штуки: формат по размеру композиции на этой вещи, метод — тот, с которым открывается конструктор. */
export const printPrice = (tpl: PrintTemplate, shape: ShapeId) => {
  const { wCm, hCm } = templateSizeCm(tpl, SHAPES[shape].areas[tpl.side ?? 'front']!);
  return formatFor(wCm, hCm, priceListFor('dtf')).format.colored[0];
};

/** Печать каждого варианта на каждой вещи — считается на сервере, прайс в браузер не уходит. */
export const printPrices = (variants: PrintTemplate[], offers: GarmentOffer[]) =>
  Object.fromEntries(variants.map((tpl) => [tpl.id, Object.fromEntries(offers.map(({ shape }) => [shape, printPrice(tpl, shape)]))]));

export const cheapest = (offer: GarmentOffer) => Math.min(...offer.colors.map((color) => color.price));
