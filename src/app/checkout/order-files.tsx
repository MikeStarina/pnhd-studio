'use client';
import React, { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useAssetUrl } from '@/features/constructor/cart/assets';
import type { CartDesign } from '@/features/constructor/cart/types';
import { onUploads, preloadMissing, preloadPercent } from '@/features/constructor/cart/uploader';
import { SIDE_LABEL, type Side } from '@/features/constructor/model/types';
import { visibleLayers } from '@/features/constructor/model/visibility';
import { Icon } from '@/features/constructor/ui/icons';
import { actions as designActions } from '@/redux/cart-designs-slice/cart-designs.slice';
import { useAppDispatch } from '@/redux/redux-hooks';
import styles from './order-files.module.css';

/** Длиннее — «и ещё N»: в коллаже на стороне бывает десяток снимков. */
const NAMES_MAX = 3;

const plural = new Intl.PluralRules('ru');
const moreFiles = (n: number) => {
  const form = plural.select(n);
  return `и\u00a0ещё ${n}\u00a0${form === 'one' ? 'файл' : form === 'few' ? 'файла' : 'файлов'}`;
};

/** Что на стороне: исходники клиента и строки под её названием. Своих файлов нет — говорим, откуда принт. */
function sideContent(design: CartDesign, side: Side) {
  const layers = visibleLayers(design.layers).filter((l) => l.side === side);
  const originals = design.originals.filter((o) => layers.some((l) => l.kind === 'image' && l.src === o.asset));
  const names = originals.map((o) => o.name);
  const source = layers.some((l) => l.kind === 'image') ? 'Готовый принт' : 'Надпись из\u00a0конструктора';
  return {
    originals: originals.map((o) => o.asset),
    lines: !names.length ? [source]
      : names.length > NAMES_MAX ? [...names.slice(0, NAMES_MAX - 1), moreFiles(names.length - NAMES_MAX + 1)] : names,
  };
}

/** Файлы, без которых заявка не соберётся: исходники и файл печати. */
const neededFiles = (design: CartDesign, side: Side) => [
  ...sideContent(design, side).originals,
  ...design.prints.filter((p) => p.side === side).flatMap((p) => [p.asset, ...(p.vector ? [p.vector] : [])]),
];

/** Файлы собраны, но у стороны файла печати нет: с такой заказ не уйдёт (sendDesign), и «в заказе» о ней писать нельзя. */
const filesState = (design: CartDesign, sides: Side[]) =>
  design.files ?? (sides.every((side) => design.prints.some((p) => p.side === side)) ? undefined : 'failed');

const useMissing = (keys: string[]) => useSyncExternalStore(onUploads, () => preloadMissing(keys), () => false);

const SideRow: React.FC<{ design: CartDesign; side: Side }> = ({ design, side }) => {
  const previews = design.previews.filter((p) => p.side === side).map((p) => p.asset);
  const url = useAssetUrl(previews[0], design.files);
  const needed = neededFiles(design, side);
  const missing = useMissing(needed);
  const percent = useSyncExternalStore(onUploads, () => preloadPercent([...needed, ...previews]), () => 0);
  const state = filesState(design, [side]) ?? (missing ? 'missing' : percent < 100 ? 'loading' : 'ready');

  return (
    <li className={styles.row} data-state={state}>
      <span className={styles.thumb}>
        {/* eslint-disable-next-line @next/next/no-img-element -- object URL из IndexedDB */}
        {url ? <img src={url} alt="" className={styles.image} /> : <span className={styles.placeholder} data-pending={state === 'pending' || undefined} />}
      </span>
      <span className={styles.about}>
        <span className={styles.side}>{SIDE_LABEL[side]}</span>
        {sideContent(design, side).lines.map((line, i) => <span key={i} className={styles.file} title={line}>{line}</span>)}
        {/* Место полосы занято всегда: строка не меняет высоту, когда файл загрузился. Процент — текстом справа. */}
        <span className={styles.bar} aria-hidden="true">
          {state === 'loading' && <span className={styles.barFill} style={{ transform: `scaleX(${percent / 100})` }} />}
        </span>
      </span>
      {state === 'ready' ? (
        <span key="ready" className={styles.ready}>
          <Icon name="checkMark" size={18} />
          в&nbsp;заказе
        </span>
      ) : (
        <span className={styles.status}>
          {state === 'loading' ? `загружаем ${percent}\u00a0%` : state === 'pending' ? 'готовим…' : state === 'failed' ? 'не\u00a0готов' : 'не\u00a0найден'}
        </span>
      )}
    </li>
  );
};

const DesignFiles: React.FC<{ design: CartDesign; named: boolean }> = ({ design, named }) => {
  const dispatch = useAppDispatch();
  const missing = useMissing(design.sides.flatMap((side) => neededFiles(design, side)));
  const failed = filesState(design, design.sides) === 'failed';
  return (
    <div>
      {named && <p className={styles.name}>{design.garment.name}</p>}
      <ul className={styles.list} aria-label={`Файлы в\u00a0заказе: ${design.garment.name}`}>
        {design.sides.map((side) => <SideRow key={side} design={design} side={side} />)}
      </ul>
      {(failed || missing) && (
        <p className={styles.problem} role="alert">
          <Icon name="alert" size={16} />
          {design.files === 'failed' ? (
            <span>
              Файлы для печати не&nbsp;собрались.{' '}
              <button type="button" className={styles.action} onClick={() => dispatch(designActions.setFilesState({ id: design.id, files: 'pending' }))}>
                Собрать ещё раз
              </button>
            </span>
          ) : (
            <span>
              {failed
                ? <>Файлы для печати не&nbsp;собрались. Открой изделие из&nbsp;корзины и&nbsp;сохрани его ещё раз.</>
                : <>Макет не&nbsp;сохранился в&nbsp;браузере. Удали изделие из&nbsp;корзины и&nbsp;собери его заново в&nbsp;конструкторе.</>}{' '}
              <Link href="/cart" className={styles.action}>В&nbsp;корзину</Link>
            </span>
          )}
        </p>
      )}
    </div>
  );
};

/**
 * Файлы печати, которые сайт сам взял из макета: строка на сторону изделия. «В заказе» — файл войдёт в заказ:
 * уже загружен или уйдёт в самой заявке. Ход загрузки перерисовывает только строки, а не всё оформление.
 */
const OrderFiles: React.FC<{ designs: CartDesign[] }> = ({ designs }) => (
  <div className={styles.root}>
    {designs.map((design) => <DesignFiles key={design.id} design={design} named={designs.length > 1} />)}
  </div>
);

export default OrderFiles;
