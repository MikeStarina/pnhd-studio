'use client';
import { animate, type AnimationPlaybackControls } from 'motion';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { SHEET_SPRING } from '@/styles/motion';

/** Положения листа снизу вверх: спрятан (видна только ручка), шапка редактора, обычный, развёрнутый. */
export type Sheet = 'hidden' | 'min' | 'normal' | 'full';
const ORDER: Sheet[] = ['hidden', 'min', 'normal', 'full'];

/** Сдвиг пальца, меньше которого жест — нажатие, px. */
const TAP_PX = 6;
/** Куда «долетел бы» лист после броска: дальше STEP_PX — на одно положение, дальше LEAP_PX — на два. */
const STEP_PX = 48;
const LEAP_PX = 220;
/** Сколько секунд броска добавляется к сдвигу при выборе положения. */
const FLICK_S = 0.15;
/** Палец замер дольше — броска нет, только сдвиг, мс. */
const STILL_MS = 100;
/** Сопротивление за крайним положением. */
const RUBBER = 0.3;

/** Нажатие по ручке: из свёрнутого — в обычный, обычный ↔ развёрнутый. */
const tapTarget = (s: Sheet): Sheet => (s === 'normal' ? 'full' : 'normal');

/**
 * Лист настроек на телефоне, как в iOS: тянется за пальцем без задержки, отпущенный — доезжает пружиной до ближайшего
 * положения с учётом броска. Высоты положений задаёт CSS (data-sheet на .app); во время жеста и доводки лист сдвигается
 * переменной --sheet-dy (translate, без перерасчёта раскладки). Свёрнутые положения — только пока редактируют принт.
 */
export function useSheet(appRef: RefObject<HTMLElement>, handleRef: RefObject<HTMLElement>, editing: boolean) {
  const [sheet, setSheetState] = useState<Sheet>('normal');
  const allowed = editing ? ORDER : ORDER.slice(2);
  // tap: отпускание без сдвига переключает лист (ручка) или ничего не меняет (шапка редактора).
  const drag = useRef<{ id: number; y0: number; off0: number; y: number; t: number; v: number; tap: boolean } | null>(null);
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const flip = useRef<{ top: number; v: number } | null>(null);
  const offset = useRef(0);

  const setOffset = (px: number) => {
    offset.current = px;
    appRef.current?.style.setProperty('--sheet-dy', `${px}px`);
  };
  /** Остановить доводку: лист остаётся, где его поймали, высота холста снова может плавно меняться. */
  const stop = () => {
    anim.current?.stop();
    anim.current = null;
    delete appRef.current?.dataset.sheetMoving;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => stop, []);
  const settle = (from: number, velocity: number) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    anim.current = animate(from, 0, {
      ...(reduce ? { duration: 0 } : { ...SHEET_SPRING, velocity }),
      onUpdate: setOffset,
      onComplete: () => { delete appRef.current?.dataset.sheetMoving; },
    });
  };

  // Новое положение: лист встаёт на место в раскладке, но виден там же, где был, и оттуда доезжает пружиной.
  useLayoutEffect(() => {
    const f = flip.current;
    flip.current = null;
    const el = handleRef.current;
    if (!f || !el) return;
    setOffset(0);
    settle(f.top - el.getBoundingClientRect().top, f.v);
    // settle и setOffset пишут только в DOM и ref — зависимость одна, смена положения.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet]);

  const go = (next: Sheet, velocity = 0) => {
    stop();
    // Пока лист едет, холст не анимирует свою высоту: иначе новое место листа измерилось бы посреди перехода.
    if (appRef.current) appRef.current.dataset.sheetMoving = '';
    if (next === sheet) return settle(offset.current, velocity);
    const el = handleRef.current;
    flip.current = el ? { top: el.getBoundingClientRect().top, v: velocity } : null;
    setSheetState(next);
  };

  /** Шаг по положениям (вверх — положительный), не дальше крайних; из недоступного положения — в обычный. */
  const step = (n: number): Sheet => {
    const i = allowed.indexOf(sheet);
    return i < 0 ? 'normal' : allowed[Math.min(allowed.length - 1, Math.max(0, i + n))];
  };

  const start = (tap: boolean) => (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stop();
    drag.current = { id: e.pointerId, y0: e.clientY, off0: offset.current, y: e.clientY, t: e.timeStamp, v: 0, tap };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.v = ((e.clientY - d.y) / Math.max(1, e.timeStamp - d.t)) * 1000;
    d.y = e.clientY;
    d.t = e.timeStamp;
    const dy = d.off0 + e.clientY - d.y0;
    const i = allowed.indexOf(sheet);
    const edge = (dy < 0 && i === allowed.length - 1) || (dy > 0 && i <= 0);
    setOffset(edge ? dy * RUBBER : dy);
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (Math.abs(e.clientY - d.y0) < TAP_PX) return go(d.tap ? tapTarget(sheet) : sheet);
    const v = e.timeStamp - d.t > STILL_MS ? 0 : d.v;
    const reach = offset.current + v * FLICK_S;
    const n = Math.abs(reach) > LEAP_PX ? 2 : Math.abs(reach) > STEP_PX ? 1 : 0;
    // Палец вверх (отрицательный сдвиг) — лист выше.
    go(step(reach < 0 ? n : -n), v);
  };
  const onPointerCancel = () => {
    if (!drag.current) return;
    drag.current = null;
    go(sheet);
  };

  return {
    sheet,
    /** Перейти в положение с доводкой (кнопки, смена вкладки). */
    go,
    /** Жест по ручке листа: нажатие переключает положение. */
    handle: { onPointerDown: start(true), onPointerMove, onPointerUp, onPointerCancel },
    /** Жест по шапке редактора: тянется так же, нажатие ничего не меняет. */
    head: { onPointerDown: start(false), onPointerMove, onPointerUp, onPointerCancel },
  };
}
