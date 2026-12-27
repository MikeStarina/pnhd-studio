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

export default function TemplatesCatalog({ cards }: { cards: CatalogCard[] }) {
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
  const season = cards.filter((card) => card.kind === 'season');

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
          <Season cards={season} />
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

/** Главный подарок сезонного блока: средняя вещь, цена и кнопка — его. */
const SEASON_MAIN = 'ny-photo-tree';

/** Сезонный блок: новогодние шаблоны на вещах, каждая вещь ведёт на свой шаблон. */
function Season({ cards }: { cards: CatalogCard[] }) {
  const main = cards.find((card) => card.slug === SEASON_MAIN);
  if (!main) return null;
  return (
    <section className={styles.season} aria-labelledby="season-title">
      <div className={styles.seasonText}>
        <h2 id="season-title" className={styles.seasonTitle}>{typograph('Новый год всей семьёй')}</h2>
        <p className={styles.seasonLead}>
          {typograph('Собери ёлку из своих фото, впиши фамилию и имена. Каждому — своя футболка, все в одном заказе.')}
        </p>
        <div className={styles.seasonBuy}>
          <Link href={templateHref(main.slug)} className={styles.seasonButton}>Собрать ёлку</Link>
          {main.price !== null && (
            <p className={styles.seasonPrice}>
              <span className={styles.seasonNote}>на&nbsp;футболке от</span> <span className={styles.seasonSum}>{rub(main.price)}</span>
            </p>
          )}
        </div>
      </div>
      <div className={styles.seasonShirts}>
        {cards.map((card) => (
          <Link key={card.slug} href={templateHref(card.slug)} className={styles.seasonShirt} aria-label={card.title}>
            <TemplateOnGarment tpl={card.tpl} shapeId={card.shape} hex={card.hex} light={isLight(card.hex)} large />
          </Link>
        ))}
      </div>
    </section>
  );
}
