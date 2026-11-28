import Section from '@/components/home/section/section';
import { typeset, typographHtml } from '@/components/site/typograph';
import styles from './seo-text.module.css';

/** SEO-текст раздела: отдельная белая секция, колонка читаемой ширины. Разметка текста — обычные h2, h3, p, ul, ol;
 * строки проходят типограф (тексты страниц разделов написаны без неразрывных пробелов).
 * `html` — для текстов, которые хранятся готовой разметкой (посадочные страницы «Принты»). */
const SeoText: React.FC<{ children: React.ReactNode } | { html: string }> = (props) => (
  <Section tone="white">
    {'html' in props ? (
      <div className={styles.prose} dangerouslySetInnerHTML={{ __html: typographHtml(props.html) }} />
    ) : (
      <div className={styles.prose}>{typeset(props.children)}</div>
    )}
  </Section>
);

export default SeoText;
