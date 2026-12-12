'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/features/constructor/ui/icons';
import { TemplatePreview } from '@/features/constructor/ui/TemplatePreview';
import { TEMPLATE_CATEGORIES, TEMPLATES, type PrintTemplate } from '@/features/constructor/config/templates';
import { TEMPLATES as LEGACY } from '@/features/constructor/config/templates-legacy';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

const ALL = 'Все';
/** Ткань превью — белая: принт показан в светлом варианте. */
const FABRIC = '#ffffff';
/** Только новые шаблоны: переработки прежних (те же id, что в окне конструктора) здесь не показываем. */
const legacyIds = new Set(LEGACY.map((tpl) => tpl.id));
const SHOWN = TEMPLATES.filter((tpl) => !legacyIds.has(tpl.id));
const CATEGORIES = TEMPLATE_CATEGORIES.filter((c) => SHOWN.some((tpl) => (tpl.categories as string[]).includes(c)));

/** Карточки витрины: шаблоны одной группы — одна карточка с вариантами, остальные — по карточке на шаблон. */
const CARDS = SHOWN.reduce<PrintTemplate[][]>((cards, tpl) => {
  const same = tpl.group && cards.find((c) => c[0]!.group?.id === tpl.group!.id);
  if (same) same.push(tpl);
  else cards.push([tpl]);
  return cards;
}, []);

export default function TemplatesGrid() {
  const [category, setCategory] = useState<string>(ALL);
  // В категории у карточки остаются только подходящие варианты.
  const list = category === ALL ? CARDS
    : CARDS.map((c) => c.filter((tpl) => (tpl.categories as string[]).includes(category))).filter((c) => c.length > 0);

  return (
    <>
      <div className={styles.chips} role="group" aria-label="Категории шаблонов">
        {[ALL, ...CATEGORIES].map((name) => (
          <button key={name} type="button" className={styles.chip} aria-pressed={category === name} onClick={() => setCategory(name)}>
            {name}
          </button>
        ))}
      </div>
      <ul className={styles.grid}>
        {list.map((variants) => <TemplateCard key={`${category}:${variants[0]!.group?.id ?? variants[0]!.id}`} variants={variants} />)}
      </ul>
    </>
  );
}

/** Карточка шаблона; у группы под превью — переключатель вариантов, ссылка открывает выбранный. */
function TemplateCard({ variants }: { variants: PrintTemplate[] }) {
  const [index, setIndex] = useState(0);
  const tpl = variants[index]!;
  const href = `/constructor?template=${encodeURIComponent(tpl.id)}`;
  const title = tpl.group?.title ?? tpl.title;
  return (
    <li className={styles.item}>
      {/* Превью дублирует ссылку под ним: для клавиатуры и чтения с экрана ссылка одна. */}
      <Link href={href} className={styles.preview} tabIndex={-1} aria-hidden>
        <TemplatePreview tpl={tpl} hex={FABRIC} light />
      </Link>
      {variants.length > 1 && (
        <div className={styles.variants} role="group" aria-label={`Варианты: ${title}`}>
          {variants.map((v, i) => (
            <button key={v.id} type="button" className={styles.variant} aria-pressed={i === index} onClick={() => setIndex(i)}>
              {v.group!.variant}
            </button>
          ))}
        </div>
      )}
      <Link href={href} className={styles.card}>
        <span className={styles.name}>{typograph(title)}</span>
        <span className={styles.open}>
          Открыть в&nbsp;конструкторе
          <Icon name="arrowRight" size={16} stroke={2} />
        </span>
      </Link>
    </li>
  );
}
