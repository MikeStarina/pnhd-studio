'use client';
import { useEffect, useReducer, useRef } from 'react';
import { drawMasked } from '../canvas/masked';
import { buildTemplate, templateFonts, type BuiltLayer, type PrintTemplate } from '../config/templates';
import { FRAME, SHAPES } from '../config/garment-shapes';
import { layersForArea } from '../model/templateLayers';
import { useTintedMockup } from '../canvas/tint';
import { ensureFont, onFontLoaded } from '../model/fonts';
import { drawHollowText } from '../canvas/hollowText';
import { measureText, textFont } from '../model/trim';
import t from './templates.module.css';

/** Размер растра превью и поля вокруг зоны, в которую вписывается композиция. */
const PREVIEW = { w: 360, h: 432, padX: 0.1, padY: 0.07 };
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

/** Рисует слои шаблона в зоне (пиксели холста): тем же измерением текста, что редактор. */
function drawLayers(ctx: CanvasRenderingContext2D, layers: BuiltLayer[], imgs: Array<HTMLImageElement | null>, zone: { x: number; y: number; w: number; h: number }) {
  layers.forEach((l, i) => {
    ctx.save();
    ctx.translate(zone.x + l.x * zone.w, zone.y + l.y * zone.h);
    ctx.rotate((l.rotation * Math.PI) / 180);
    if (l.kind === 'image') {
      const w = l.width * zone.w;
      const h = (w * l.naturalHeight) / l.naturalWidth;
      if (l.mask) drawMasked(ctx, imgs[i]!, { x: 0, y: 0, width: l.naturalWidth, height: l.naturalHeight }, w, h, l.mask);
      else ctx.drawImage(imgs[i]!, 0, 0, w, h);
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
    Promise.all(layers.map((l) => (l.kind === 'image' ? loadImage(l.src) : null))).then((imgs) => {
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
/** Кадр «крупно»: грудь и живот футболки в единицах мокапа, пропорции те же, что у всего кадра. */
const CLOSE = { x: 70, y: 40, w: 260, h: 299 };
/** Рабочий холст принта — один на все превью: рисование синхронное, холст не делят во времени. */
let printCanvas: HTMLCanvasElement | null = null;

/**
 * Шаблон на футболке: мокап в цвете ткани, принт в зоне печати той стороны, куда шаблон ставится (перед или спина),
 * такого же размера и на том же месте, что и в конструкторе; складки ткани ложатся поверх принта.
 */
export function TemplateOnGarment({ tpl, hex, light, label, close = false, onDark = false }: {
  tpl: PrintTemplate; hex: string; light: boolean; label?: string;
  /** Крупно: без рукавов и низа, принт виден лучше. */
  close?: boolean;
  /** Превью стоит на тёмном фоне: без мокапа принт рисуется светлым. */
  onDark?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, redraw] = useReducer((n: number) => n + 1, 0);
  const side = tpl.side ?? 'front';
  const shape = SHAPES.tshirt_regular;
  const mockupUrl = shape.images[side];
  const mockup = useTintedMockup(mockupUrl, hex);
  useEffect(() => {
    const off = onFontLoaded(redraw);
    for (const f of templateFonts(tpl)) ensureFont(f.family, f.bold, f.italic, f.text).catch(() => {});
    return off;
  }, [tpl]);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    // Пока готовится мокап другой стороны или другого цвета, хук отдаёт прежний: на нём принт не рисуем.
    if (!ctx || (mockup && (mockup.url !== mockupUrl || mockup.hex !== hex))) return;
    let stale = false;
    const [W, H] = [FRAME.w * GARMENT_PX, FRAME.h * GARMENT_PX];
    const pa = shape.areas[side];
    const zone = { x: pa.x * W, y: pa.y * H, w: pa.width * W, h: pa.height * H };
    // Мокапа нет (грузится или не загрузился) — принт рисуем один, в цветах под фон превью.
    const layers = layersForArea(tpl, pa, side, mockup ? light : !onDark);
    Promise.all(layers.map((l) => (l.kind === 'image' ? loadImage(l.src) : null))).then((imgs) => {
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
      const view = close ? CLOSE : { x: 0, y: 0, w: FRAME.w, h: FRAME.h };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, view.w * GARMENT_PX, view.h * GARMENT_PX);
      ctx.setTransform(GARMENT_PX, 0, 0, GARMENT_PX, -view.x * GARMENT_PX, -view.y * GARMENT_PX);
      if (mockup) ctx.drawImage(mockup.garment, 0, 0, FRAME.w, FRAME.h);
      ctx.drawImage(print, 0, 0, FRAME.w, FRAME.h);
    }).catch(() => {});
    return () => { stale = true; };
  }, [tpl, hex, light, onDark, mockup, mockupUrl, side, shape, tick, close]);
  return (
    <canvas
      ref={ref}
      className={t.garment}
      width={(close ? CLOSE.w : FRAME.w) * GARMENT_PX}
      height={(close ? CLOSE.h : FRAME.h) * GARMENT_PX}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    />
  );
}
