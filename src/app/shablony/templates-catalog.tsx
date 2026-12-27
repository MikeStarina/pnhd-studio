'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { typograph } from '@/components/site/typograph';
import { TemplateOnGarment } from '@/features/constructor/ui/TemplatePreview';
import { TEMPLATE_CATEGORIES, type PrintTemplate, type TemplateCategory } from '@/features/constructor/config/templates';
import { KINDS, templateHref, type KindId } from './cards';
import TemplateCard, { type CardView } from './template-card';
import styles from './page.module.css';

const ALL = 'Все';
/** Повод в адресе: возврат со страницы шаблона открывает витрину с тем же фильтром. */
const PARAM = 'povod';
const WHITE = '#ffffff';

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

/** Сезонный блок: семейный новогодний набор — рисунок с именем на грудь и общая надпись на спину. */
function Season({ cards }: { cards: CatalogCard[] }) {
  if (!cards.length) return null;
  const label = (tpl: PrintTemplate) => (tpl.side === 'back' ? 'Надпись на\u00a0спину' : 'Рисунок с\u00a0именем');
  return (
    <section className={styles.season} aria-labelledby="season-title">
      <div className={styles.seasonText}>
        <p className={styles.seasonLabel}>Новый год</p>
        <h2 id="season-title" className={styles.seasonTitle}>{typograph('Набор на всю семью')}</h2>
        <p className={styles.seasonLead}>
          {typograph('Каждому — рисунок с именем на грудь, всем — общая надпись на спину. Все футболки — в одной заявке.')}
        </p>
        <div className={styles.seasonActions}>
          {cards.map((card) => <Link key={card.slug} href={templateHref(card.slug)} className={styles.seasonButton}>{label(card.tpl)}</Link>)}
        </div>
      </div>
      <div className={styles.seasonShirts} aria-hidden="true">
        {cards.map((card) => <TemplateOnGarment key={card.slug} tpl={card.tpl} hex={WHITE} light onDark />)}
      </div>
    </section>
  );
}
