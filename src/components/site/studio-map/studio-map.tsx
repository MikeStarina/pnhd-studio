'use client';

import React, { Component, ReactNode, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { siteContacts } from '../contacts';
import styles from './studio-map.module.css';

// Карта (~700 КБ скриптов Яндекса) тянется только когда блок подходит к экрану; пока её нет или она не загрузилась, видна подложка с адресом
const YandexMap = dynamic(() => import('./yandex-map'), { ssr: false });

const mapLink = `https://yandex.ru/maps/?text=${encodeURIComponent(siteContacts.address)}`;

/** Сбой карты (например, не загрузился чанк) не ломает страницу: остаётся подложка с адресом. */
class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Карта студии с кнопкой «Открыть в Картах». Заполняет родителя: размер, скругление и фон задаёт обёртка с position: relative. */
const StudioMap: React.FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return setNear(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: '300px' },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={rootRef} className={styles.root}>
      <div className={styles.fallback}>
        <p>{siteContacts.address}</p>
      </div>
      {near && (
        <MapBoundary>
          <YandexMap />
        </MapBoundary>
      )}
      <a href={mapLink} className={styles.link} target="_blank" rel="noopener noreferrer">
        Открыть в&nbsp;Картах
      </a>
    </div>
  );
};

export default StudioMap;
