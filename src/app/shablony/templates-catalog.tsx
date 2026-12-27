'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { rub } from '@/components/catalog/data';
import { typograph } from '@/components/site/typograph';
import { isLight } from '@/features/constructor/canvas/tint';
import { TemplateOnGarment } from '@/features/constructor/ui/TemplatePreview';
import { TEMPLATE_CATEGORIES, type TemplateCategory } from '@/features/constructor/config/templates';
import { KINDS, templateHref, type KindId } from './cards';
import TemplateCard, { type CardView } from './template-card';
import styles from './page.module.css';

const ALL = 'Все';
/** Повод в адресе: возврат со страницы шаблона открывает витрину с тем же фильтром. */
const PARAM = 'povod';

export type CatalogCard = CardView & { kind: KindId; categories: TemplateCategory[] };

export default function TemplatesCatalog({ cards, banner }: { cards: CatalogCard[]; banner: CardView[] }) {
  const [category, setCategory] = useState<string>(ALL);
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get(PARAM);
    if (fromUrl && (TEMPLATE_CATEGORIES as readonly string[]).includes(fromUrl)) setCategory(fromUrl);
  }, []);
  const choose = (name: string) => {
    setCategory(name);
    const url = new URL(window.location.href);
    if (name === ALL) url.searchParams.delete(PARAM);
    else url.searchParams.set(PARAM, name);
    window.history.replaceState(null, '', url);
  };
  const fits = (card: CatalogCard) => (card.categories as string[]).includes(category);

  return (
    <>
      <div className={styles.chips} role="group" aria-label="Кому и на какой повод">
        {[ALL, ...TEMPLATE_CATEGORIES].map((name) => (
          <button key={name} type="button" className={styles.chip} aria-pressed={category === name} onClick={() => choose(name)}>
            {name}
          </button>
        ))}
      </div>
      {category === ALL ? (
        <>
          <Banner cards={banner} />
          {KINDS.map((kind) => {
            const list = cards.filter((card) => card.kind === kind.id);
            return (
              <section key={kind.id} className={styles.kind} aria-labelledby={`kind-${kind.id}`}>
                <h2 id={`kind-${kind.id}`} className={styles.kindTitle}>{typograph(kind.title)}</h2>
                <Grid cards={list} />
              </section>
            );
          })}
        </>
      ) : (
        <section aria-label={category}>
          <Grid cards={cards.filter(fits)} titleAs="h2" />
        </section>
      )}
    </>
  );
}

function Grid({ cards, titleAs }: { cards: CatalogCard[]; titleAs?: 'h2' | 'h3' }) {
  return (
    <ul className={styles.grid}>
      {cards.map((card) => <li key={card.slug}><TemplateCard card={card} titleAs={titleAs} /></li>)}
    </ul>
  );
}

/** Баннер: шаблоны с фото на вещах, каждая вещь ведёт на свой шаблон, кнопка — к разделу с фото. */
function Banner({ cards }: { cards: CardView[] }) {
  if (!cards.length) return null;
  const prices = cards.flatMap((card) => card.price ?? []);
  return (
    <section className={styles.banner} aria-labelledby="banner-title">
      <div className={styles.bannerText}>
        <div>
          <h2 id="banner-title" className={styles.bannerTitle}>{typograph('Футболка с твоим фото')}</h2>
          <p className={styles.bannerLead}>{typograph('Вставь снимок и впиши своё имя. Подарок маме, папе и всей семье к Новому году.')}</p>
        </div>
        <div className={styles.bannerBuy}>
          {prices.length > 0 && (
            <p className={styles.bannerPrice}>
              <span className={styles.bannerNote}>с&nbsp;печатью от</span> <span className={styles.bannerSum}>{rub(Math.min(...prices))}</span>
            </p>
          )}
          <a href="#kind-photo" className={styles.bannerButton}>Выбрать шаблон</a>
        </div>
      </div>
      <ul className={styles.bannerShirts}>
        {cards.map((card) => (
          <li key={card.slug} className={styles.bannerItem}>
            <Link href={templateHref(card.slug)} className={styles.bannerShirt} aria-label={card.title}>
              <TemplateOnGarment tpl={card.tpl} shapeId={card.shape} hex={card.hex} light={isLight(card.hex)} large />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
