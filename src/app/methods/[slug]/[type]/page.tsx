import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SITE_INFO } from '@/app/constants';
import methodsData from '@/app/utils/print-methods-data';
import { ssOptions } from '@/app/utils/method-options-data';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import MarkupScript from '@/components/shared-components/markup-script/markup-script';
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
import { constructorMethods, optionFacts, serviceOffers } from '../../method-texts';
import { seoBody, seoHeading } from '@/components/site/landing/landing-texts';
import styles from './page.module.css';

type Params = { slug: string; type: string };

const findOption = ({ slug, type }: Params) => ssOptions.find((item) => item.slug === slug && item.type === type);

export const dynamicParams = false;
export const generateStaticParams = async ({ params }: { params: { slug: string } }) =>
  ssOptions.filter((item) => item.slug === params.slug).map((item) => ({ type: item.type }));

export const generateMetadata = ({ params }: { params: Params }): Metadata => {
  const option = findOption(params);
  const path = `/methods/${params.slug}/${params.type}`;
  return {
    title: option?.meta.metaTitle,
    description: option?.meta.metaDescription,
    keywords: option?.meta.metaKeywords,
    metadataBase: new URL(SITE_INFO.domain),
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      url: path,
      title: option && seoHeading(option),
      description: option?.meta.metaDescription,
      siteName: SITE_INFO.name,
      images: ogImageHref,
    },
  };
};

/** Подстраница метода («DTG печать на футболках»): кратко, плюсы и минусы, фото, цены, как получить заказ, SEO-текст и ссылки */
const Page: React.FC<{ params: Params }> = ({ params }) => {
  const option = findOption(params);
  const method = methodsData.find((item) => item.slug === params.slug);
  if (!option || !method) notFound();
  const heading = seoHeading(option);
  const path = `/methods/${option.slug}/${option.type}`;
  const siblings = ssOptions.filter((item) => item.slug === option.slug && item.type !== option.type);

  return (
    <div data-layout="wide" data-inner-page>
      <Section tone="white" labelledBy="option-title">
        <div className={styles.crumbs}>
          <Breadcrumbs
            items={[
              { label: 'Главная', href: '/' },
              { label: 'Методы нанесения', href: '/methods' },
              { label: method.main_title, href: `/methods/${method.slug}` },
              { label: heading, href: path },
            ]}
          />
        </div>
        <SectionHead as="h1" titleId="option-title" title={typograph(heading)} />
        <LandingIntro
          cover={option.cover}
          coverAlt={`${heading}: пример работы`}
          text={typograph(option.mainText.trim() || method.brief_subtitle)}
          facts={optionFacts(option)}
          action={
            constructorMethods.includes(option.slug) ? (
              <MoreLink href={constructorHref} size="l">
                Нанести принт
              </MoreLink>
            ) : (
              <MoreLink href="#price" size="l">
                Рассчитать заказ
              </MoreLink>
            )
          }
          gallery={option.gallery}
        />
      </Section>

      <PriceEstimate source="methods" methodSlug={method.slug} />
      <Delivery />
      <SeoText html={seoBody(option)} />

      <LandingLinks
        id="option-more-title"
        title="Что&nbsp;ещё почитать"
        links={[
          { href: `/methods/${method.slug}`, label: typograph(method.main_title) },
          ...siblings.map((item) => ({ href: `/methods/${item.slug}/${item.type}`, label: typograph(seoHeading(item)) })),
          { href: '/methods', label: 'Все методы нанесения' },
          { href: '/shop', label: 'Каталог одежды' },
        ]}
      />

      <MarkupScript
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: heading,
          description: option.meta.metaDescription,
          url: `${SITE_INFO.domain}${path}`,
          mainEntity: { '@type': 'Service', name: heading },
          primaryImageOfPage: { '@type': 'ImageObject', url: `${SITE_INFO.domain}${option.cover.src}` },
        }}
      />
      <MarkupScript
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: heading,
          description: option.mainText.trim(),
          provider: {
            '@type': 'LocalBusiness',
            name: SITE_INFO.name,
            address: { '@type': 'PostalAddress', addressLocality: 'Санкт-Петербург', streetAddress: 'ул. Чапыгина, д. 1' },
          },
          areaServed: 'Санкт-Петербург',
          offers: serviceOffers(),
        }}
      />
    </div>
  );
};

export default Page;
