import { PRICE_LISTS, PRINT_SIZES, type FormatPrice, type PriceMethodId, type PrintFormat } from '@/features/constructor/config/pricing';

/** Цены блока «Цены на печать» — из прайса студии (`config/pricing.ts`), того же, по которому считают конструктор и заявка. */
export type PriceFormat = FormatPrice & { label: string };

export type PriceMethod = {
  id: PriceMethodId | 'embroidery';
  name: string;
  slug: string;
  /** Цена зависит от цвета ткани (DTG) */
  byFabric: boolean;
  tiers: number[];
  formats: PriceFormat[];
  /** Своя оговорка вместо общей «тираж считается по всем вещам с одинаковым принтом» */
  note?: string;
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
  method('dtf', 'DTF', 'dtf-pechat'),
  method('dtg', 'DTG', 'pryamaya-dtg-pechat'),
  method('flex', 'Термотрансфер', 'termotransfernaya-pechat'),
  // Вышивки нет в прайсе студии и в конструкторе: цены прежнего сайта, одна цена на любой тираж от 20 шт
  {
    id: 'embroidery',
    name: 'Вышивка',
    slug: 'vishivka',
    byFabric: false,
    tiers: [20],
    note: 'Тираж — от 20 штук, цена не зависит от тиража.',
    formats: (
      [
        ['A6', 900],
        ['A5', 1100],
        ['A4', 1600],
        ['A3', 2100],
      ] as const
    ).map(([name, price]) => ({
      name,
      w: PRINT_SIZES[name][0],
      h: PRINT_SIZES[name][1],
      white: [price],
      colored: [price],
      label: LABEL[name],
    })),
  },
];

/** «1–9 шт» для первой ступени с одной штуки, «от 25 шт» — для остальных */
export const tierLabel = (tiers: number[], index: number) =>
  index === 0 && tiers[0] === 1 && tiers.length > 1 ? `1–${tiers[1] - 1} шт` : `от ${tiers[index]} шт`;
