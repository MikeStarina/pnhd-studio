import type { PrintMethod } from '../model/types';

/**
 * Прайс нанесения студии — лист «прайс-лист new» таблицы «Прайслист нанесений» (декабрь 2026).
 * Один источник цен для блока цен сайта, конструктора, расчёта заявки на сервере и цен в каталоге.
 * Цена — за один принт (одну сторону одного изделия). Формат подбирается автоматически:
 * самый маленький, в который принт помещается (можно повернуть).
 */
export type PrintFormat = 'Mini' | 'A6' | 'A5' | 'A4' | 'A3' | 'A3+';

export interface FormatPrice {
  name: PrintFormat;
  /** Размер формата в сантиметрах. */
  w: number;
  h: number;
  /** Цены по ступеням тиража (индекс — как в `tiers`): на белой ткани и на цветной. */
  white: number[];
  colored: number[];
}

export interface PriceList {
  /** От скольких вещей с одинаковым принтом (model/printRun.ts) действует каждая ступень цены. */
  tiers: number[];
  /** Форматы по возрастанию. */
  formats: FormatPrice[];
}

/** Методы прайса: конструктор печатает DTF и DTG, флекс есть только в блоке цен сайта. */
export type PriceMethodId = PrintMethod | 'flex';

/** Размеры листов печати производства, см. Прайс их не называет: одни и те же для всех методов. */
export const PRINT_SIZES: Record<PrintFormat, [w: number, h: number]> = {
  Mini: [8, 8],
  A6: [10, 15],
  A5: [15, 20],
  A4: [20, 30],
  A3: [30, 42],
  'A3+': [40, 45],
};

/** «От N шт дополнительная скидка 10%» — последняя ступень: цена предыдущей минус 10 %. */
const bulk = (prices: number[]) => [...prices, Math.round(prices[prices.length - 1] * 0.9)];

/** Цена не зависит от цвета ткани. */
const anyFabric = (name: PrintFormat, prices: number[]): FormatPrice => ({
  name, w: PRINT_SIZES[name][0], h: PRINT_SIZES[name][1], white: bulk(prices), colored: bulk(prices),
});
/** DTG: «на белом/светлом» и «на цветном». */
const byFabric = (name: PrintFormat, white: number[], colored: number[]): FormatPrice => ({
  name, w: PRINT_SIZES[name][0], h: PRINT_SIZES[name][1], white: bulk(white), colored: bulk(colored),
});

export const PRICE_LISTS: Record<PriceMethodId, PriceList> = {
  dtf: {
    tiers: [1, 10, 25, 50, 80, 120],
    formats: [
      anyFabric('Mini', [400, 300, 250, 200, 180]),
      anyFabric('A6', [450, 350, 300, 250, 220]),
      anyFabric('A5', [550, 450, 400, 350, 300]),
      anyFabric('A4', [750, 650, 600, 500, 450]),
      anyFabric('A3', [900, 800, 750, 700, 650]),
      anyFabric('A3+', [1100, 1000, 950, 900, 800]),
    ],
  },
  dtg: {
    tiers: [1, 10, 25, 50, 80, 120],
    formats: [
      byFabric('A6', [450, 400, 300, 250, 220], [550, 500, 400, 350, 280]),
      byFabric('A5', [550, 500, 400, 350, 280], [700, 650, 550, 500, 350]),
      byFabric('A4', [700, 650, 550, 500, 400], [850, 800, 700, 650, 550]),
      byFabric('A3', [850, 800, 700, 650, 550], [1000, 950, 850, 800, 700]),
      byFabric('A3+', [950, 900, 850, 750, 650], [1150, 1100, 1000, 950, 850]),
    ],
  },
  flex: {
    tiers: [1, 10, 25, 50, 80],
    formats: [
      anyFabric('Mini', [450, 400, 350, 300]),
      anyFabric('A6', [600, 500, 450, 400]),
      anyFabric('A5', [750, 600, 550, 500]),
      anyFabric('A4', [1000, 850, 750, 700]),
      anyFabric('A3', [1200, 1000, 850, 800]),
      anyFabric('A3+', [1400, 1200, 1000, 900]),
    ],
  },
};

export const priceListFor = (method: PrintMethod): PriceList => PRICE_LISTS[method];

/** DTF плёнкой в метрах: цена метра по длине заказа, от 100 м — ещё минус 10 %. */
export const DTF_METER = {
  steps: [
    { upTo: 20, price: 2200 },
    { upTo: 50, price: 1500 },
    { upTo: Infinity, price: 900 },
  ],
  bulkFrom: 100,
};

/**
 * Цена «на белом» — только для белой ткани: все каналы цвета не ниже порога.
 * Светлые цветные (молочный, розовый, серый) считаются по цене «на цветном».
 */
export const WHITE_MIN_CHANNEL = 240;

export const METHOD_INFO: Record<PrintMethod, { title: string; hint: string }> = {
  dtf: {
    title: 'DTF — плёнка',
    hint: 'Яркие насыщенные цвета на любом цвете ткани. Чёткие контуры и мелкие детали.',
  },
  dtg: {
    title: 'DTG — прямая печать',
    hint: 'Мягкий принт, лучше всего на белом и светлом хлопке. Фотографии и градиенты.',
  },
};
