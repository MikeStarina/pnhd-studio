import React from 'react';
import Link from 'next/link';
import { Icon } from '@/features/constructor/ui/icons';
import styles from './landing-cards.module.css';

/** Обзор посадочных страниц раздела: по карточке-ссылке на каждую */
const LandingCards: React.FC<{ links: { href: string; label: string }[] }> = ({ links }) => (
  <ul className={styles.cards} data-reveal-group>
    {links.map((link) => (
      <li key={link.href}>
        <Link href={link.href} className={styles.card}>
          <span className={styles.cardTitle}>{link.label}</span>
          <span className={styles.cardArrow} aria-hidden="true">
            <Icon name="arrowRight" size={20} stroke={2} />
          </span>
        </Link>
      </li>
    ))}
  </ul>
);

export default LandingCards;
