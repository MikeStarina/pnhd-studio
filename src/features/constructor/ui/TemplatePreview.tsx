'use client';
import { useEffect, useReducer, useRef } from 'react';
import { drawMasked } from '../canvas/masked';
import { buildTemplate, templateFonts, type BuiltLayer, type PrintTemplate } from '../config/templates';
import { sampleSrc } from '../config/template-samples';
import { FRAME, SHAPES, type ShapeId } from '../config/garment-shapes';
import { layersForArea } from '../model/templateLayers';
import { drawMono } from '../canvas/mono';
import { useTintedMockup } from '../canvas/tint';
import { ensureFont, onFontLoaded } from '../model/fonts';
import { drawHollowText } from '../canvas/hollowText';
import { coverCrop } from '../model/slot';
import { measureText, textFont, type CropRect } from '../model/trim';
import t from './templates.module.css';

/** Размер растра превью и поля вокруг зоны, в которую вписывается композиция. */
const PREVIEW = { w: 360, h: 432, padX: 0.1, padY: 0.07 };
/** Доля верхнего поля, которая остаётся при обрезке образца: 1 — ровно по центру. */
const FACE_SHIFT = 0.6;
const images = new Map<string, Promise<HTMLImageElement>>();
const loadImage = (src: string) => {
  let p = images.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
};

/** Картинки слоёв по порядку: в местах под фото — образцы; образец не загрузился — заглушка. */
function loadLayerImages(tpl: PrintTemplate, layers: BuiltLayer[]) {
  const slots = layers.filter((l) => l.kind === 'image' && l.placeholder);
  return Promise.all(layers.map((l) => {
    if (l.kind !== 'image') return null;
    const sample = l.placeholder ? sampleSrc(tpl.id, slots.indexOf(l)) : null;
    return sample ? loadImage(sample).catch(() => loadImage(l.src)) : loadImage(l.src);
  }));
}

/** Рисует слои шаблона в зоне (пиксели холста): тем же измерением текста, что редактор. */
function drawLayers(ctx: CanvasRenderingContext2D, layers: BuiltLayer[], imgs: Array<HTMLImageElement | null>, zone: { x: number; y: number; w: number; h: number }) {
  layers.forEach((l, i) => {
    ctx.save();
    ctx.translate(zone.x + l.x * zone.w, zone.y + l.y * zone.h);
    ctx.rotate((l.rotation * Math.PI) / 180);
    if (l.kind === 'image') {
      const w = l.width * zone.w;
      const h = (w * l.naturalHeight) / l.naturalWidth;
      const img = imgs[i]!;
      const cover = l.placeholder ? coverCrop(img.naturalWidth, img.naturalHeight, h / w) : null;
      // Образец в месте под фото обрезается под окно со сдвигом вверх: лица — в верхней половине снимка.
      const crop = cover ? { ...cover, y: cover.y * FACE_SHIFT } : { x: 0, y: 0, width: l.naturalWidth, height: l.naturalHeight };
      const paint = (pic: CanvasImageSource, src: CropRect) => {
        if (l.mask) drawMasked(ctx, pic, src, w, h, l.mask);
        else if (cover) ctx.drawImage(pic, src.x, src.y, src.width, src.height, 0, 0, w, h);
        else ctx.drawImage(pic, 0, 0, w, h);
      };
      // Образец (jpg) в чёрно-белом месте — чёрно-белый, заглушка — как есть.
      if (l.mono && !img.src.startsWith('data:')) drawMono(ctx, img, crop, w, h, false, paint);
      else paint(img, crop);
    } else {
      const fontPx = l.fontSize * zone.w;
      const box = measureText(l.text, l, fontPx);
      ctx.translate(-box.width / 2, -box.height / 2);
      ctx.font = textFont(l, fontPx);
      ctx.textAlign = box.centered ? 'center' : 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = l.fill;
      ctx.strokeStyle = l.fill;
      ctx.lineWidth = box.stroke;
      ctx.lineJoin = 'round';
      const put = (o: CanvasRenderingContext2D, mode: 'stroke' | 'fill') => {
        for (const it of box.items) {
          o.save();
          o.translate(it.x, it.y);
          o.rotate(it.rot);
          if (mode === 'stroke') o.strokeText(it.text, 0, 0);
          else o.fillText(it.text, 0, 0);
          o.restore();
        }
      };
      if (l.hollow) drawHollowText(ctx, box.stroke, box, put);
      else put(ctx, 'fill');
    }
    ctx.restore();
  });
}

/**
 * Превью шаблона — те же слои, что попадут на холст, нарисованные тем же измерением текста (measureText):
 * дуга, графика и места под фото выглядят как в редакторе.
 */
export function TemplatePreview({ tpl, hex, light, selected = false }: { tpl: PrintTemplate; hex: string; light: boolean; selected?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, redraw] = useReducer((n: number) => n + 1, 0);
  // Шрифты шаблона грузим сразу; после загрузки перерисовываем.
  useEffect(() => {
    const off = onFontLoaded(redraw);
    for (const f of templateFonts(tpl)) ensureFont(f.family, f.bold, f.italic, f.text).catch(() => {});
    return off;
  }, [tpl]);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    let stale = false;
    const zw = PREVIEW.w * (1 - PREVIEW.padX * 2);
    const maxH = PREVIEW.h * (1 - PREVIEW.padY * 2);
    // Зона превью — по высоте композиции, но не выше карточки; стоит по центру.
    const aspect = Math.min(maxH / zw, tpl.height / 0.9);
    const zh = zw * aspect;
    const zx = (PREVIEW.w - zw) / 2;
    const zy = (PREVIEW.h - zh) / 2;
    const layers = buildTemplate(tpl, aspect, light);
    loadLayerImages(tpl, layers).then((imgs) => {
      if (stale) return;
      ctx.clearRect(0, 0, PREVIEW.w, PREVIEW.h);
      drawLayers(ctx, layers, imgs, { x: zx, y: zy, w: zw, h: zh });
    }).catch(() => {});
    return () => { stale = true; };
  }, [tpl, light, tick]);
  return (
    <span className={t.preview} style={{ background: hex }} data-selected={selected || undefined}>
      <canvas ref={ref} className={t.canvas} width={PREVIEW.w} height={PREVIEW.h} aria-hidden />
    </span>
  );
}

/** Растр превью на изделии: кадр мокапа ×2 — чётко на экранах с плотными пикселями. */
const GARMENT_PX = 2;
const LARGE_PX = 3;
/** Кадр «крупно» занимает карточку целиком — растр плотнее. */
const CLOSE_PX = 4;
/** Кадр «крупно»: грудь и живот изделия в единицах мокапа, пропорции те же, что у всего кадра. */
const CLOSE = { x: 105, w: 190, h: 218.5 };
/** Верх этого кадра: у худи зона печати ниже капюшона, у шоппера — ниже ручек. */
const CLOSE_TOP: Record<ShapeId, number> = {
  tshirt_regular: 55, tshirt_oversize: 55, longsleeve: 55, sweatshirt: 55, hoodie: 105, ziphoodie: 105, totebag: 190,
};
/** Рабочий холст принта — один на все превью: рисование синхронное, холст не делят во времени. */
let printCanvas: HTMLCanvasElement | null = null;

/**
 * Шаблон на изделии: мокап в цвете ткани, принт в зоне печати той стороны, куда шаблон ставится (перед или спина),
 * такого же размера и на том же месте, что и в конструкторе; складки ткани ложатся поверх принта.
 */
export function TemplateOnGarment({ tpl, shapeId = 'tshirt_regular', hex, light, label, close = false, large = false, onDark = false }: {
  tpl: PrintTemplate; shapeId?: ShapeId; hex: string; light: boolean; label?: string;
  /** Крупно: без рукавов и низа, принт виден лучше. */
  close?: boolean;
  /** Вещь целиком стоит крупно (баннер): холст плотнее. */
  large?: boolean;
  /** Превью стоит на тёмном фоне: без мокапа принт рисуется светлым. */
  onDark?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, redraw] = useReducer((n: number) => n + 1, 0);
  const px = close ? CLOSE_PX : large ? LARGE_PX : GARMENT_PX;
  const side = tpl.side ?? 'front';
  const shape = SHAPES[shapeId];
  const mockupUrl = shape.images[side];
  const mockup = useTintedMockup(mockupUrl, hex);
  const overUrl = shape.over?.[side] ?? null;
  const over = useTintedMockup(overUrl, hex);
  useEffect(() => {
    const off = onFontLoaded(redraw);
    for (const f of templateFonts(tpl)) ensureFont(f.family, f.bold, f.italic, f.text).catch(() => {});
    return off;
  }, [tpl]);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    // Пока готовится мокап другой стороны или другого цвета, хук отдаёт прежний: на нём принт не рисуем.
    if (!ctx || (mockup && (mockup.url !== mockupUrl || mockup.hex !== hex))) return;
    if (mockup && overUrl && (over?.url !== overUrl || over.hex !== hex)) return;
    let stale = false;
    const [W, H] = [FRAME.w * px, FRAME.h * px];
    const pa = shape.areas[side]!;
    const zone = { x: pa.x * W, y: pa.y * H, w: pa.width * W, h: pa.height * H };
    // Мокапа нет (грузится или не загрузился) — принт рисуем один, в цветах под фон превью.
    const layers = layersForArea(tpl, pa, side, mockup ? light : !onDark);
    loadLayerImages(tpl, layers).then((imgs) => {
      if (stale) return;
      const print = printCanvas ??= document.createElement('canvas');
      // Присваивание размера очищает холст и сбрасывает режим наложения.
      print.width = W;
      print.height = H;
      const pc = print.getContext('2d')!;
      drawLayers(pc, layers, imgs, zone);
      if (mockup) {
        pc.globalCompositeOperation = 'source-atop';
        pc.drawImage(mockup.shade, 0, 0, W, H);
      }
      const view = close ? { ...CLOSE, y: CLOSE_TOP[shapeId] } : { x: 0, y: 0, w: FRAME.w, h: FRAME.h };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, view.w * px, view.h * px);
      ctx.setTransform(px, 0, 0, px, -view.x * px, -view.y * px);
      if (mockup) {
        ctx.drawImage(mockup.shadow, 0, 0, FRAME.w, FRAME.h);
        ctx.drawImage(mockup.garment, 0, 0, FRAME.w, FRAME.h);
      }
      ctx.drawImage(print, 0, 0, FRAME.w, FRAME.h);
      if (mockup && over) ctx.drawImage(over.garment, 0, 0, FRAME.w, FRAME.h);
    }).catch(() => {});
    return () => { stale = true; };
  }, [tpl, hex, light, onDark, mockup, mockupUrl, over, overUrl, side, shape, shapeId, tick, close, px]);
  return (
    <canvas
      ref={ref}
      className={t.garment}
      width={(close ? CLOSE.w : FRAME.w) * px}
      height={(close ? CLOSE.h : FRAME.h) * px}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    />
  );
}
