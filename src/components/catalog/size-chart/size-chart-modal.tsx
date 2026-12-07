'use client';
import React from 'react';
import Link from 'next/link';
import { Icon } from '@/features/constructor/ui/icons';
import Modal from '../modal/modal';
import type { SizeChart } from '../size-charts';
import SizeTable, { SizeScheme, garmentNames } from './size-chart';
import styles from './size-chart-modal.module.css';

/** Таблица размеров модели в окне — одна для карточки товара и конструктора. */
const SizeChartModal: React.FC<{ chart: SizeChart; open: boolean; onClose: () => void }> = ({ chart, open, onClose }) => {
  const caption = `${garmentNames[chart.garment].one} ${chart.model}`;
  return (
    <Modal open={open} onClose={onClose} labelledBy="size-chart-title">
      <div className={styles.head}>
        <div>
          <h2 id="size-chart-title" className={styles.title}>
            Таблица размеров
          </h2>
          <p className={styles.model}>{caption}</p>
        </div>
        <button type="button" className={styles.close} aria-label="Закрыть таблицу" onClick={onClose}>
          <Icon name="close" size={20} stroke={2} />
        </button>
      </div>
      <div className={styles.body}>
        <div className={styles.table}>
          <SizeTable chart={chart} caption={caption} />
        </div>
        <p className={styles.note}>
          Замеры в&nbsp;сантиметрах, вещь лежит ровно: A&nbsp;— длина по&nbsp;центру, B&nbsp;— ширина по&nbsp;груди от&nbsp;шва
          до&nbsp;шва
        </p>
        <div className={styles.scheme}>
          <SizeScheme garment={chart.garment} />
        </div>
        <Link href="/size_chart" className={styles.all} target="_blank">
          Все таблицы размеров
          <Icon name="arrowUpRight" size="1.25em" stroke={2} />
          <span className="visually-hidden"> (откроется в&nbsp;новой вкладке)</span>
        </Link>
      </div>
    </Modal>
  );
};

export default SizeChartModal;
