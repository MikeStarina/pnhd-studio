import React from 'react';
import Link from 'next/link';
import Section from '@/components/home/section/section';
import styles from './landing.module.css';

/** Последняя секция посадочной: заголовок и ссылки на соседние страницы контурными «таблетками» */
const LandingLinks: React.FC<{ id: string; title: React.ReactNode; links: { href: string; label: string }[] }> = ({ id, title, links }) => (
  <Section tone="white" labelledBy={id}>
    <h2 id={id} className={styles.moreTitle}>
      {title}
    </h2>
    <ul className={styles.more}>
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href} className={styles.moreLink}>
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  </Section>
);

export default LandingLinks;
