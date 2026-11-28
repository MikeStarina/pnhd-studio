import React from 'react';
import Section from '../section/section';
import PriceTable from './price-table';
import PriceForm, { type LeadSource } from './price-form';
import styles from './price-estimate.module.css';

/** source — метка формы для Метрики, когда блок стоит не на главной */
const PriceEstimate: React.FC<{ source?: LeadSource }> = ({ source }) => (
  <Section tone="white" id="price" labelledBy="price-title">
    <div className={styles.shell} data-reveal>
      <div className={styles.prices}>
        <h2 id="price-title" className={styles.title}>
          Цены на&nbsp;печать
        </h2>
        <PriceTable />
      </div>
      <PriceForm source={source} />
    </div>
  </Section>
);

export default PriceEstimate;
