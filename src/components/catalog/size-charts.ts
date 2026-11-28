import { IProduct } from '@/app/utils/types';

export type Garment = 'tshirt' | 'hoodie';

/** Замеры модели в сантиметрах, вещь лежит ровно: A — длина, B — ширина по груди. Порядок — как у размеров. */
export type SizeChart = {
  garment: Garment;
  model: string;
  sizes: readonly string[];
  length: readonly number[];
  width: readonly number[];
};

type Entry = SizeChart & { match: RegExp };

// Названия моделей — как в каталоге. Цифры — с картинок прежней страницы /size_chart, где модели назывались иначе:
// нынешний OVERSIZE там был «Classic», нынешний SUPER OVERSIZE (один размер) — «Oversize».
// Размеры пишем как на всём сайте (normalizeSizeKey): XXL, XXXL. Таблицу худи вернём с актуальными обмерами.
const charts: readonly Entry[] = [
  {
    garment: 'tshirt',
    model: 'SUPER OVERSIZE',
    match: /\bSUPER[\s-]*OVERSIZE\b/i,
    sizes: ['One size'],
    length: [80],
    width: [67.5],
  },
  {
    garment: 'tshirt',
    model: 'OVERSIZE',
    match: /\bOVERSIZE\b/i,
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
    length: [69.5, 71.5, 73, 74.5, 76, 77.5, 79],
    width: [50, 52, 54, 56, 58, 60, 62],
  },
  {
    garment: 'tshirt',
    model: 'FREEFIT',
    match: /\bFREEFIT\b/i,
    sizes: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
    length: [66, 70, 73, 76, 80, 84, 86, 88],
    width: [52, 55, 57, 61, 65, 69, 71, 73],
  },
  {
    garment: 'tshirt',
    model: 'BASIC STANDART',
    match: /\bSTANDART\b/i,
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
    length: [68, 70, 72, 74, 76, 78, 80],
    width: [48, 50, 52, 54, 56, 58, 60],
  },
  {
    garment: 'tshirt',
    model: 'PROMO',
    match: /\bPROMO\b/i,
    sizes: ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
    length: [70, 72, 74, 76, 78, 80],
    width: [50, 52, 54, 56, 58, 60],
  },
  {
    garment: 'tshirt',
    model: 'GILDAN HAMMER',
    match: /\bGILDAN\b/i,
    sizes: ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
    length: [70, 72, 74, 76, 78, 80],
    width: [50, 52, 54, 56, 58, 60],
  },
];

// На странице: сначала модели каталога, потом остальные
const pageOrder = ['OVERSIZE', 'FREEFIT', 'SUPER OVERSIZE', 'BASIC STANDART', 'PROMO', 'GILDAN HAMMER'];

export const sizeCharts: readonly SizeChart[] = pageOrder.flatMap((model) => charts.filter((chart) => chart.model === model));

/** Таблица модели по названию товара. REGULAR и прочие модели без своей таблицы дают null: ссылка ведёт на /size_chart. */
export const sizeChartFor = (product: Pick<IProduct, 'type' | 'name'>): SizeChart | null => {
  const found = charts.find(({ garment, match }) => garment === product.type && match.test(product.name));
  return found ? { garment: found.garment, model: found.model, sizes: found.sizes, length: found.length, width: found.width } : null;
};
