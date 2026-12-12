'use client';
import { useEffect, useReducer, useRef } from 'react';
import { drawMasked } from '../canvas/masked';
import { buildTemplate, templateFonts, type PrintTemplate } from '../config/templates';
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

/**
 * Превью шаблона — те же слои, что попадут на холст, нарисованные тем же измерением текста (measureText):
 * дуга, графика и места под фото выглядят как в редакторе.
 */
export function TemplatePreview({ tpl, hex, light }: { tpl: PrintTemplate; hex: string; light: boolean }) {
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
      layers.forEach((l, i) => {
        ctx.save();
        ctx.translate(zx + l.x * zw, zy + l.y * zh);
        ctx.rotate((l.rotation * Math.PI) / 180);
        if (l.kind === 'image') {
          const w = l.width * zw;
          const h = (w * l.naturalHeight) / l.naturalWidth;
          if (l.mask) drawMasked(ctx, imgs[i]!, { x: 0, y: 0, width: l.naturalWidth, height: l.naturalHeight }, w, h, l.mask);
          else ctx.drawImage(imgs[i]!, 0, 0, w, h);
        } else {
          const fontPx = l.fontSize * zw;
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
    }).catch(() => {});
    return () => { stale = true; };
  }, [tpl, light, tick]);
  return (
    <div className={t.preview} style={{ background: hex }}>
      <canvas ref={ref} className={t.canvas} width={PREVIEW.w} height={PREVIEW.h} aria-hidden />
    </div>
  );
}

