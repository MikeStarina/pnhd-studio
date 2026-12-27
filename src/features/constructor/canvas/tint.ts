'use client';
import { useEffect, useState } from 'react';
import { hexToRgb } from '../model/color';

/**
 * Перекраска серых мокапов. Пиксель s = яркость/128:
 *   s ≤ 1 → цвет × s (складки и тени), s > 1 → цвет к белому (блики).
 * На светлой ткани складки глубже (FOLD_DEPTH): иначе белая вещь выглядит плоской.
 * «Тень» для принта — чёрный с альфой (1 − s): рисуется поверх принта в режиме source-atop,
 * это эквивалент умножения на s, но только там, где есть принт.
 */
const baseCache = new Map<string, Promise<ImageData>>();
const tintCache = new Map<string, HTMLCanvasElement>();
const shadeCache = new Map<string, HTMLCanvasElement>();
const shadowCache = new Map<string, HTMLCanvasElement>();
/** Во сколько раз углубляются складки на белом; на чёрном — без изменений, между ними — по яркости цвета. */
const FOLD_DEPTH = 0.6;
/** Тень вещи на фоне, в пикселях мокапа: близкая сажает вещь на фон, дальняя даёт объём. */
const SHADOWS = [{ y: 10, blur: 16, alpha: 0.14 }, { y: 34, blur: 68, alpha: 0.18 }];
/** Тень размыта, ей хватает четверти размера мокапа. */
const SHADOW_SCALE = 0.25;
/**
 * Сколько перекрасок и исходников держим: каждая — холст или пиксели размером с мокап (около 6,6 МБ).
 * Десять перекрасок — все стороны изделия и шнурки капюшона в двух цветах; давние вытесняются. Вытесненный холст остаётся у того,
 * кто его уже показывает, и освобождается вместе с ним.
 */
const TINT_KEEP = 10;
const BASE_KEEP = 4;
type Tinted = { url: string; hex: string; garment: HTMLCanvasElement; shade: HTMLCanvasElement; shadow: HTMLCanvasElement };
/** Перекраски в работе: одновременные запросы одного мокапа и цвета ждут один расчёт, а не считают каждый свой. */
const tintJobs = new Map<string, Promise<Tinted>>();

function loadBase(url: string): Promise<ImageData> {
  let p = baseCache.get(url);
  if (p) {
    // Свежий исходник — в конец очереди на вытеснение.
    baseCache.delete(url);
    baseCache.set(url, p);
  } else {
    p = new Promise((resolve, reject) => {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        resolve(ctx.getImageData(0, 0, c.width, c.height));
      };
      img.onerror = reject;
      img.src = url;
    });
    baseCache.set(url, p);
    for (const old of [...baseCache.keys()].slice(0, -BASE_KEEP)) baseCache.delete(old);
    // Ошибку загрузки не кэшируем — следующая попытка загрузит мокап заново.
    p.catch(() => baseCache.delete(url));
  }
  return p;
}

function toCanvas(data: Uint8ClampedArray<ArrayBuffer>, w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.putImageData(new ImageData(data, w, h), 0, 0);
  return c;
}

/** Тень по контуру вещи без самой вещи: рисунок уводим за край холста, на холст попадает только его тень. */
function castShadow(garment: HTMLCanvasElement) {
  const c = document.createElement('canvas');
  c.width = Math.round(garment.width * SHADOW_SCALE);
  c.height = Math.round(garment.height * SHADOW_SCALE);
  const ctx = c.getContext('2d')!;
  for (const { y, blur, alpha } of SHADOWS) {
    ctx.shadowColor = `rgba(0, 0, 0, ${alpha})`;
    ctx.shadowBlur = blur * SHADOW_SCALE;
    ctx.shadowOffsetX = c.width * 2;
    ctx.shadowOffsetY = y * SHADOW_SCALE;
    ctx.drawImage(garment, -c.width * 2, 0, c.width, c.height);
  }
  return c;
}

/** Готовая перекраска из кэша — без ожидания. */
function tinted(url: string, hex: string): Tinted | null {
  const key = `${url}|${hex}`;
  const garment = tintCache.get(key);
  if (!garment) return null;
  // Нужная перекраска — в конец очереди на вытеснение.
  tintCache.delete(key);
  tintCache.set(key, garment);
  return { url, hex, garment, shade: shadeCache.get(url)!, shadow: shadowCache.get(url)! };
}

/** Кладёт перекраску в кэш и вытесняет давние; маска складок и тень мокапа живут, пока есть хоть одна его перекраска. */
function remember(key: string, garment: HTMLCanvasElement) {
  tintCache.set(key, garment);
  for (const old of [...tintCache.keys()].slice(0, -TINT_KEEP)) tintCache.delete(old);
  const urls = new Set([...tintCache.keys()].map((k) => k.slice(0, k.lastIndexOf('|'))));
  for (const url of [...shadeCache.keys()]) if (!urls.has(url)) { shadeCache.delete(url); shadowCache.delete(url); }
}

function tint(url: string, hex: string): Promise<Tinted> {
  const key = `${url}|${hex}`;
  const hit = tinted(url, hex);
  if (hit) return Promise.resolve(hit);
  const running = tintJobs.get(key);
  if (running) return running;
  const job = paint(url, hex, key);
  tintJobs.set(key, job);
  const done = () => tintJobs.delete(key);
  job.then(done, done);
  return job;
}

async function paint(url: string, hex: string, key: string): Promise<Tinted> {
  const base = await loadBase(url);
  const rgb = hexToRgb(hex);
  const src = base.data;
  const depth = 1 + FOLD_DEPTH * (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  const folds = Array.from({ length: 129 }, (_, v) => (v / 128) ** depth);
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const s = folds[src[i]] ?? src[i] / 128;
    for (let k = 0; k < 3; k++) {
      const c = rgb[k];
      out[i + k] = s <= 1 ? c * s : c + (255 - c) * (s - 1);
    }
    out[i + 3] = src[i + 3];
  }
  const garment = toCanvas(out, base.width, base.height);

  if (!shadeCache.has(url)) {
    const sh = new Uint8ClampedArray(src.length);
    for (let i = 0; i < src.length; i += 4) {
      const s = Math.min(1, src[i] / 128);
      sh[i + 3] = Math.round((1 - s) * 255 * (src[i + 3] / 255));
    }
    shadeCache.set(url, toCanvas(sh, base.width, base.height));
  }
  const shade = shadeCache.get(url)!;
  if (!shadowCache.has(url)) shadowCache.set(url, castShadow(garment));
  const shadow = shadowCache.get(url)!;
  remember(key, garment);
  return { url, hex, garment, shade, shadow };
}

/**
 * Заранее готовит остальные стороны изделия в текущем цвете — по одной, когда браузер свободен.
 * Иначе первая смена стороны ждёт загрузку и перекраску мокапа (сотни мс на телефоне), и поворот подвисает.
 * Возвращает отмену.
 */
export function prefetchTints(urls: string[], hex: string): () => void {
  let alive = true;
  const queue = urls.filter((u) => !tintCache.has(`${u}|${hex}`));
  const idle = (cb: () => void) => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(cb, { timeout: 1500 });
    else window.setTimeout(cb, 120);
  };
  const next = () => {
    const url = queue.shift();
    if (!alive || !url) return;
    tint(url, hex).catch(() => {}).finally(() => alive && idle(next));
  };
  idle(next);
  return () => { alive = false; };
}

/**
 * Окрашенный мокап и маска складок. null — пока грузится или мокапа нет.
 * Пока готовится новый мокап, возвращается прежний; `url` и `hex` в результате говорят, чей он.
 * Уже посчитанный мокап отдаётся с первого рендера.
 */
export function useTintedMockup(url: string | null, hex: string) {
  const [res, setRes] = useState<Tinted | null>(() => (url ? tinted(url, hex) : null));
  useEffect(() => {
    if (!url) return setRes(null);
    let alive = true;
    tint(url, hex).then((r) => alive && setRes(r)).catch(() => alive && setRes(null));
    return () => { alive = false; };
  }, [url, hex]);
  return res;
}

/** Светлый ли цвет — для контраста рамок и текста по умолчанию. */
export function isLight(hex: string) {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

/**
 * Тон подсветки пустой зоны по цвету ткани:
 * light — светлые ткани, dark — тёмные и приглушённые, vivid — насыщенные средние (бордовый, фуксия, красный):
 * салатовый поверх них смешивается в коричневый, поэтому для них подсветка белая.
 */
export type ZoneTone = 'light' | 'dark' | 'vivid';
export function zoneTone(hex: string): ZoneTone {
  const [r, g, b] = hexToRgb(hex);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum > 150) return 'light';
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const sat = max === 0 ? 0 : (max - min) / max;
  return sat > 0.45 && lum > 50 ? 'vivid' : 'dark';
}
