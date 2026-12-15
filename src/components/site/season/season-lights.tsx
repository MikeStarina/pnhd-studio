import React from 'react';
import styles from './season-lights.module.css';

const bulbs = Array.from({ length: 24 }, (_, i) => i);

/** Новогодние огоньки по нижнему краю шапки: лампочки в цветах бренда загораются слева направо и мигают по очереди.
 * Родитель задаёт position */
const SeasonLights: React.FC = () => (
  <span className={styles.lights} data-seasonal aria-hidden="true">
    {bulbs.map((i) => (
      <span key={i} className={styles.bulb} style={{ '--i': i } as React.CSSProperties} />
    ))}
  </span>
);

export default SeasonLights;
