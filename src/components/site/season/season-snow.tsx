import React from 'react';
import styles from './season-snow.module.css';

/** Положение, размер и задержка каждой звезды — в процентах и долях цикла, чтобы «снег» не шёл рядами */
const flakes = [
  { x: 6, size: 14, delay: 0, slow: false },
  { x: 18, size: 9, delay: 0.55, slow: true },
  { x: 29, size: 18, delay: 0.25, slow: false },
  { x: 41, size: 8, delay: 0.8, slow: true },
  { x: 52, size: 12, delay: 0.4, slow: false },
  { x: 63, size: 20, delay: 0.7, slow: true },
  { x: 74, size: 10, delay: 0.1, slow: false },
  { x: 85, size: 15, delay: 0.6, slow: true },
  { x: 94, size: 9, delay: 0.35, slow: false },
];

/**
 * Новогодний «снег» из звёзд-«иголок» бренда: медленно падают и поворачиваются за содержимым тёмного блока.
 * Слой под содержимым (z-index −1): родитель задаёт position и isolation: isolate.
 */
const SeasonSnow: React.FC = () => (
  <span className={styles.snow} data-seasonal aria-hidden="true">
    {flakes.map((flake) => (
      <svg
        key={flake.x}
        className={styles.flake}
        data-slow={flake.slow || undefined}
        viewBox="0 0 622 598"
        fill="none"
        style={{ '--x': `${flake.x}%`, '--size': `${flake.size}px`, '--delay': flake.delay } as React.CSSProperties}
      >
        <path
          d="M314.669 287.189L268.508 597.158M314.669 287.189L521.669 455.606M314.669 287.189L621.236 210.73M314.669 287.189L479.441 107.407M314.669 287.189L360.623 0.158203M314.669 287.189L92.1443 103.481M314.669 287.189L0.236328 363.648M314.669 287.189L145.964 478.543"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    ))}
  </span>
);

export default SeasonSnow;
