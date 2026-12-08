import React from 'react';
import { barCollab, collabHref } from '@/components/collab/collabs';
import Section from '../section/section';
import MoreLink from '../more-link/more-link';
import styles from './collab-teaser.module.css';

/** Блок главной о текущей коллаборации: салатовая карточка с названием и переходом на её страницу. Нет коллаба — нет блока */
const CollabTeaser: React.FC = () => {
  if (!barCollab) return null;
  return (
    <Section tone="white" labelledBy="collab-teaser-title">
      <div className={styles.card} data-reveal>
        <div className={styles.text}>
          <p className={styles.badge}>{barCollab.bar.badge}</p>
          <h2 id="collab-teaser-title" className={styles.title}>
            {barCollab.title}
          </h2>
          <p className={styles.lead}>{barCollab.lead}</p>
        </div>
        <MoreLink href={collabHref(barCollab)} size="l" onLime>
          Смотреть капсулу
        </MoreLink>
        {/* eslint-disable-next-line @next/next/no-img-element -- декоративный знак бренда, не фото */}
        <img className={styles.mark} src="/brand/asterisk.svg" alt="" aria-hidden="true" />
      </div>
    </Section>
  );
};

export default CollabTeaser;
