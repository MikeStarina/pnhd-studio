import React from 'react';
import type { Garment, SizeChart } from '../size-charts';
import styles from './size-chart.module.css';

export { default as SizeScheme } from './size-scheme';

export const garmentNames: Record<Garment, { one: string; many: string }> = {
  tshirt: { one: 'Футболка', many: 'Футболки' },
  hoodie: { one: 'Худи', many: 'Худи' },
};

const cm = (value: number) => value.toLocaleString('ru-RU');

/** Замеры модели: размеры по столбцам, длина и ширина строками; на узком экране таблица листается вбок. */
const SizeTable: React.FC<{ chart: SizeChart; caption: string }> = ({ chart, caption }) => (
  <div className={styles.scroll}>
    <table className={styles.table}>
      <caption className="visually-hidden">{caption}, сантиметры</caption>
      <thead>
        <tr>
          <th scope="col" className={styles.corner}>
            см
          </th>
          {chart.sizes.map((size) => (
            <th key={size} scope="col" className={styles.size}>
              {size}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row" className={styles.measure}>
            <span className={styles.letter}>A</span>
            <span className={styles.measureName}>Длина</span>
          </th>
          {chart.length.map((value, index) => (
            <td key={chart.sizes[index]}>{cm(value)}</td>
          ))}
        </tr>
        <tr>
          <th scope="row" className={styles.measure}>
            <span className={styles.letter}>B</span>
            <span className={styles.measureName}>Ширина</span>
          </th>
          {chart.width.map((value, index) => (
            <td key={chart.sizes[index]}>{cm(value)}</td>
          ))}
        </tr>
      </tbody>
    </table>
  </div>
);

export default SizeTable;
