import React from 'react';
import Link from 'next/link';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import { siteContacts } from '@/components/site/contacts';
import { typograph } from '@/components/site/typograph';
import LegalToc from './legal-toc';
import styles from './legal-document.module.css';

export type LegalBlock = { p: React.ReactNode } | { list: React.ReactNode[] };
export type LegalSection = { title: string | null; blocks: LegalBlock[] };

const documents = [
  { label: 'Оферта', href: '/oferta' },
  { label: 'Политика конфиденциальности', href: '/privacy' },
  { label: 'Согласие на обработку данных', href: '/consent' },
];

/**
 * Юридический документ: заголовок, оглавление сбоку (на компьютере), текст колонкой для чтения,
 * внизу — почта для вопросов и ссылки на соседние документы.
 */
const LegalDocument: React.FC<{
  title: string;
  lead: string;
  crumb: string;
  href: string;
  sections: LegalSection[];
}> = ({ title, lead, crumb, href, sections }) => {
  const toc = sections.filter((section) => section.title);

  return (
    <div data-layout="wide" data-inner-page>
      <Section tone="white" labelledBy="legal-title">
        <div className={styles.crumbs}>
          <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: crumb, href }]} />
        </div>
        <SectionHead as="h1" titleId="legal-title" title={typograph(title)} lead={typograph(lead)} />

        <div className={styles.layout} data-toc={toc.length > 1 || undefined}>
          {toc.length > 1 && (
            <LegalToc items={toc.map((section) => ({ id: anchor(sections, section), label: typograph(section.title ?? '') }))} />
          )}

          <article className={styles.prose}>
            {sections.map((section, index) => (
              <section key={section.title ?? index} className={styles.part} aria-labelledby={section.title ? anchor(sections, section) : undefined}>
                {section.title && (
                  <h2 id={anchor(sections, section)} className={styles.heading}>
                    {typograph(section.title)}
                  </h2>
                )}
                {section.blocks.map((block, blockIndex) =>
                  'p' in block ? (
                    <p key={blockIndex} className={styles.paragraph}>
                      {numbered(block.p)}
                    </p>
                  ) : (
                    <ul key={blockIndex} className={styles.list}>
                      {block.list.map((item, itemIndex) => (
                        <li key={itemIndex}>{typeof item === 'string' ? typograph(item) : item}</li>
                      ))}
                    </ul>
                  ),
                )}
              </section>
            ))}

            <footer className={styles.footer}>
              <p className={styles.question}>
                Вопросы по&nbsp;документу&nbsp;— пиши на&nbsp;
                <a href={`mailto:${siteContacts.email}`}>
                  {siteContacts.email}
                </a>
              </p>
              <ul className={styles.docs}>
                {documents
                  .filter((doc) => doc.href !== href)
                  .map((doc) => (
                    <li key={doc.href}>
                      <Link href={doc.href}>
                        {typograph(doc.label)}
                      </Link>
                    </li>
                  ))}
              </ul>
            </footer>
          </article>
        </div>
      </Section>
    </div>
  );
};

export default LegalDocument;

/** Якорь раздела — по номеру среди разделов с заголовком: «part-1», «part-2»… */
const anchor = (sections: LegalSection[], section: LegalSection) =>
  `part-${sections.filter((item) => item.title).indexOf(section) + 1}`;

/**
 * Номер пункта («2.», «2.3.») в начале абзаца выделяется, чтобы пункты читались списком.
 * Абзац со ссылкой задаётся массивом: номер ищется в первой строке массива.
 * Строки проходят типограф: тексты документов пришли без неразрывных пробелов.
 */
const numbered = (text: React.ReactNode): React.ReactNode => {
  if (Array.isArray(text)) {
    const [first, ...rest] = text;
    return [
      <React.Fragment key="number">{numbered(first)}</React.Fragment>,
      ...rest.map((part) => (typeof part === 'string' ? typograph(part) : part)),
    ];
  }
  if (typeof text !== 'string') return text;
  const typed = typograph(text);
  const match = /^(\d+(?:\.\d+)*\.)\s+([\s\S]*)$/.exec(typed);
  return match ? (
    <>
      <span className={styles.number}>{match[1]}</span> {match[2]}
    </>
  ) : (
    typed
  );
};
