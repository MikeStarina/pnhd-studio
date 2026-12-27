'use client';
import Link from 'next/link';
import { rub } from '@/components/catalog/data';
import { typograph } from '@/components/site/typograph';
import type { PrintTemplate } from '@/features/constructor/config/templates';
import type { ShapeId } from '@/features/constructor/config/garment-shapes';
import { isLight } from '@/features/constructor/canvas/tint';
import { TemplateOnGarment } from '@/features/constructor/ui/TemplatePreview';
import { templateHref } from './cards';
import styles from './template-card.module.css';

export interface CardView {
  slug: string;
  title: string;
  about: string;
  tags: string[];
  tpl: PrintTemplate;
  shape: ShapeId;
  hex: string;
  /** Футболка с этим принтом, ₽. null — каталог не ответил. */
  price: number | null;
}

/** Карточка шаблона: принт на вещи, поводы, строка описания и цена. Вся карточка — ссылка на страницу шаблона. */
export default function TemplateCard({ card, titleAs: Title = 'h3' }: { card: CardView; titleAs?: 'h2' | 'h3' }) {
  return (
    <article className={styles.card}>
      <div className={styles.stage}>
        <TemplateOnGarment tpl={card.tpl} shapeId={card.shape} hex={card.hex} light={isLight(card.hex)} close />
        <ul className={styles.tags} aria-label="Кому и на какой повод">
          {card.tags.map((tag) => <li key={tag} className={styles.tag}>{tag}</li>)}
        </ul>
      </div>
      <div className={styles.body}>
        <Title className={styles.title}>
          <Link href={templateHref(card.slug)} className={styles.link}>{typograph(card.title)}</Link>
        </Title>
        <p className={styles.about}>{typograph(card.about)}</p>
        <div className={styles.foot}>
          {card.price !== null && (
            <p className={styles.price}>
              <span className={styles.priceNote}>на&nbsp;футболке от</span> <span className={styles.priceMain}>{rub(card.price)}</span>
            </p>
          )}
          <span className={styles.button} aria-hidden="true">Выбрать</span>
        </div>
      </div>
    </article>
  );
}
