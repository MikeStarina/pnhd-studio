import React, { CSSProperties } from 'react';
import { Metadata } from 'next';
import Image from 'next/image';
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
import { collabMono } from '@/components/collab/collab-font';
import { tornEdge } from '@/components/collab/torn-edge';
import { Icon } from '@/features/constructor/ui/icons';
import styles from './page.module.css';

type Props = { params: { slug: string } };

const findCollab = (slug: string) => COLLABS.find((collab) => collab.slug === slug);

export const generateStaticParams = () => COLLABS.map((collab) => ({ slug: collab.slug }));

// Без dynamicParams = false: после сброса кэша такой маршрут отвечает 404 до следующей выкладки. Чужой slug отсекает notFound() ниже.

export const generateMetadata = ({ params }: Props): Metadata => {
  const collab = findCollab(params.slug);
  if (!collab) return {};
  return {
    title: `${collab.title} — капсула мерча в Пинхэд Студии`,
    description: collab.description,
    metadataBase: new URL(SITE_INFO.domain),
    alternates: { canonical: collabHref(collab) },
    openGraph: { type: 'website', siteName: SITE_INFO.name, title: collab.title, description: collab.description, images: [{ url: collab.preview, width: 1200, height: 630 }] },
  };
};

/**
 * Страница коллаборации. Сетка, заголовки и кнопки — наши; бумага, акцент, машинопись и стикеры — партнёра
 * (тема [data-collab] в tokens.css), чтобы с первого взгляда было видно, чей это проект.
 */
const Page: React.FC<Props> = async ({ params }) => {
  const collab = findCollab(params.slug);
  if (!collab) notFound();

  const [shopData, categories, tags] = await Promise.all([getShopData(), getCategoriesData(), getTags()]);
  const products = sortForShop(collabProducts(shopData, categories, collab.slug));
  const { lockup, badge, poster, mascot } = collab.art;

  return (
    <div data-layout="wide" data-inner-page data-collab={collab.theme} className={collabMono.variable}>
      <Section tone="white" labelledBy="collab-title">
        <div className={styles.crumbs}>
          <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: collab.title, href: collabHref(collab) }]} />
        </div>

        <div className={styles.hero} style={{ clipPath: tornEdge() }}>
          <div className={styles.heroText}>
            <h1 id="collab-title" className={styles.title}>
              <Image src={lockup.src} width={lockup.width} height={lockup.height} alt={lockup.alt} className={styles.lockup} priority />
              <span className={styles.headline}>{collab.headline}</span>
            </h1>
            <p className={styles.tag}>{collab.tag}</p>
            <p className={styles.lead}>{collab.lead}</p>
            <MoreLink href="#capsule" size="l">
              Смотреть капсулу
            </MoreLink>
          </div>
          <div className={styles.heroArt} aria-hidden="true">
            {poster && (
              <Image src={poster.src} width={poster.width} height={poster.height} alt="" className={styles.poster} sizes="(max-width: 1023px) 60vw, 30vw" priority />
            )}
            <Image src={badge.src} width={badge.width} height={badge.height} alt="" className={styles.badge} sizes="160px" />
          </div>
        </div>

        <div className={styles.intro} data-reveal>
          <div className={styles.about}>
            {collab.about.map((text) => (
              <p key={text}>{text}</p>
            ))}
            <div className={styles.inside}>
              <p className={styles.insideTitle}>Что в&nbsp;капсуле</p>
              <ul className={styles.items}>
                {collab.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          {collab.event && (
            <aside className={styles.event} aria-labelledby="collab-event">
              <h2 id="collab-event" className={styles.eventTitle}>
                {collab.event.title}
              </h2>
              <p className={styles.eventText}>{collab.event.text}</p>
              <ul className={styles.facts}>
                {collab.event.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
              <div className={styles.eventActions}>
                <MoreLink href={collab.event.start.href}>
                  {collab.event.start.label}
                </MoreLink>
                <a href={collab.event.href} className={styles.eventLink} target="_blank" rel="noopener noreferrer">
                  {collab.event.label}
                  <span className="visually-hidden"> (откроется в&nbsp;новой вкладке)</span>
                  <Icon name="arrowUpRight" size={16} stroke={2} />
                </a>
              </div>
            </aside>
          )}
        </div>

        <section id="capsule" className={styles.capsule} aria-labelledby="capsule-title">
          <SectionHead
            titleId="capsule-title"
            title={
              <>
                Капсула
                {mascot && (
                  <span className={styles.mascot} style={{ '--mascot': `url(${mascot.src})` } as CSSProperties} aria-hidden>
                    {['leg-left', 'leg-right', 'sword', 'hand', 'torso'].map((part) => (
                      <span key={part} className={styles.part} data-part={part} />
                    ))}
                  </span>
                )}
              </>
            }
          />
          {products.length > 0 ? (
            <ProductGrid products={products} all={products} tags={tags} label={`Вещи ${collab.title}`} />
          ) : (
            <div className={styles.soon} data-reveal>
              <p className={styles.soonTitle}>Вещи капсулы появятся здесь совсем скоро</p>
            </div>
          )}
        </section>
      </Section>
    </div>
  );
};

export default Page;
