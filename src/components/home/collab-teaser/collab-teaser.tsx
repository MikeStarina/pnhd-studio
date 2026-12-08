import React from 'react';
import Image from 'next/image';
import type { PromoBarSetting } from '@/app/utils/promo-bar';
import { collabHref, findCollab } from '@/components/collab/collabs';
import { collabMono } from '@/components/collab/collab-font';
import { tornEdge } from '@/components/collab/torn-edge';
import Section from '../section/section';
import MoreLink from '../more-link/more-link';
import styles from './collab-teaser.module.css';

/** Блок главной о текущей коллаборации: лист бумаги партнёра с его логотипом и знаком, переход на страницу коллаба. Показывается, когда в админке выбран коллаб и включена карточка на главной */
const CollabTeaser: React.FC<{ setting: PromoBarSetting | null }> = ({ setting }) => {
  const collab = setting?.kind === 'collab' && setting.showHomeCard ? findCollab(setting.collabSlug) : undefined;
  if (!collab) return null;
  const { lockup, badge } = collab.art;
  return (
    <Section tone="white" labelledBy="collab-teaser-title">
      <div className={`${styles.card} ${collabMono.variable}`} data-collab={collab.theme} style={{ clipPath: tornEdge(11) }} data-reveal>
        <div className={styles.text}>
          <h2 id="collab-teaser-title" className={styles.title}>
            <Image src={lockup.src} width={lockup.width} height={lockup.height} alt={lockup.alt} className={styles.lockup} />
            <span className={styles.headline}>{collab.headline}</span>
          </h2>
          <p className={styles.tag}>{collab.tag}</p>
          <p className={styles.lead}>{collab.lead}</p>
          <MoreLink href={collabHref(collab)} size="l">
            Смотреть капсулу
          </MoreLink>
        </div>
        <Image src={badge.src} width={badge.width} height={badge.height} alt="" aria-hidden="true" className={styles.badge} sizes="(max-width: 767px) 40vw, 280px" />
      </div>
    </Section>
  );
};

export default CollabTeaser;
