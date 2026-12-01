import { PRICE_LISTS, type FormatPrice, type PriceMethodId, type PrintFormat } from '@/features/constructor/config/pricing';

/** Цены блока «Цены на печать» — из прайса студии (`config/pricing.ts`), того же, по которому считают конструктор и заявка. */
export type PriceFormat = FormatPrice & { label: string };

export type PriceMethod = {
  id: PriceMethodId;
  name: string;
  slug: string;
  /** Цена зависит от цвета ткани (DTG) */
  byFabric: boolean;
  tiers: number[];
  formats: PriceFormat[];
};

const LABEL: Record<PrintFormat, string> = { Mini: 'Мини', A6: 'А6', A5: 'А5', A4: 'А4', A3: 'А3', 'A3+': 'А3+' };

const method = (id: PriceMethodId, name: string, slug: string): PriceMethod => ({
  id,
  name,
  slug,
  byFabric: PRICE_LISTS[id].formats.some((format) => format.white.join() !== format.colored.join()),
  tiers: PRICE_LISTS[id].tiers,
  formats: PRICE_LISTS[id].formats.map((format) => ({ ...format, label: LABEL[format.name] })),
});

export const priceMethods: PriceMethod[] = [
  method('dtg', 'DTG', 'pryamaya-dtg-pechat'),
  method('dtf', 'DTF', 'dtf-pechat'),
  method('flex', 'Флекс', 'termotransfernaya-pechat'),
];

/** «1–9 шт» для первой ступени, «от 25 шт» — для остальных */
export const tierLabel = (tiers: number[], index: number) =>
  index === 0 ? `1–${tiers[1] - 1} шт` : `от ${tiers[index]} шт`;
