import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { SITE_INFO } from '@/app/constants';
import { printsOptions } from '@/app/utils/prints-options-data';
import { Icon } from '@/features/constructor/ui/icons';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import { constructorHref, ogImageHref } from '@/components/site/links';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Печать принтов, логотипов и надписей на одежде — Pinhead Studio',
  description: 'Что печатаем на одежде в Pinhead Studio в Санкт-Петербурге: принты, логотипы, надписи, рисунки и срочная печать на футболках.',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/prints' },
  openGraph: { type: 'website', title: 'Печать на одежде — Pinhead Studio', images: ogImageHref },
};

/** «Принты»: обзор посадочных страниц — по карточке на каждую. */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" labelledBy="prints-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Принты', href: '/prints' }]} />
      </div>
      <SectionHead
        as="h1"
        titleId="prints-title"
        title="Печать на&nbsp;одежде"
        lead="Принты, логотипы, надписи и&nbsp;рисунки&nbsp;— на&nbsp;своей вещи или&nbsp;на&nbsp;нашей. Выбери, что&nbsp;нужно напечатать"
      />
      <ul className={styles.cards} data-reveal-group>
        {printsOptions.map((print) => (
          <li key={print.slug}>
            <Link href={`/prints/${print.slug}`} className={styles.card}>
              <span className={styles.cardTitle}>{typograph(print.subtitle)}</span>
              <span className={styles.cardArrow} aria-hidden="true">
                <Icon name="arrowRight" size={20} stroke={2} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className={styles.bar} data-reveal>
        <MoreLink href={constructorHref} size="l">
          Нанести принт
        </MoreLink>
      </div>
    </Section>
  </div>
);

export default Page;
