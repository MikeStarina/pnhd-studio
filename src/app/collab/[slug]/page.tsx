import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SITE_INFO } from '@/app/constants';
import { getCategoriesData, getShopData } from '@/app/utils/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import ProductGrid from '@/components/catalog/product-grid/product-grid';
import { getTags, sortForShop } from '@/components/catalog/data';
import { COLLABS, collabHref, collabProducts } from '@/components/collab/collabs';
import { ogImageHref } from '@/components/site/links';
import styles from './page.module.css';

type Props = { params: { slug: string } };

const findCollab = (slug: string) => COLLABS.find((collab) => collab.slug === slug);

export const generateStaticParams = () => COLLABS.map((collab) => ({ slug: collab.slug }));

export const dynamicParams = false;

export const generateMetadata = ({ params }: Props): Metadata => {
  const collab = findCollab(params.slug);
  if (!collab) return {};
  return {
    title: `${collab.title} — капсула мерча в Пинхэд Студии`,
    description: collab.description,
    metadataBase: new URL(SITE_INFO.domain),
    alternates: { canonical: collabHref(collab) },
    openGraph: { type: 'website', siteName: SITE_INFO.name, title: collab.title, images: ogImageHref },
  };
};

/** Страница коллаборации: о проекте, вещи капсулы из каталога и событие партнёра */
const Page: React.FC<Props> = async ({ params }) => {
  const collab = findCollab(params.slug);
  if (!collab) notFound();

  const [shopData, categories, tags] = await Promise.all([getShopData(), getCategoriesData(), getTags()]);
  const products = sortForShop(collabProducts(shopData, categories, collab.slug));

  return (
    <div data-layout="wide" data-inner-page>
      <Section tone="white" labelledBy="collab-title">
        <div className={styles.crumbs}>
          <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: collab.title, href: collabHref(collab) }]} />
        </div>
        <SectionHead as="h1" titleId="collab-title" title={collab.title} lead={collab.lead} />

        <div className={styles.intro} data-reveal>
          <div className={styles.about}>
            {collab.about.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
          {collab.event && (
            <aside className={styles.event} data-surface="dark" aria-labelledby="collab-event">
              <h2 id="collab-event" className={styles.eventTitle}>
                {collab.event.title}
              </h2>
              <p className={styles.eventText}>{collab.event.text}</p>
              <ul className={styles.facts}>
                {collab.event.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
              <MoreLink href={collab.event.href} onDark>
                {collab.event.label}
              </MoreLink>
            </aside>
          )}
        </div>
      </Section>

      <Section tone="white" id="capsule" labelledBy="capsule-title">
        <SectionHead titleId="capsule-title" title="Капсула" />
        {products.length > 0 ? (
          <ProductGrid products={products} all={products} tags={tags} label={`Вещи ${collab.title}`} />
        ) : (
          <div className={styles.soon} data-reveal>
            <p className={styles.soonTitle}>Вещи капсулы появятся здесь совсем скоро</p>
            <ul className={styles.items}>
              {collab.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </Section>
    </div>
  );
};

export default Page;
