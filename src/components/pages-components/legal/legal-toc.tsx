'use client';

import { useEffect, useState } from 'react';
import styles from './legal-document.module.css';

/**
 * Оглавление документа: текущий раздел — тот, чей заголовок последним прошёл верхнюю треть экрана;
 * в конце страницы — последний раздел (до верха экрана он может не доехать).
 */
const LegalToc: React.FC<{ items: { id: string; label: string }[] }> = ({ items }) => {
  const [active, setActive] = useState<string | undefined>(items[0]?.id);

  useEffect(() => {
    const headings = items.map(({ id }) => document.getElementById(id)).filter((node): node is HTMLElement => node !== null);
    let frame = 0;
    const update = () => {
      frame = 0;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const line = window.innerHeight / 3;
      const passed = headings.filter((heading) => heading.getBoundingClientRect().top <= line);
      setActive((atBottom ? headings.at(-1) : passed.at(-1) ?? headings[0])?.id);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [items]);

  return (
    <nav className={styles.toc} aria-label="Содержание">
      <ol className={styles.tocList}>
        {items.map(({ id, label }) => (
          <li key={id}>
            <a href={`#${id}`} className={styles.tocLink} aria-current={id === active ? 'location' : undefined}>
              {label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
};

export default LegalToc;
