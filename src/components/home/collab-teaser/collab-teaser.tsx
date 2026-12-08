import React from 'react';
import Image from 'next/image';
import { barCollab, collabHref } from '@/components/collab/collabs';
import { collabMono } from '@/components/collab/collab-font';
import { tornEdge } from '@/components/collab/torn-edge';
import Section from '../section/section';
import MoreLink from '../more-link/more-link';
import styles from './collab-teaser.module.css';

/** Блок главной о текущей коллаборации: лист бумаги партнёра с его логотипом и знаком, переход на страницу коллаба. Нет коллаба — нет блока */
const CollabTeaser: React.FC = () => {
  if (!barCollab) return null;
  const { lockup, badge } = barCollab.art;
  return (
    <Section tone="white" labelledBy="collab-teaser-title">
      <div className={`${styles.card} ${collabMono.variable}`} data-collab={barCollab.theme} style={{ clipPath: tornEdge(11) }} data-reveal>
        <div className={styles.text}>
          <h2 id="collab-teaser-title" className={styles.title}>
            <Image src={lockup.src} width={lockup.width} height={lockup.height} alt={lockup.alt} className={styles.lockup} />
            <span className={styles.headline}>{barCollab.headline}</span>
          </h2>
          <p className={styles.tag}>{barCollab.tag}</p>
          <p className={styles.lead}>{barCollab.lead}</p>
          <MoreLink href={collabHref(barCollab)} size="l">
            Смотреть капсулу
          </MoreLink>
        </div>
        <Image src={badge.src} width={badge.width} height={badge.height} alt="" aria-hidden="true" className={styles.badge} sizes="(max-width: 767px) 40vw, 280px" />
      </div>
    </Section>
  );
};

export default CollabTeaser;
