import type { GarmentType } from '../model/types';

/** Промокод в том виде, в каком его отдаёт бэкенд каталога (POST api.pnhd.ru/api/promocodes/). */
export interface Promocode {
  name: string;
  mechanic: string;
  discount_ratio: number;
  discounted_item: string;
}

/**
 * Множитель цены изделия со своим принтом: промокод действует на весь чек, как и на товары каталога.
 * 'freeShipping' цену не меняет; промокод на конкретный тип изделия — только на этот тип.
 */
export const designPromoRatio = (promo: Promocode, type: GarmentType): number => {
  const covers = !promo.discounted_item || promo.discounted_item === 'all' || promo.discounted_item === type;
  const valid = promo.discount_ratio > 0 && promo.discount_ratio <= 1;
  return promo.name && promo.mechanic !== 'freeShipping' && covers && valid ? promo.discount_ratio : 1;
};

/** Сумма изделия со своим принтом по промокоду — одна формула для оформления и для сервера. */
export const designPromoTotal = (total: number, promo: Promocode, type: GarmentType): number =>
  Math.round(total * designPromoRatio(promo, type));
