'use client';
import React, { useEffect } from 'react';
import { useAppSelector, useAppDispatch } from '@/redux/redux-hooks';
import { actions as cartActions } from '@/redux/cart-slice/cart.slice';
import { ACQUIRE_RATIO } from '@/app/utils/constants';
import { Icon } from '@/features/constructor/ui/icons';
import { useCdek } from '../delivery-data/use-cdek';
import DeliveryMap from '../delivery-map/delivery-map';
import form from '../form/form.module.css';

/** Пункты выдачи выбранного города: список (доступен с клавиатуры) и карта; цена доставки — в итог заказа. */
const ShippingPoints: React.FC<{ error?: string }> = ({ error }) => {
  const dispatch = useAppDispatch();
  const { deliveryParams } = useAppSelector((store) => store.cart);
  const cityTo = deliveryParams.validCityTo!;
  const { points, price, noPoints } = useCdek();

  useEffect(() => {
    if (price.data) dispatch(cartActions.setDeliveryPrice(Math.round(price.data.total_sum / ACQUIRE_RATIO)));
  }, [price.data, dispatch]);

  const selected = deliveryParams.validDeliveryPoint?.uuid ?? '';

  if (points.isLoading) return <p className={form.status}>Загружаем пункты выдачи…</p>;
  if (noPoints || !points.data) {
    return (
      <p className={form.status} role="alert">
        <span>
          {points.isError ? 'Не\u00a0удалось загрузить пункты выдачи.' : 'В\u00a0этом городе нет пунктов СДЭК.'}{' '}
          Оформи заказ&nbsp;— менеджер подберёт, как доставить.{' '}
          {points.isError && (
            <button type="button" className={form.retry} onClick={() => points.refetch()}>
              Повторить
            </button>
          )}
          {error && <span className={form.error}>{error}</span>}
        </span>
      </p>
    );
  }

  return (
    <div className={form.appear}>
      <div className={form.field}>
        <label htmlFor="checkout-point" className={form.label}>
          Пункт выдачи
        </label>
        <div className={form.selectWrap}>
          <select
            id="checkout-point"
            className={`${form.input} ${form.select}`}
            value={selected}
            onChange={(event) => {
              const point = points.data!.find((item) => item.uuid === event.target.value);
              if (point) dispatch(cartActions.setValidDeliveryPoint(point));
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'checkout-point-error' : undefined}
          >
            <option value="" disabled>
              {`Выбери из\u00a0${points.data.length} в\u00a0списке или\u00a0на\u00a0карте`}
            </option>
            {points.data.map((point) => (
              <option key={point.uuid} value={point.uuid}>
                {point.name}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" size={20} className={form.selectIcon} />
        </div>
        {error && (
          <p id="checkout-point-error" className={form.error}>
            {error}
          </p>
        )}
      </div>
      {price.isError && (
        <p className={form.status} role="alert">
          <span>
            СДЭК не&nbsp;посчитал цену. Оформи заказ&nbsp;— доставку рассчитает менеджер.{' '}
            <button type="button" className={form.retry} onClick={() => price.refetch()}>
              Повторить
            </button>
          </span>
        </p>
      )}
      <DeliveryMap key={cityTo.code} points={points.data} />
    </div>
  );
};

export default ShippingPoints;
