'use client';
import { useEffect, useRef } from 'react';
import type { Draft } from '../model/draft';
import s from './constructor.module.css';
import { useDismiss } from './useDismiss';
import { useFocusTrap } from './useFocusTrap';

/** Вопрос при открытии, если от прошлого раза остался черновик. */
export function DraftPrompt({ draft, linkedName, onNew, onContinue }: {
  draft: Draft;
  /** Пришли со страницы товара: «Начать новый» откроет его, а не пустой конструктор. */
  linkedName?: string;
  onNew: () => void;
  onContinue: () => void;
}) {
  const { leaving, dismiss } = useDismiss();
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, true);
  // Escape — «Продолжить»: сохранённая работа остаётся; «Начать новый» стирает её, поэтому только кнопкой.
  const proceed = useRef(onContinue);
  proceed.current = onContinue;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dismiss(() => proceed.current()); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismiss]);
  const when = new Date(draft.savedAt).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return (
    <div className={s.modalBg} data-leaving={leaving || undefined}>
      <div ref={dialog} className={s.modal} role="dialog" aria-modal="true" aria-label="Продолжить дизайн?">
        <h3>Продолжить дизайн?</h3>
        <p className={s.muted}>Мы&nbsp;сохранили твой дизайн в&nbsp;этом браузере ({when}).</p>
        {linkedName && <p className={s.muted}>«Начать новый» откроет «{linkedName}» с&nbsp;выбранными размерами.</p>}
        {draft.imagesDropped && <p className={s.warn}>Картинки не&nbsp;сохранились&nbsp;— их&nbsp;нужно загрузить заново.</p>}
        <button className={s.cta} onClick={() => dismiss(onContinue)}>Продолжить</button>
        <button className={s.btn} onClick={() => dismiss(onNew)}>Начать новый</button>
      </div>
    </div>
  );
}
