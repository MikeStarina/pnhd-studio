'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/features/constructor/ui/icons';
import { TemplatePreview } from '@/features/constructor/ui/TemplatePreview';
import { TEMPLATE_CATEGORIES, TEMPLATES } from '@/features/constructor/config/templates';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

const ALL = 'Все';
/** Ткань превью — белая: принт показан в светлом варианте. */
const FABRIC = '#ffffff';

export default function TemplatesGrid() {
  const [category, setCategory] = useState<string>(ALL);
  const list = category === ALL ? TEMPLATES : TEMPLATES.filter((tpl) => (tpl.categories as string[]).includes(category));

  return (
    <>
      <div className={styles.chips} role="group" aria-label="Категории шаблонов">
        {[ALL, ...TEMPLATE_CATEGORIES].map((name) => (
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
