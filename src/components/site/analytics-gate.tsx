'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ANALYTICS_OFF_KEY, METRIKA_ID, analyticsQuietPath } from './analytics';

/**
 * Глушит уже загруженный счётчик Метрики в кабинете и админке и включает его обратно на сайте.
 * Нужен для входа с сайта без перезагрузки: при прямом заходе загрузчики в layout счётчик не подключают вовсе.
 * Отказ посетителя от аналитики не снимает.
 */
const AnalyticsGate = () => {
  const pathname = usePathname() ?? '';
  useEffect(() => {
    let refused = false;
    try {
      refused = localStorage.getItem(ANALYTICS_OFF_KEY) === '1';
    } catch {
      // хранилище недоступно — отказ запомнить негде
    }
    (window as unknown as Record<string, boolean>)[`disableYaCounter${METRIKA_ID}`] =
      refused || analyticsQuietPath(pathname);
  }, [pathname]);
  return null;
};

export default AnalyticsGate;
