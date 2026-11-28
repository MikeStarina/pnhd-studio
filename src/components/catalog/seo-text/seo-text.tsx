import Section from '@/components/home/section/section';
import { typeset } from '@/components/site/typograph';
import styles from './seo-text.module.css';

/** SEO-текст раздела: отдельная белая секция, колонка читаемой ширины. Разметка текста — обычные h2, p, ol внутри;
 * строки проходят типограф (тексты страниц разделов написаны без неразрывных пробелов). */
const SeoText: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Section tone="white">
    <div className={styles.prose}>{typeset(children)}</div>
  </Section>
);

export default SeoText;
