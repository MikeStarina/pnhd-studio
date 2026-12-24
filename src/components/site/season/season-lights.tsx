import React from 'react';
import styles from './season-lights.module.css';

const bulbs = Array.from({ length: 24 }, (_, i) => i);

/** Новогодние огоньки по нижнему краю шапки: лампочки в цветах бренда загораются слева направо и мигают по очереди.
 * Два ряда лежат друг на друге: в одном видны салатовые лампочки, в другом синие. Мигает ряд целиком, поэтому браузер
 * держит два слоя, а не слой на каждую лампочку. Родитель задаёт position */
const SeasonLights: React.FC = () => (
  <span className={styles.lights} data-seasonal aria-hidden="true">
    {[0, 1].map((row) => (
      <span key={row} className={styles.row}>
        {bulbs.map((i) => (
          <span key={i} className={styles.bulb} style={{ '--i': i } as React.CSSProperties} />
        ))}
      </span>
    ))}
  </span>
);

export default SeasonLights;
