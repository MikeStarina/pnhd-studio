'use client';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import s from './constructor.module.css';
import { useDismiss } from './useDismiss';
import { useFocusTrap } from './useFocusTrap';

/** Подтверждение «Очистить всё»: удаляются слои всех сторон; изделие, цвет и размеры остаются. */
export function ClearPrompt({ count, onConfirm, onCancel }: { count: number; onConfirm: () => void; onCancel: () => void }) {
  const { leaving, dismiss } = useDismiss();
  const dialog = useRef<HTMLDivElement>(null);
  // Фокус — на безопасном ответе.
  const keep = useRef<HTMLButtonElement>(null);
  useFocusTrap(dialog, true, keep);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dismiss(onCancel); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismiss, onCancel]);
  // Окно открывается из панели слоёв, а у панели на телефоне анимация со сдвигом: fixed внутри неё считается
  // от панели, и ручка листа с шапкой сайта ложатся поверх окна. Поэтому окно — в корне конструктора (там его переменные).
  return createPortal(
    <div className={s.modalBg} data-leaving={leaving || undefined} onClick={(e) => { if (e.target === e.currentTarget) dismiss(onCancel); }}>
      <div ref={dialog} className={s.modal} role="dialog" aria-modal="true" aria-label="Очистить всё?">
        <h3>Очистить всё?</h3>
        <p className={s.muted}>
          Удалим все слои на&nbsp;всех сторонах ({count}). Изделие, цвет и&nbsp;размеры останутся. Это можно отменить кнопкой «Отменить».
        </p>
        <button type="button" className={s.btnDanger} onClick={() => dismiss(onConfirm)}>Очистить всё</button>
        <button ref={keep} type="button" className={s.btn} onClick={() => dismiss(onCancel)}>Оставить</button>
      </div>
    </div>,
    document.querySelector(`.${s.app}`) ?? document.body,
  );
}
