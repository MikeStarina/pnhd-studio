import React from 'react';
import dynamic from 'next/dynamic';
import { siteContacts } from '../contacts';
import { studioMapsHref } from '../links';
import styles from './studio-map.module.css';

// Карта грузится только в браузере; пока её нет или она не загрузилась, видна подложка с адресом
const YandexMap = dynamic(() => import('./yandex-map'), { ssr: false });

/** Карта студии с кнопкой «Открыть в Картах». Заполняет родителя: размер, скругление и фон задаёт обёртка с position: relative. */
const StudioMap: React.FC = () => (
  <div className={styles.root}>
    <div className={styles.fallback}>
      <p>{siteContacts.address}</p>
    </div>
    <YandexMap />
    <a href={studioMapsHref} className={styles.link} target="_blank" rel="noopener noreferrer">
      Открыть в&nbsp;Картах
    </a>
  </div>
);

export default StudioMap;
