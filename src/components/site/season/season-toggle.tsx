'use client';
import React, { useEffect, useState } from 'react';
import { SEASON, SEASON_OFF_KEY } from './season';
import styles from './season-toggle.module.css';

/** Кнопка в шапке: включает и выключает новогоднее оформление. Видна, только пока открыто окно сезона (CSS). */
const SeasonToggle: React.FC = () => {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(document.documentElement.hasAttribute('data-season')), []);

  const toggle = () => {
    const next = !on;
    setOn(next);
    if (next) document.documentElement.setAttribute('data-season', SEASON);
    else document.documentElement.removeAttribute('data-season');
    try {
      if (next) localStorage.removeItem(SEASON_OFF_KEY);
      else localStorage.setItem(SEASON_OFF_KEY, '1');
    } catch {
      // Без хранилища выбор живёт до перезагрузки страницы
    }
  };

  return (
    <button
      type="button"
      className={styles.toggle}
      aria-pressed={on}
      aria-label="Новогоднее оформление"
      title={on ? 'Выключить новогоднее оформление' : 'Включить новогоднее оформление'}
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
    </button>
  );
};

export default SeasonToggle;
