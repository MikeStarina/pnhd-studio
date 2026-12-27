import React from 'react';
import { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { SITE_INFO } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import { ogImageHref } from '@/components/site/links';
import { rub } from '@/components/catalog/data';
import { SHAPES } from '@/features/constructor/config/garment-shapes';
import { CARDS } from './cards';
import { cheapest, getOffers, printPrice } from './offers';
import TemplatesCatalog from './templates-catalog';
import { cardView } from './view';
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

/** «Шаблоны принтов»: витрина готовых композиций, у каждой — своя страница с выбором вещи и цвета. */
const Page = async () => {
  const offers = await getOffers();
  // Цена вещи в ряду — с самым недорогим шаблоном на ней.
  const templates = CARDS.flatMap((card) => card.variants);
  const garments = offers.map((offer) => ({ ...offer, from: cheapest(offer) + Math.min(...templates.map((tpl) => printPrice(tpl, offer.shape))) }));
  return (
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
        {garments.length > 0 && (
          <ul className={styles.garments} aria-label="На чём печатаем, цена вместе с печатью">
            {garments.map(({ shape, label, colors, from }) => (
              <li key={shape}>
                <Link href={`/constructor?product=${encodeURIComponent(colors[0].slug)}`} className={styles.garment}>
                  <Image src={SHAPES[shape].images.front} alt="" width={144} height={166} />
                  <span className={styles.garmentName}>{label}</span>
                  <span className={styles.garmentPrice}><span>с&nbsp;принтом</span> от&nbsp;{rub(from)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <TemplatesCatalog cards={CARDS.map((card) => ({ ...cardView(card, offers), kind: card.kind, categories: card.categories }))} />
      </Section>
    </div>
  );
};

export default Page;
