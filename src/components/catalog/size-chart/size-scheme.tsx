import React from 'react';
import type { Garment } from '../size-charts';
import styles from './size-chart.module.css';

type Point = readonly [number, number];
type Scheme = {
  width: number;
  height: number;
  /** Длина по центру: от нижнего края воротника (у худи — от горловины) до низа */
  length: readonly [Point, Point];
  /** Ширина по груди: от бокового шва до бокового шва под проймой */
  chest: readonly [Point, Point];
};

// Силуэты — обводка рисунков прежней страницы /size_chart (public/size-chart/*.svg), координаты — в пикселях тех рисунков.
// Линии рисунка утолщены до 4 px — линии замеров той же толщины в тех же единицах, поэтому стыкуются на любом размере
const schemes: Record<Garment, Scheme> = {
  tshirt: {
    width: 815,
    height: 815,
    length: [
      [407, 128.5],
      [407, 808],
    ],
    chest: [
      [184.5, 330],
      [628.5, 330],
    ],
  },
  hoodie: {
    width: 793,
    height: 790,
    length: [
      [397, 161],
      [397, 785],
    ],
    chest: [
      [207.5, 345],
      [584.5, 345],
    ],
  },
};

const files: Record<Garment, string> = { tshirt: '/size-chart/tee.svg', hoodie: '/size-chart/hoodie.svg' };

/**
 * Схема изделия: силуэт — маской из SVG-файла (крашется токеном), поверх — линии замеров A и B без засечек:
 * концы упираются в швы и строчки. Буквы — в тех же кружках, что в таблице.
 */
const SizeScheme: React.FC<{ garment: Garment }> = ({ garment }) => {
  const { width, height, length, chest } = schemes[garment];
  const [[ax, ay1], [, ay2]] = length;
  const [[bx1, by], [bx2]] = chest;
  return (
    <div
      className={styles.scheme}
      style={{ aspectRatio: `${width} / ${height}`, ['--scheme' as string]: `url(${files[garment]})` }}
      role="img"
      aria-label="Схема замеров: A — длина, B — ширина по груди"
    >
      <span className={styles.drawing} />
      <svg className={styles.measures} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <path className={styles.measureLine} d={`M${ax} ${ay1} V${ay2} M${bx1} ${by} H${bx2}`} />
        {[
          { letter: 'A', x: ax, y: by + (ay2 - by) * 0.4 },
          { letter: 'B', x: bx1 + (bx2 - bx1) * 0.25, y: by },
        ].map(({ letter, x, y }) => (
          <g key={letter} transform={`translate(${x} ${y})`}>
            <circle className={styles.badge} r="30" />
            <text className={styles.badgeText} textAnchor="middle" dominantBaseline="central">
              {letter}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

export default SizeScheme;
