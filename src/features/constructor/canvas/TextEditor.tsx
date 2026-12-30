'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { measureText, textFont } from '../model/trim';
import type { useConstructor } from '../model/store';
import type { TextLayer } from '../model/types';
import c from './controls.module.css';

/** Текст нового слоя (store.addText): пока он не тронут, при входе выделяется целиком и заменяется набором. */
const DEFAULT_TEXT = 'Твой текст';
/** iOS приближает страницу к полю с кеглем меньше 16 px: поле набираем крупнее и уменьшаем трансформацией. */
const IOS_MIN_FONT = 16;

/**
 * Набор текста прямо на макете. Буквы рисует холст (с тканью, обводкой и тенью), а поверх лежит прозрачное поле
 * с тем же шрифтом, кеглем, выравниванием и поворотом: видны только курсор и выделение. Пока идёт набор,
 * холст рисует надпись прямой (без дуги, повтора и отражения), чтобы курсор совпадал с буквами.
 */
export function TextEditor({ store, layer, area, view, accent, at }: {
  /** Стор холста, на котором идёт набор: у невидимого холста он свой. */
  store: typeof useConstructor;
  layer: TextLayer;
  /** Зона печати в пикселях холста. */
  area: { x: number; y: number; w: number; h: number };
  /** Масштаб и сдвиг холста на экране. */
  view: { k: number; x: number; y: number };
  /** Цвет курсора и выделения — контрастный к ткани. */
  accent: string;
  /** Куда нажали, в осях надписи (от левого верхнего угла её габарита): туда встаёт курсор. */
  at?: { x: number; y: number } | null;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { updateLayer, startTyping } = store.getState();

  // Фокус в момент появления — в том же нажатии, иначе iOS не откроет клавиатуру.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (at) {
      const i = caretIndex(layer, layer.fontSize * area.w, at);
      el.setSelectionRange(i, i);
    } else if (layer.text === DEFAULT_TEXT) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer.id]);

  // Поле неуправляемое: набранное держит браузер (иначе WebKit при первой букве получал назад прежнее значение),
  // а из стора текст приходит, только когда его поменяли не набором (отмена, повтор).
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.value !== layer.text) el.value = layer.text;
  }, [layer.text]);

  // «Готово» и выбор другого слоя убирают поле без blur: стёртую надпись удаляем и тогда.
  useEffect(() => () => dropEmpty(store, layer.id), [store, layer.id]);

  const fontPx = layer.fontSize * area.w;
  const box = measureText(layer.text, { ...layer, arc: 0, repeat: 1 }, fontPx);
  const { frame } = box;
  const line = fontPx * layer.lineHeight;
  const rows = layer.text.split('\n').length;
  const pad = Math.max(2 / view.k, fontPx * 0.06);
  // Поле в осях надписи: от середины габарита, в пикселях холста.
  const left = frame.x - pad - box.width / 2;
  const top = frame.baseline - (line - frame.ascent - frame.descent) / 2 - frame.ascent - box.height / 2;
  const boost = Math.max(1, IOS_MIN_FONT / (fontPx * view.k));
  const u = view.k * boost;
  const cx = view.x + view.k * (area.x + layer.x * area.w);
  const cy = view.y + view.k * (area.y + layer.y * area.h);

  const finish = () => {
    if (store.getState().typingId === layer.id) startTyping(null);
    dropEmpty(store, layer.id);
  };

  return (
    <textarea
      ref={ref}
      className={c.textEditor}
      data-canvas-text
      aria-label="Текст"
      defaultValue={layer.text}
      rows={rows}
      wrap="off"
      spellCheck={false}
      onChange={(e) => updateLayer(layer.id, { text: e.target.value }, 'merge')}
      onBlur={finish}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.blur(); } }}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        left: cx,
        top: cy,
        width: (frame.width + pad * 2) * u,
        height: rows * line * u,
        padding: `0 ${pad * u}px`,
        font: textFont(layer, fontPx * u),
        lineHeight: `${line * u}px`,
        textAlign: layer.align,
        transform: `rotate(${layer.rotation}deg) scale(${1 / boost}) translate(${left * u}px, ${top * u}px)`,
        caretColor: accent,
        ['--sel' as string]: accent,
      }}
    />
  );
}

/** Стёртая надпись не остаётся пустой рамкой. */
function dropEmpty(store: typeof useConstructor, id: string) {
  const s = store.getState();
  const l = s.layers.find((x) => x.id === id);
  if (l?.kind === 'text' && !l.text.trim()) s.removeLayer(id);
}

let ctx: CanvasRenderingContext2D | null | undefined;

/** Номер символа, перед которым встаёт курсор, по точке в осях надписи: строка по высоте, место в ней — по ширине букв. */
function caretIndex(layer: TextLayer, fontPx: number, at: { x: number; y: number }) {
  const { frame } = measureText(layer.text, { ...layer, arc: 0, repeat: 1 }, fontPx);
  if (ctx === undefined) ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return layer.text.length;
  ctx.font = textFont(layer, fontPx);
  const lines = layer.text.split('\n');
  const line = fontPx * layer.lineHeight;
  const top = frame.baseline - (line - frame.ascent - frame.descent) / 2 - frame.ascent;
  const row = Math.max(0, Math.min(lines.length - 1, Math.floor((at.y - top) / line)));
  const text = lines[row];
  const free = frame.width - ctx.measureText(text).width;
  const x0 = frame.x + (layer.align === 'left' ? 0 : layer.align === 'center' ? free / 2 : free);
  const before = lines.slice(0, row).reduce((n, l) => n + l.length + 1, 0);
  const dist = (i: number) => Math.abs(x0 + ctx!.measureText(text.slice(0, i)).width - at.x);
  const best = Array.from({ length: text.length + 1 }, (_, i) => i).reduce((b, i) => (dist(i) < dist(b) ? i : b), 0);
  return before + best;
}
