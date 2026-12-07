'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { METRIKA_ID, analyticsQuietPath } from './analytics';

const FLAG = `disableYaCounter${METRIKA_ID}`;

/**
 * Аналитика на границе кабинета. В кабинете глушит уже загруженный счётчик Метрики (вошли с сайта без перезагрузки),
 * на сайте — снимает свою заглушку и запускает загрузчики из layout, если страница открылась с адреса кабинета
 * и они ещё не сработали. Флаг, поставленный отказом посетителя (CookieNotice), не трогает.
 */
const AnalyticsGate = () => {
  const pathname = usePathname() ?? '';
  const muted = useRef(false);
  useEffect(() => {
    const flags = window as unknown as Record<string, boolean | undefined>;
    if (analyticsQuietPath(pathname)) {
      if (!flags[FLAG]) {
        flags[FLAG] = true;
        muted.current = true;
      }
      return;
    }
    if (muted.current) {
      if (!window.__analyticsRefused) flags[FLAG] = false;
      muted.current = false;
    }
    window.__analyticsLoaders?.forEach((load) => load());
  }, [pathname]);
  return null;
};

export default AnalyticsGate;
