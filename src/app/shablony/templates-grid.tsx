'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/features/constructor/ui/icons';
import { TemplatePreview } from '@/features/constructor/ui/TemplatePreview';
import { TEMPLATE_CATEGORIES, TEMPLATES } from '@/features/constructor/config/templates';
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

export default function TemplatesGrid() {
  const [category, setCategory] = useState<string>(ALL);
  const list = category === ALL ? SHOWN : SHOWN.filter((tpl) => (tpl.categories as string[]).includes(category));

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
        {list.map((tpl) => (
          <li key={tpl.id}>
            <Link href={`/constructor?template=${encodeURIComponent(tpl.id)}`} className={styles.card}>
              <TemplatePreview tpl={tpl} hex={FABRIC} light />
              <span className={styles.name}>{typograph(tpl.title)}</span>
              <span className={styles.open}>
                Открыть в&nbsp;конструкторе
                <Icon name="arrowRight" size={16} stroke={2} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
