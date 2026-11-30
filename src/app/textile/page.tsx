import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO } from '@/app/constants';
import { textileOptions } from '@/app/utils/textile-options-data';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import LandingCards from '@/components/site/landing/landing-cards';
import { ogImageHref } from '@/components/site/links';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Печать на футболках, худи, толстовках и свитшотах — Пинхэд Студия',
  description: 'Печать на одежде в Пинхэд Студии в Санкт-Петербурге: футболки, толстовки, худи и свитшоты со своим дизайном от 1 штуки.',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/textile' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Печать на одежде — Пинхэд Студия', images: ogImageHref },
};

/** «Текстиль»: обзор посадочных по изделиям — по карточке на каждое */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" labelledBy="textile-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Текстиль', href: '/textile' }]} />
      </div>
      <SectionHead
        as="h1"
        titleId="textile-title"
        title="На&nbsp;чём печатаем"
        lead="Футболки, толстовки, худи и&nbsp;свитшоты&nbsp;— наши или&nbsp;твои. Выбери изделие, чтобы узнать, какой метод подойдёт"
      />
      <LandingCards links={textileOptions.map((item) => ({ href: `/textile/${item.slug}`, label: typograph(item.subtitle) }))} />
    </Section>
  </div>
);

export default Page;
