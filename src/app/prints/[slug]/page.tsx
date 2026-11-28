import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SITE_INFO } from '@/app/constants';
import { printsOptions } from '@/app/utils/prints-options-data';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import PriceEstimate from '@/components/home/price-estimate/price-estimate';
import Delivery from '@/components/home/delivery/delivery';
import SeoText from '@/components/catalog/seo-text/seo-text';
import LandingIntro from '@/components/site/landing/landing-intro';
import LandingLinks from '@/components/site/landing/landing-links';
import { constructorHref, ogImageHref } from '@/components/site/links';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

export const dynamicParams = false;
export const generateStaticParams = async () => printsOptions.map(({ slug }) => ({ slug }));

export const generateMetadata = ({ params }: { params: { slug: string } }): Metadata => {
  const option = printsOptions.find((item) => item.slug === params.slug);
  return {
    title: option?.meta.metaTitle,
    description: option?.meta.metaDescription,
    keywords: option?.meta.metaKeywords,
    metadataBase: new URL(SITE_INFO.domain),
    alternates: { canonical: `/prints/${params.slug}` },
    openGraph: {
      type: 'website',
      url: `/prints/${params.slug}`,
      title: option?.meta.metaTitle,
      description: option?.meta.metaDescription,
      siteName: 'ПИНХЭД СТУДИЯ',
      images: ogImageHref,
    },
  };
};

const FIRST_PARAGRAPH = /<p>([\s\S]*?)<\/p>/;

/** Посадочная страница «Принты»: что печатаем, фото работ, цены, как получить заказ и SEO-текст. */
const Page: React.FC<{ params: { slug: string } }> = ({ params }) => {
  const print = printsOptions.find((item) => item.slug === params.slug);
  if (!print) notFound();
  // Нет своего вступления — в карточку идёт первый абзац SEO-текста, и из текста ниже он убирается, чтобы не повторяться
  const lead = FIRST_PARAGRAPH.exec(print.robotsText.__html)?.[1].replace(/<[^>]+>/g, '').trim() ?? '';
  const html = print.mainText ? print.robotsText.__html : print.robotsText.__html.replace(FIRST_PARAGRAPH, '');
  const others = printsOptions.filter((item) => item.slug !== print.slug);

  return (
    <div data-layout="wide" data-inner-page>
      <Section tone="white" labelledBy="print-title">
        <div className={styles.crumbs}>
          <Breadcrumbs
            items={[
              { label: 'Главная', href: '/' },
              { label: 'Принты', href: '/prints' },
              { label: print.subtitle, href: `/prints/${print.slug}` },
            ]}
          />
        </div>
        <SectionHead as="h1" titleId="print-title" title={typograph(print.subtitle)} />
        <LandingIntro
          cover={print.cover}
          coverAlt="Печать принта на ткани"
          text={typograph(print.mainText || lead)}
          action={
            <MoreLink href={constructorHref} size="l">
              Нанести принт
            </MoreLink>
          }
          gallery={print.gallery}
        />
      </Section>

      <PriceEstimate source="prints" />
      <Delivery />
      <SeoText html={html} />

      <LandingLinks
        id="print-more-title"
        title="Что&nbsp;ещё печатаем"
        links={[
          ...others.map((item) => ({ href: `/prints/${item.slug}`, label: typograph(item.subtitle) })),
          { href: '/methods', label: 'Методы нанесения' },
          { href: '/shop', label: 'Каталог одежды' },
        ]}
      />
    </div>
  );
};

export default Page;
