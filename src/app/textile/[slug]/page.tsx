import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SITE_INFO } from '@/app/constants';
import { textileOptions } from '@/app/utils/textile-options-data';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import PriceEstimate from '@/components/home/price-estimate/price-estimate';
import Delivery from '@/components/home/delivery/delivery';
import SeoText from '@/components/catalog/seo-text/seo-text';
import LandingIntro from '@/components/site/landing/landing-intro';
import LandingLinks from '@/components/site/landing/landing-links';
import { factList, seoBody, seoHeading } from '@/components/site/landing/landing-texts';
import { constructorHref, ogImageHref } from '@/components/site/links';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

/** Раздел каталога для изделия: у толстовок отдельного раздела нет, ближе всего худи */
const catalogFor: Record<string, { href: string; label: string }> = {
  'pechat-na-futbolkah': { href: '/futbolki', label: 'Футболки в каталоге' },
  'pechat-na-tolstovkah': { href: '/hudi', label: 'Худи в каталоге' },
  'pechat-na-hudi': { href: '/hudi', label: 'Худи в каталоге' },
  'pechat-na-svitshotah': { href: '/svitshoty', label: 'Свитшоты в каталоге' },
};

export const dynamicParams = false;
export const generateStaticParams = async () => textileOptions.map(({ slug }) => ({ slug }));

export const generateMetadata = ({ params }: { params: { slug: string } }): Metadata => {
  const textile = textileOptions.find((item) => item.slug === params.slug);
  return {
    title: textile?.meta.metaTitle,
    description: textile?.meta.metaDescription,
    keywords: textile?.meta.metaKeywords,
    metadataBase: new URL(SITE_INFO.domain),
    alternates: { canonical: `/textile/${params.slug}` },
    openGraph: {
      type: 'website',
      url: `/textile/${params.slug}`,
      title: textile && seoHeading(textile),
      description: textile?.meta.metaDescription,
      siteName: 'ПИНХЭД СТУДИЯ',
      images: ogImageHref,
    },
  };
};

/** Посадочная «Печать на футболках» и т. п.: кратко, плюсы и минусы, фото, цены, как получить заказ, SEO-текст и ссылки */
const Page: React.FC<{ params: { slug: string } }> = ({ params }) => {
  const textile = textileOptions.find((item) => item.slug === params.slug);
  if (!textile) notFound();
  const heading = seoHeading(textile);
  const catalog = catalogFor[textile.slug];
  const others = textileOptions.filter((item) => item.slug !== textile.slug);

  return (
    <div data-layout="wide" data-inner-page>
      <Section tone="white" labelledBy="textile-title">
        <div className={styles.crumbs}>
          <Breadcrumbs
            items={[
              { label: 'Главная', href: '/' },
              { label: 'Текстиль', href: '/textile' },
              { label: textile.subtitle, href: `/textile/${textile.slug}` },
            ]}
          />
        </div>
        <SectionHead as="h1" titleId="textile-title" title={typograph(heading)} />
        <LandingIntro
          cover={textile.cover}
          coverAlt="Пример печати на одежде"
          text={typograph(textile.mainText.trim())}
          facts={{ pros: factList(textile.pros), cons: factList(textile.cons) }}
          action={
            <MoreLink href={constructorHref} size="l">
              Нанести принт
            </MoreLink>
          }
          gallery={textile.gallery}
        />
      </Section>

      <PriceEstimate source="textile" />
      <Delivery />
      <SeoText html={seoBody(textile)} />

      <LandingLinks
        id="textile-more-title"
        title="Что&nbsp;ещё почитать"
        links={[
          ...(catalog ? [catalog] : []),
          ...others.map((item) => ({ href: `/textile/${item.slug}`, label: typograph(item.subtitle) })),
          { href: '/methods', label: 'Методы нанесения' },
          { href: '/prints', label: 'Что печатаем' },
        ]}
      />
    </div>
  );
};

export default Page;
