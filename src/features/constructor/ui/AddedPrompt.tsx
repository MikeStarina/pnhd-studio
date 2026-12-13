'use client';
import { useEffect, useRef } from 'react';
import { useAssetUrl } from '../cart/assets';
import type { CartDesign } from '../cart/types';
import { SIDE_TAB } from '../model/types';
import s from './constructor.module.css';
import { useDismiss } from './useDismiss';
import { useFocusTrap } from './useFocusTrap';

const rub = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;

/** Изделие легло в корзину: что дальше. «Ещё вариант» оставляет макет на холсте — можно сменить цвет или размеры. */
export function AddedPrompt({ designs, onCart, onMore, onShop }: {
  /** Позиции одного нажатия «В корзину»: открытая модель первой, за ней остальные с размерами. */
  designs: CartDesign[];
  onCart: () => void;
  onMore: () => void;
  onShop: () => void;
}) {
  const { leaving, dismiss } = useDismiss();
  const [design] = designs;
  const preview = design.previews[0];
  const url = useAssetUrl(preview?.asset);
  // Фокус — на главном действии (первая кнопка окна); после закрытия возвращается на «В корзину».
  const dialog = useRef<HTMLDivElement>(null);
  useFocusTrap(dialog, true);
  const more = useRef(onMore);
  more.current = onMore;
  // Escape и подложка — то же, что «Сделать ещё вариант»: остаться в конструкторе.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dismiss(more.current); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismiss]);
  return (
    <div className={s.modalBg} data-leaving={leaving || undefined} onClick={(e) => e.target === e.currentTarget && dismiss(onMore)}>
      <div ref={dialog} className={s.modal} role="dialog" aria-modal="true" aria-labelledby="added-title">
        <h3 id="added-title">Добавлено в&nbsp;корзину</h3>
        <div className={s.added}>
          {/* eslint-disable-next-line @next/next/no-img-element -- снимок из IndexedDB, object URL */}
          {url ? <img src={url} alt={preview ? `${SIDE_TAB[preview.side]}, ${preview.color}` : ''} /> : <span aria-hidden />}
          <p>
            <b>{designs.map((d) => d.garment.name).join(', ')}</b>
            <span className={s.muted}>
              свой принт, {designs.reduce((n, d) => n + d.price.qty, 0)}&nbsp;шт на&nbsp;{rub(designs.reduce((n, d) => n + d.price.total, 0))}
            </span>
          </p>
        </div>
        <button className={s.cta} onClick={() => dismiss(onCart)}>Перейти в&nbsp;корзину</button>
        <button className={s.btn} onClick={() => dismiss(onMore)}>Сделать ещё вариант</button>
        <button className={s.btn} onClick={() => dismiss(onShop)}>Продолжить покупки</button>
      </div>
    </div>
  );
}
