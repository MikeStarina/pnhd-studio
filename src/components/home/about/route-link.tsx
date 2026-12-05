'use client';
import React from 'react';
import { siteContacts, studioRouteHref } from '@/components/site/contacts';
import { Icon } from '@/features/constructor/ui/icons';
import styles from './about.module.css';

const { lat, lon } = siteContacts.coords;
// Запасной путь, если Навигатора нет, — studioRouteHref: маршрут в Яндекс Картах.
const naviHref = `yandexnavi://build_route_on_map?lat_to=${lat}&lon_to=${lon}`;

/**
 * «Проложить маршрут» — только на телефоне: открывает Яндекс Навигатор с маршрутом до студии.
 * Если приложение не открылось (страница осталась видимой), через секунду ведёт в Яндекс Карты.
 */
const RouteLink: React.FC = () => {
  const open = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const fallback = window.setTimeout(() => {
      if (!document.hidden) window.location.href = studioRouteHref;
    }, 1000);
    document.addEventListener('visibilitychange', () => window.clearTimeout(fallback), { once: true });
    window.location.href = naviHref;
  };

  return (
    <a href={studioRouteHref} className={styles.route} onClick={open}>
      Проложить маршрут&nbsp;<Icon name="arrowRight" size="1.25em" stroke={2} />
    </a>
  );
};

export default RouteLink;
