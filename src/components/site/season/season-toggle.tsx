'use client';
import React, { useSyncExternalStore } from 'react';
import { SEASON, SEASON_OFF_KEY } from './season';
import styles from './season-toggle.module.css';

/** Включено ли оформление — по метке на <html>, которую скрипт ставит до первой отрисовки; кнопки в шапке и в меню видят одно и то же */
const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-season'] });
  return () => observer.disconnect();
};
const isOn = () => document.documentElement.hasAttribute('data-season');

const toggle = () => {
  const next = !isOn();
  if (next) document.documentElement.setAttribute('data-season', SEASON);
  else document.documentElement.removeAttribute('data-season');
  try {
    if (next) localStorage.removeItem(SEASON_OFF_KEY);
    else localStorage.setItem(SEASON_OFF_KEY, '1');
  } catch {
    // Без хранилища выбор живёт до перезагрузки страницы
  }
};

/**
 * Кнопка новогоднего оформления. Видна, только пока открыто окно сезона (CSS).
 * icon — круглая кнопка в шапке (от 400 px); menu — строка в меню-бургере (до 399 px, где в шапке нет места).
 * Цвет и поворот звезды — от метки на <html>, а не от состояния React: так кнопка верна с первого кадра.
 */
const SeasonToggle: React.FC<{ variant: 'icon' | 'menu' }> = ({ variant }) => {
  const on = useSyncExternalStore(subscribe, isOn, () => true);

  return (
    <button
      type="button"
      className={variant === 'icon' ? styles.toggle : styles.menuToggle}
      aria-pressed={on}
      aria-label={variant === 'icon' ? 'Новогоднее оформление' : undefined}
      title={variant === 'icon' ? (on ? 'Выключить новогоднее оформление' : 'Включить новогоднее оформление') : undefined}
      onClick={toggle}
    >
      {/* Звезда из линий-«иголок» бренда, как в углах секций */}
      <svg className={styles.star} viewBox="0 0 622 598" fill="none" aria-hidden="true" focusable="false">
        <path
          d="M314.669 287.189L268.508 597.158M314.669 287.189L521.669 455.606M314.669 287.189L621.236 210.73M314.669 287.189L479.441 107.407M314.669 287.189L360.623 0.158203M314.669 287.189L92.1443 103.481M314.669 287.189L0.236328 363.648M314.669 287.189L145.964 478.543"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {variant === 'menu' && 'Новогоднее оформление'}
    </button>
  );
};

export default SeasonToggle;
