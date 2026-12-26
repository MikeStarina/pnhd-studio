import { useGetCdekCitiesDataQuery, useGetCdekDeliveryPriceQuery, useGetCdekPointsQuery } from '@/api/api';
import { cartSummaryFunc, packagesWeightCalcFunc } from '@/app/utils/cart-utils';
import { useAppSelector } from '@/redux/redux-hooks';

/**
 * Города, пункты и цена СДЭК для оформления. noCities, noPoints, noPrice — СДЭК этого не отдал: заказ не держим,
 * недостающее уточнит менеджер. Пока ответа ждём, флаги не подняты.
 */
export const useCdek = () => {
  const { order, isDelivery, deliveryParams } = useAppSelector((store) => store.cart);
  const cityTo = deliveryParams.validCityTo;
  const cities = useGetCdekCitiesDataQuery('', { skip: !isDelivery });
  const points = useGetCdekPointsQuery(cityTo?.code ?? 0, { skip: !isDelivery || !cityTo });
  const price = useGetCdekDeliveryPriceQuery({
    orderWeightArr: packagesWeightCalcFunc(order ?? []),
    cityTo: cityTo!,
    totalPrice: cartSummaryFunc(order ?? []),
  }, { skip: !isDelivery || !cityTo || !order?.length }); // одни изделия из конструктора — доставку рассчитает менеджер
  return {
    cities,
    points,
    price,
    noCities: cities.isError,
    noPoints: points.isError || points.currentData?.length === 0,
    noPrice: cities.isError || price.isError,
  };
};
