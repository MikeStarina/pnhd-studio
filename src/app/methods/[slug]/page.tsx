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
import DtfCalculator from '@/components/pages-components/method-page/dtf-calculator/dtf-calculator';
import LandingIntro from '@/components/site/landing/landing-intro';
import LandingLinks from '@/components/site/landing/landing-links';
import { constructorHref, ogImageHref } from '@/components/site/links';
import { typograph } from '@/components/site/typograph';
import { methodPanels } from '@/components/home/print-methods/data';
import { constructorMethods, methodFacts, methodSeoHtml, serviceOffers } from '../method-texts';
import { seoHeading } from '@/components/site/landing/landing-texts';
import styles from './page.module.css';

export const generateMetadata = ({ params }: { params: { slug: string } }): Metadata => {
  const method = methodsData.find((item) => item.slug === params.slug);
  return {
    title: method?.meta.metaTitle,
    description: method?.meta.metaDescription,
    keywords: method?.meta.metaKeywords,
    metadataBase: new URL(SITE_INFO.domain),
    alternates: { canonical: `/methods/${params.slug}` },
    openGraph: {
      type: 'website',
      url: `/methods/${params.slug}`,
      title: method?.main_title,
      description: method?.brief_subtitle,
      siteName: SITE_INFO.name,
      images: ogImageHref,
    },
  };
};

/** Страница метода нанесения: что это, факты и фото работ, калькулятор (у DTF), цены, как получить заказ, SEO-текст и ссылки */
const Page: React.FC<{ params: { slug: string } }> = ({ params }) => {
  const method = methodsData.find((item) => item.slug === params.slug);
  if (!method) notFound();
  const url = `${SITE_INFO.domain}/methods/${method.slug}`;
  const options = ssOptions.filter((item) => item.slug === method.slug);
  const others = methodsData.filter((item) => item.slug !== method.slug);

  return (
    <div data-layout="wide" data-inner-page>
      <Section tone="white" labelledBy="method-title">
        <div className={styles.crumbs}>
          <Breadcrumbs
            items={[
              { label: 'Главная', href: '/' },
              { label: 'Методы нанесения', href: '/methods' },
              { label: method.main_title, href: `/methods/${method.slug}` },
            ]}
          />
        </div>
        <SectionHead as="h1" titleId="method-title" title={typograph(method.main_title)} />
        <LandingIntro
          cover={method.images.main}
          coverAlt={`${method.main_title}: пример нанесения`}
          text={typograph(method.brief_subtitle)}
          facts={methodFacts(method.slug)}
          action={
            constructorMethods.includes(method.slug) ? (
              <MoreLink href={constructorHref} size="l">
                Нанести принт
              </MoreLink>
            ) : (
              <MoreLink href="#price" size="l">
                Рассчитать заказ
              </MoreLink>
            )
          }
          gallery={method.images.gallery}
        />
      </Section>

      {method.name === 'DTF' && <DtfCalculator />}
      <PriceEstimate source="methods" methodSlug={method.slug} />
      <Delivery />
      <SeoText html={methodSeoHtml(method)} />

      <LandingLinks
        id="method-more-title"
        title="Что&nbsp;ещё почитать"
        links={[
          ...options.map((option) => ({ href: `/methods/${option.slug}/${option.type}`, label: typograph(seoHeading(option)) })),
          ...others.map((item) => ({ href: `/methods/${item.slug}`, label: methodPanels.find((panel) => panel.slug === item.slug)?.name ?? item.main_title })),
          { href: '/methods', label: 'Все методы нанесения' },
          { href: '/shop', label: 'Каталог одежды' },
        ]}
      />

      <MarkupScript
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: method.main_title,
          description: method.meta.metaDescription,
          url,
          mainEntity: { '@type': 'Service', name: method.main_title },
          primaryImageOfPage: { '@type': 'ImageObject', url: `${SITE_INFO.domain}${method.images.main.src}` },
        }}
      />
      <MarkupScript
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: method.main_title,
          description: method.brief_subtitle,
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
