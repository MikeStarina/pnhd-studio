'use client';
import { useState } from 'react';
import { rub } from '@/components/catalog/data';
import MoreLink from '@/components/home/more-link/more-link';
import { typograph } from '@/components/site/typograph';
import { isLight } from '@/features/constructor/canvas/tint';
import type { ShapeId } from '@/features/constructor/config/garment-shapes';
import type { PrintTemplate } from '@/features/constructor/config/templates';
import { TemplateOnGarment, TemplatePreview } from '@/features/constructor/ui/TemplatePreview';
import { hasPhotos } from '../cards';
import type { GarmentOffer } from '../offers';
import styles from './page.module.css';

const WHITE = '#ffffff';

interface Props {
  title: string;
  about: string;
  categories: string[];
  variants: PrintTemplate[];
  offers: GarmentOffer[];
  /** Цена печати: id шаблона → вещь → ₽. */
  prints: Record<string, Record<string, number>>;
  /** Вещь и цвет с карточки витрины. */
  start: { shape: ShapeId; hex: string };
}

/** Страница шаблона: принт на выбранной вещи, варианты, цвет, цена и переход в конструктор с этим же выбором. */
export default function TemplateView({ title, about, categories, variants, offers, prints, start }: Props) {
  const [tpl, setTpl] = useState(variants[0]);
  const [look, setLook] = useState(start);
  const offer = offers.find((item) => item.shape === look.shape);
  const color = offer?.colors.find((item) => item.hex === look.hex) ?? offer?.colors[0];
  const hex = color?.hex ?? WHITE;
  // Меняем вещь — цвет сохраняем, если он у неё есть.
  const pick = (next: GarmentOffer) => setLook({ shape: next.shape, hex: (next.colors.find((item) => item.color === color?.color) ?? next.colors[0]).hex });
  const query = new URLSearchParams({ ...(color ? { product: color.slug } : null), template: tpl.id });
  const steps = [
    'Открой шаблон в конструкторе',
    hasPhotos(tpl) ? 'Вставь свои фото и поменяй текст' : 'Поменяй текст на свой',
    'Выбери размер и оформи заказ',
  ];
  return (
    <div className={styles.layout}>
      <div className={styles.gallery}>
        <div className={styles.stage}>
          <TemplateOnGarment
            tpl={tpl} shapeId={look.shape} hex={hex} light={isLight(hex)}
            label={`${title}: ${(offer?.label ?? 'Футболка').toLowerCase()}${color ? `, ${color.color}` : ''}`}
          />
        </div>
        {offers.length > 1 && (
          <ul className={styles.looks} aria-hidden="true">
            {offers.map((item) => {
              const itemHex = (item.colors.find((c) => c.color === color?.color) ?? item.colors[0]).hex;
              return (
                <li key={item.shape} className={styles.look} data-selected={item.shape === look.shape || undefined} onClick={() => pick(item)}>
                  <TemplateOnGarment tpl={tpl} shapeId={item.shape} hex={itemHex} light={isLight(itemHex)} />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className={styles.panel}>
        <h1 id="template-title" className={styles.title}>{typograph(title)}</h1>
        <p className={styles.about}>{typograph(about)}</p>
        <p className={styles.fits}><span className={styles.label}>Кому и повод:</span> {categories.join(', ').toLowerCase()}</p>

        {variants.length > 1 && (
          <fieldset className={styles.group}>
            <legend className={styles.label}>Вариант</legend>
            <div className={styles.variants}>
              {variants.map((item) => (
                <button key={item.id} type="button" className={styles.variant} aria-pressed={item.id === tpl.id} onClick={() => setTpl(item)}>
                  <TemplatePreview tpl={item} hex={WHITE} light selected={item.id === tpl.id} />
                  <span>{typograph(item.group!.variant)}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {offer && color && (
          <>
            <fieldset className={styles.group}>
              <legend className={styles.label}>На чём печатаем</legend>
              <div className={styles.types}>
                {offers.map((item) => (
                  <button key={item.shape} type="button" className={styles.type} aria-pressed={item.shape === look.shape} onClick={() => pick(item)}>
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className={styles.group}>
              <legend className={styles.label}>Цвет: {color.color}</legend>
              <div className={styles.swatches}>
                {offer.colors.map((item) => (
                  <button
                    key={item.slug} type="button" className={styles.swatch} aria-pressed={item === color} aria-label={item.color} title={item.color}
                    style={{ '--swatch': item.hex } as React.CSSProperties}
                    onClick={() => setLook({ shape: look.shape, hex: item.hex })}
                  />
                ))}
              </div>
            </fieldset>
            <p className={styles.price}>
              <span className={styles.priceMain}>{rub(color.price + prints[tpl.id][look.shape])}</span>
              <span className={styles.priceNote}>{typograph('вещь вместе с печатью, за 1 шт')}</span>
            </p>
          </>
        )}

        <MoreLink href={`/constructor?${query}`} size="l" stretch>Открыть в&nbsp;конструкторе</MoreLink>

        <div className={styles.how}>
          <h2 className={styles.label}>Как заказать</h2>
          <ol className={styles.steps}>{steps.map((step) => <li key={step}>{typograph(step)}</li>)}</ol>
        </div>
      </div>
    </div>
  );
}
