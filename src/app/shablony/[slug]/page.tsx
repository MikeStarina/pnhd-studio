import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SITE_INFO } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SheetCut from '@/components/home/sheet-cut/sheet-cut';
import SectionHead from '@/components/home/section-head/section-head';
import { ogImageHref } from '@/components/site/links';
import { typograph } from '@/components/site/typograph';
import { CARDS, templateHref } from '../cards';
import { getOffers, printPrices } from '../offers';
import TemplateCard from '../template-card';
import { cardView, similarTo } from '../view';
import TemplateView from './template-view';
import styles from './page.module.css';

const SIMILAR_COUNT = 3;

type Props = { params: { slug: string } };

export const dynamicParams = false;
export const generateStaticParams = () => CARDS.map(({ slug }) => ({ slug }));

const findCard = (slug: string) => CARDS.find((card) => card.slug === slug);

export function generateMetadata({ params }: Props): Metadata {
  const card = findCard(params.slug);
  if (!card) return {};
  return {
    title: `${card.title}: шаблон принта — Пинхэд Студия`,
    description: `${card.about} Поменяй фото и текст в конструкторе и закажи печать в Пинхэд Студии в Санкт-Петербурге.`,
    metadataBase: new URL(SITE_INFO.domain),
    alternates: { canonical: templateHref(card.slug) },
    // Тестовый режим — как у витрины /shablony.
    robots: { index: false, follow: false },
    openGraph: { type: 'website', siteName: SITE_INFO.name, title: card.title, images: ogImageHref },
  };
}

export default async function TemplatePage({ params }: Props) {
  const card = findCard(params.slug);
  if (!card) notFound();
  const offers = await getOffers();
  const { shape, hex } = cardView(card, offers);
  return (
    <div data-layout="wide" data-inner-page>
      <Section tone="white" labelledBy="template-title">
        <div className={styles.crumbs}>
          <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Шаблоны принтов', href: '/shablony' }, { label: card.title, href: templateHref(card.slug) }]} />
        </div>
        <TemplateView
          title={card.title} about={card.about} categories={card.categories} variants={card.variants}
          offers={offers} prints={printPrices(card.variants, offers)} start={{ shape, hex }}
        />
      </Section>
      <SheetCut index={0} />
      <Section tone="white" labelledBy="similar-title">
        <SectionHead titleId="similar-title" title={typograph('Похожие шаблоны')} />
        <ul className={styles.similar}>
          {similarTo(card, SIMILAR_COUNT).map((other) => <li key={other.slug}><TemplateCard card={cardView(other, offers)} /></li>)}
        </ul>
      </Section>
    </div>
  );
}
