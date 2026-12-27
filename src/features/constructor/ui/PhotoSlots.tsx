'use client';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { areaAspect } from '../model/crop';
import { isLetterSlot, sideSlots, slotContent } from '../model/slot';
import { selectGarment, useConstructor } from '../model/store';
import type { ImageLayer } from '../model/types';
import { Icon } from './icons';
import d from './design.module.css';
import p from './slots.module.css';

/** С какого сдвига (px) нажатие считается перетаскиванием. */
const DRAG_FROM = 6;
/** Самая большая высота схемы, px. */
const MAP_MAX_H = 220;

/**
 * Место, на которое вернуть фокус после действия с клавиатуры. Вне компонента: после выбора блок переезжает
 * из «Слоёв» в настройки фото, и фокус ставит уже новый экземпляр.
 */
let focusNext: string | null = null;
/** Схемы на экране после действия может не быть (телефон): просьба живёт только до ближайшей отрисовки. */
const focusAfter = (id: string) => {
  focusNext = id;
  setTimeout(() => { focusNext = null; });
};

interface Props {
  /** Выбрать файлы: пустые места заполняются начиная с этого, вставленное фото заменяется. */
  onPick: (id: string) => void;
  onCrop?: (id: string) => void;
}

const name = (l: ImageLayer, n: number) => {
  const letter = isLetterSlot(l) && l.mask?.kind === 'text' ? ` в\u00a0букве «${l.mask.text}»` : '';
  return l.placeholder ? `Место под\u00a0фото\u00a0${n}${letter}` : `Фото\u00a0${n}${letter}: ${l.fileName}`;
};

/** Снимок в клетке — тем же кадром, что на изделии. */
function photoStyle(l: ImageLayer): CSSProperties {
  const flip = l.flipX || l.flipY ? { scale: `${l.flipX ? -1 : 1} ${l.flipY ? -1 : 1}` } : undefined;
  if (!l.crop || !l.srcSize) return { inset: 0, width: '100%', height: '100%', objectFit: 'cover', ...flip };
  const { x, y, width, height } = l.crop;
  return {
    left: `${(-x / width) * 100}%`, top: `${(-y / height) * 100}%`,
    width: `${(l.srcSize.w / width) * 100}%`, height: `${(l.srcSize.h / height) * 100}%`,
  };
}

/**
 * Места под фото готового принта одним блоком: схема повторяет раскладку на изделии. Нажатие выбирает место и здесь,
 * и на изделии; перетаскивание одного фото на другое меняет их местами (с клавиатуры — Shift и стрелки).
 */
export function PhotoSlots({ onPick, onCrop }: Props) {
  const side = useConstructor((st) => st.side);
  const layers = useConstructor((st) => st.layers);
  const garment = useConstructor(selectGarment);
  const selectedId = useConstructor((st) => st.selectedLayerId);
  const { selectLayer, updateLayers } = useConstructor.getState();
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; over: string | null } | null>(null);
  const press = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLElement>(null);
  // Выбрали место — блок переезжает из «Слоёв» в настройки фото: показываем схему, а не то, что оказалось под прокруткой.
  const hasSelected = layers.some((l) => l.id === selectedId && l.kind === 'image' && l.slot !== undefined);
  useEffect(() => { if (hasSelected) boxRef.current?.scrollIntoView({ block: 'nearest' }); }, [hasSelected]);
  useEffect(() => {
    const cell = focusNext && mapRef.current?.querySelector<HTMLElement>(`[data-slot="${focusNext}"]`);
    if (!cell) return;
    focusNext = null;
    cell.focus();
  });

  const slots = sideSlots(layers, side);
  if (!garment || !slots.length) return null;

  // Единица схемы — ширина зоны печати; y хранится в долях её высоты.
  const zone = areaAspect(garment, slots[0]);
  const boxes = slots.map((l) => {
    const [x, y, w, h] = [l.x, l.y * zone, l.width, l.width * l.slot!];
    const [sin, cos] = [Math.sin((l.rotation * Math.PI) / 180), Math.cos((l.rotation * Math.PI) / 180)];
    const xs = [0, w * cos, -h * sin, w * cos - h * sin].map((v) => x + v);
    const ys = [0, w * sin, h * cos, w * sin + h * cos].map((v) => y + v);
    return { x, y, w, h, l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  });
  const left = Math.min(...boxes.map((b) => b.l));
  const top = Math.min(...boxes.map((b) => b.t));
  const W = Math.max(...boxes.map((b) => b.r)) - left;
  const H = Math.max(...boxes.map((b) => b.b)) - top;

  const visible = slots.filter((l) => !l.hidden);
  const empty = visible.filter((l) => l.placeholder);
  const allHidden = !visible.length;
  const selected = slots.find((l) => l.id === selectedId);
  const target = selected?.placeholder ? selected : empty[0];

  const swap = (a: string, b: string) => {
    const [from, to] = [slots.find((l) => l.id === a), slots.find((l) => l.id === b)];
    if (!from || !to || from === to) return;
    updateLayers({ [a]: slotContent(to, from), [b]: slotContent(from, to) });
    if (selectedId === a) selectLayer(b);
  };

  const cellAt = (x: number, y: number) => {
    const id = document.elementsFromPoint(x, y).map((el) => el.closest<HTMLElement>('[data-slot]')).find((el) => el && el.dataset.slot !== press.current?.id && mapRef.current?.contains(el))?.dataset.slot;
    return id ?? null;
  };
  const onDown = (e: PointerEvent<HTMLButtonElement>, l: ImageLayer) => {
    skipClick.current = false;
    if (e.button !== 0 || l.placeholder || l.hidden || slots.length < 2) return;
    press.current = { id: l.id, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const from = press.current;
    if (!from) return;
    const [x, y] = [e.clientX - from.x, e.clientY - from.y];
    if (!from.moved && Math.hypot(x, y) < DRAG_FROM) return;
    from.moved = true;
    setDrag({ id: from.id, x, y, over: cellAt(e.clientX, e.clientY) });
  };
  const onUp = (e: PointerEvent) => {
    const from = press.current;
    if (from?.moved) {
      skipClick.current = true;
      const to = cellAt(e.clientX, e.clientY);
      if (to) swap(from.id, to);
    }
    press.current = null;
    setDrag(null);
  };
  const onCancel = () => { press.current = null; setDrag(null); };
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step || !e.shiftKey) return;
    e.preventDefault();
    e.stopPropagation();
    const next = slots[i + step];
    if (!next || slots[i].placeholder) return;
    focusAfter(next.id);
    swap(slots[i].id, next.id);
  };

  return (
    <section ref={boxRef} className={p.box} aria-label={'Фото в\u00a0принте'}>
      <div className={p.head}>
        <h4 className={p.title}>Фото</h4>
        <span className={p.count}>{slots.length - slots.filter((l) => l.placeholder).length} из&nbsp;{slots.length}</span>
        <button
          type="button" className={`${d.act} ${p.eye}`} aria-pressed={allHidden}
          onClick={() => {
            if (!allHidden && selected) selectLayer(null);
            updateLayers(Object.fromEntries(slots.map((l) => [l.id, { hidden: allHidden ? undefined : true }])));
          }}
          aria-label={allHidden ? 'Показать все фото' : 'Скрыть все фото'} title={allHidden ? 'Показать все фото' : 'Скрыть все фото'}
        ><Icon name={allHidden ? 'eyeOff' : 'eye'} size={18} /></button>
      </div>
      {target && (
        <button type="button" className={d.slotBtnMain} onClick={() => onPick(target.id)}>
          <Icon name="upload" size={20} />{empty.length === visible.length ? 'Выбрать фото' : `Добавить ещё\u00a0${empty.length}`}
        </button>
      )}
      <div ref={mapRef} className={p.map} role="list" style={{ aspectRatio: `${W} / ${H}`, maxWidth: (MAP_MAX_H * W) / H }}>
        {slots.map((l, i) => {
          const b = boxes[i];
          const dragged = drag?.id === l.id;
          return (
            <div
              key={l.id} role="listitem" className={p.place} data-dragged={dragged || undefined}
              style={{
                left: `${((b.x - left) / W) * 100}%`, top: `${((b.y - top) / H) * 100}%`,
                width: `${(b.w / W) * 100}%`, height: `${(b.h / H) * 100}%`, rotate: `${l.rotation}deg`,
                translate: dragged ? `${drag.x}px ${drag.y}px` : undefined,
              }}
            >
              <button
                type="button" data-slot={l.id} className={p.cell} aria-label={name(l, i + 1)} title={name(l, i + 1)}
                aria-pressed={l.id === selectedId} data-empty={l.placeholder || undefined} data-over={drag?.over === l.id || undefined}
                data-hidden={l.hidden || undefined} disabled={l.hidden}
                aria-keyshortcuts={l.placeholder ? undefined : 'Shift+ArrowLeft Shift+ArrowRight'}
                onPointerDown={(e) => onDown(e, l)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
                onKeyDown={(e) => onKey(e, i)}
                onClick={(e) => {
                  if (skipClick.current) { skipClick.current = false; return; }
                  // detail 0 — нажатие с клавиатуры.
                  if (e.detail === 0) focusAfter(l.id);
                  selectLayer(l.id);
                }}
              >
                {!l.placeholder ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={l.src} src={l.src} alt="" draggable={false} className={p.photo} data-mono={l.mono || undefined} style={photoStyle(l)} />
                ) : isLetterSlot(l) && l.mask?.kind === 'text' ? <span aria-hidden>{l.mask.text}</span> : <Icon name="image" size={18} />}
              </button>
            </div>
          );
        })}
      </div>
      {selected && !selected.placeholder && (
        <div className={p.pair}>
          <button type="button" className={d.slotBtn} onClick={() => onPick(selected.id)}>Заменить</button>
          {onCrop && <button type="button" className={d.slotBtn} onClick={() => onCrop(selected.id)}>Подвинуть в&nbsp;рамке</button>}
        </div>
      )}
      <p className={p.note}>
        {empty.length === visible.length && empty.length > 0
          ? 'Можно сразу несколько: они сами встанут по\u00a0местам.'
          : 'Чтобы поменять фото местами, перетащи одно на\u00a0другое.'}
      </p>
    </section>
  );
}
