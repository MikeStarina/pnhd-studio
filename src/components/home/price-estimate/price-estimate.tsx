import React from 'react';
import Section from '../section/section';
import PriceTable from './price-table';
import PriceForm, { type LeadSource } from './price-form';
import { priceMethods } from './prices';
import styles from './price-estimate.module.css';

/**
 * source — метка формы для Метрики, когда блок стоит не на главной.
 * methodSlug — страница метода: таблица открывается на его вкладке; если у метода нет своих цен
 * (шелкография), таблицы нет, а слева — пояснение, что цену считает менеджер.
 */
const PriceEstimate: React.FC<{ source?: LeadSource; methodSlug?: string }> = ({ source, methodSlug }) => {
  const hasOwnPrices = !methodSlug || priceMethods.some((item) => item.slug === methodSlug);

  return (
    <Section tone="white" id="price" labelledBy="price-title">
      <div className={styles.shell} data-reveal>
        <div className={styles.prices}>
          <h2 id="price-title" className={styles.title}>
            {hasOwnPrices ? 'Цены на печать' : 'Цена на шелкографию'}
          </h2>
          {hasOwnPrices ? (
            <PriceTable initialSlug={methodSlug} />
          ) : (
            <p className={styles.lead}>
              Цена шелкографии зависит от&nbsp;тиража и&nbsp;числа цветов в&nbsp;макете. Оставь заявку&nbsp;— менеджер посчитает
              стоимость под&nbsp;твой заказ.
            </p>
          )}
        </div>
        <PriceForm source={source} />
      </div>
    </Section>
  );
};

export default PriceEstimate;
