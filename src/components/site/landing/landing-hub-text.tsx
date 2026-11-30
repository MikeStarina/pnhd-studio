import React from 'react';
import Link from 'next/link';
import { typeset } from '@/components/site/typograph';
import styles from './landing.module.css';

/** Ссылка на дочернюю страницу внутри вводного текста хаба */
export const HubLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <Link href={href} className={styles.hubLink}>
    {children}
  </Link>
);

/** Вводный текст хаба под заголовком: абзацы с ссылками на дочерние страницы; неразрывные пробелы — типографом */
const LandingHubText: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className={styles.hubText}>{typeset(children)}</div>;

export default LandingHubText;
