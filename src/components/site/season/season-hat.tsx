import React from 'react';
import styles from './season-hat.module.css';

/**
 * Новогодний колпак для фото человека. Рисунок 200×160: низ опушки — по центру ширины на высоте 136.
 * Размер и место задаёт родитель (свойства width, top, left); колпак виден, только пока включён сезон.
 */
const SeasonHat: React.FC<{ className: string }> = ({ className }) => (
  <svg className={`${styles.hat} ${className}`} viewBox="0 0 200 160" fill="none" data-seasonal aria-hidden="true">
    <path
      className={styles.cone}
      d="M24 128C30 74 64 24 120 18C160 14 188 36 194 70C182 62 168 64 160 78C152 94 164 114 176 128Z"
    />
    <path className={styles.fold} d="M120 18C160 14 188 36 194 70C182 62 168 64 160 78C164 52 150 30 120 18Z" />
    <rect className={styles.fur} x="8" y="116" width="184" height="38" rx="19" />
    <circle className={styles.fur} cx="192" cy="72" r="17" />
  </svg>
);

export default SeasonHat;
