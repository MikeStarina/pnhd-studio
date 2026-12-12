import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import { ogImageHref } from '@/components/site/links';
import TemplatesGrid from './templates-grid';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Шаблоны принтов для футболок и худи — Пинхэд Студия',
  description:
    'Готовые шаблоны принтов для футболок и худи: выбери шаблон, вставь своё фото и текст в конструкторе и закажи печать в Пинхэд Студии в Санкт-Петербурге.',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/shablony' },
  // Тестовый режим: страница открывается только по прямой ссылке, в поиск и карту сайта не попадает.
  robots: { index: false, follow: false },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Шаблоны принтов — Пинхэд Студия', images: ogImageHref },
};

/** «Шаблоны принтов»: каталог готовых композиций, каждая открывает конструктор с уже поставленным шаблоном. */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" labelledBy="templates-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Шаблоны принтов', href: '/shablony' }]} />
      </div>
      <SectionHead
        as="h1"
        titleId="templates-title"
        title="Шаблоны принтов"
        lead="Выбери шаблон, вставь своё фото и&nbsp;текст в&nbsp;конструкторе&nbsp;— принт готов к&nbsp;заказу"
      />
      <TemplatesGrid />
    </Section>
  </div>
);

export default Page;
