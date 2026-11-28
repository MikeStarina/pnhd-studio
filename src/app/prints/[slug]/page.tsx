import React from 'react';
import { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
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
        <div className={styles.about} data-reveal>
          <div className={styles.cover}>
            <Image src={print.cover} alt="Печать принта на ткани" className={styles.image} priority sizes="(max-width: 1023px) 100vw, 40vw" />
          </div>
          <div className={styles.aboutBody}>
            <p className={styles.aboutText}>{typograph(print.mainText || lead)}</p>
            <MoreLink href={constructorHref} size="l">
              Нанести принт
            </MoreLink>
          </div>
        </div>
        {print.gallery && (
          <ul className={styles.gallery} aria-label="Примеры печати" data-reveal-group>
            {print.gallery.map((photo, index) => (
              <li key={index} className={styles.shot}>
                <Image src={photo} alt={`Пример печати, фото ${index + 1}`} className={styles.image} sizes="(max-width: 599px) 50vw, 33vw" />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <PriceEstimate source="prints" />
      <Delivery />
      <SeoText html={html} />

      <Section tone="white" labelledBy="print-more-title">
        <h2 id="print-more-title" className={styles.moreTitle}>
          Что&nbsp;ещё печатаем
        </h2>
        <ul className={styles.more}>
          {others.map((item) => (
            <li key={item.slug}>
              <Link href={`/prints/${item.slug}`} className={styles.moreLink}>
                {typograph(item.subtitle)}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/methods" className={styles.moreLink}>
              Методы нанесения
            </Link>
          </li>
          <li>
            <Link href="/shop" className={styles.moreLink}>
              Каталог одежды
            </Link>
          </li>
        </ul>
      </Section>
    </div>
  );
};

export default Page;
