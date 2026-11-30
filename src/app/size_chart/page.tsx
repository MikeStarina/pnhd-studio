import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { SITE_INFO } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import SizeTable, { SizeScheme, garmentNames } from '@/components/catalog/size-chart/size-chart';
import { sizeCharts, type Garment } from '@/components/catalog/size-charts';
import { contactsHref, ogImageHref } from '@/components/site/links';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Таблица размеров футболок — Пинхэд Студия',
  description:
    'Замеры футболок Oversize, Freefit, Super Oversize, Basic Standart, Promo и Gildan Hammer в сантиметрах: длина и ширина по груди для каждого размера.',
  keywords: 'таблица размеров, размеры футболок, oversize, freefit, печать на футболках',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/size_chart' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Таблица размеров — Пинхэд Студия', images: ogImageHref },
};

const garments: Garment[] = (['tshirt', 'hoodie'] as const).filter((garment) => sizeCharts.some((chart) => chart.garment === garment));

/** «Таблица размеров»: по карточке на вид изделия — схема замеров слева, таблицы моделей справа. */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" labelledBy="size-chart-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Таблица размеров', href: '/size_chart' }]} />
      </div>
      <SectionHead
        as="h1"
        titleId="size-chart-title"
        title="Таблица размеров"
        lead="Замеры в&nbsp;сантиметрах, вещь лежит ровно. Проще всего сравнить с&nbsp;футболкой, которая тебе уже подходит: A&nbsp;— длина по&nbsp;центру, B&nbsp;— ширина по&nbsp;груди от&nbsp;шва до&nbsp;шва"
      />
      <div className={styles.groups}>
        {garments.map((garment) => (
          <section key={garment} className={styles.group} aria-labelledby={`size-${garment}`} data-reveal>
            <div className={styles.schemeBox}>
              <SizeScheme garment={garment} />
            </div>
            <div className={styles.body}>
              <h2 id={`size-${garment}`} className={styles.groupTitle}>
                {garmentNames[garment].many}
              </h2>
              {sizeCharts
                .filter((chart) => chart.garment === garment)
                .map((chart) => (
                  <div key={chart.model} className={styles.model}>
                    <h3 className={styles.modelTitle}>{chart.model}</h3>
                    <SizeTable chart={chart} caption={`${garmentNames[garment].many} ${chart.model}`} />
                  </div>
                ))}
            </div>
          </section>
        ))}
      </div>
      <div className={styles.bar} data-reveal>
        <p className={styles.hint}>
          Сомневаешься между двумя размерами? <Link href={contactsHref}>Напиши нам</Link>&nbsp;— подскажем
        </p>
        <MoreLink href="/shop" size="l">
          В&nbsp;каталог
        </MoreLink>
      </div>
    </Section>
  </div>
);

export default Page;
