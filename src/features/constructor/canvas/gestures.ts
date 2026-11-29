import type Konva from 'konva';
import { fitsPrintLimit } from '../model/pricing';

/** Прилипание поворота к 0/90/180/270°, градусы (общее для ручки поворота и жеста двумя пальцами). */
export const SNAP_DEG = 5;

export interface Pt { x: number; y: number }

const deg = (rad: number) => (rad * 180) / Math.PI;

/** Рост габарита, который не считается ростом: погрешность замера. */
const GROW_EPS_CM = 0.01;

/**
 * Прямоугольник узла в его собственных осях (до поворота и масштаба). У фото и текста это 0,0,width,height;
 * у группы готового принта своей ширины нет — берём габарит её слоёв в осях группы.
 */
export function localRect(node: Konva.Node): { x: number; y: number; width: number; height: number } {
  if (node.getType() === 'Group') return node.getClientRect({ relativeTo: node as Konva.Container, skipShadow: true, skipStroke: true });
  return { x: 0, y: 0, width: node.width(), height: node.height() };
}

/** Точка середины узла в координатах холста. */
export function centerOf(node: Konva.Node): Pt {
  const r = localRect(node);
  return node.getAbsoluteTransform().point({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
}

/** Сдвигает узел так, чтобы его середина вернулась в точку `center` (после поворота или масштаба). */
export function keepCenter(node: Konva.Node, center: Pt) {
  const parent = node.getParent();
  if (!parent) return;
  const inv = parent.getAbsoluteTransform().copy().invert();
  const now = inv.point(centerOf(node));
  const want = inv.point(center);
  node.position({ x: node.x() + want.x - now.x, y: node.y() + want.y - now.y });
}

/** Поворот в (-180, 180] с мягкой привязкой к прямым углам. */
export function snapRotation(r: number): number {
  let v = ((r % 360) + 540) % 360 - 180;
  for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(v - s) <= SNAP_DEG) v = s === -180 ? 180 : s;
  return v;
}

/** Множитель масштаба, ниже которого принт не сжимается (minPx на экране по меньшей стороне). */
export function minScale(node: Konva.Node, minPx: number): number {
  const view = node.getAbsoluteScale().x / (node.scaleX() || 1);
  const r = localRect(node);
  return minPx / Math.max(1e-6, Math.min(r.width, r.height) * view);
}

/** Габарит всего принта стороны, см. */
export type PrintExtent = () => { wCm: number; hCm: number };

/**
 * Масштаб для жеста: want, но не дальше, чем позволяет самый крупный лист печати. Принт стороны уже больше листа
 * (элементы разнесены) — слой растягивается, пока общий габарит не растёт. Уменьшать можно всегда. Центр принта — в `center`.
 */
export function fitScale(node: Konva.Node, want: number, center: Pt, extent?: PrintExtent): number {
  const cur = node.scaleX();
  if (!extent || want <= cur) return want;
  const measure = (s: number) => {
    node.scale({ x: s, y: s });
    keepCenter(node, center);
    return extent();
  };
  const base = measure(cur);
  const ok = (s: number) => {
    const e = measure(s);
    return fitsPrintLimit(e.wCm, e.hCm, 0) || (e.wCm <= base.wCm + GROW_EPS_CM && e.hCm <= base.hCm + GROW_EPS_CM);
  };
  if (ok(want)) return want;
  let [lo, hi] = [cur, want];
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Жест двумя пальцами над узлом: расстояние между пальцами — масштаб, угол между ними — поворот.
 * Пишет только в узел (как ручки), центр принта остаётся на месте. Точки — в координатах контейнера холста.
 * Возвращает функцию обновления по текущим позициям пальцев.
 */
export function startPinch(node: Konva.Node, a: Pt, b: Pt, minPx: number, extent?: PrintExtent) {
  const center = centerOf(node);
  const dist0 = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
  const angle0 = deg(Math.atan2(b.y - a.y, b.x - a.x));
  const rotation0 = node.rotation();
  const scale0 = node.scaleX() || 1;
  return (p: Pt, q: Pt) => {
    const k = Math.hypot(q.x - p.x, q.y - p.y) / dist0;
    node.rotation(snapRotation(rotation0 + deg(Math.atan2(q.y - p.y, q.x - p.x)) - angle0));
    const s = fitScale(node, Math.max(scale0 * k, minScale(node, minPx) * scale0), center, extent);
    node.scale({ x: s, y: s });
    keepCenter(node, center);
    node.getLayer()?.batchDraw();
    node.fire('pinch');
  };
}
