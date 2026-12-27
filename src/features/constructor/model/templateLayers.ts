import { FRAME } from '../config/garment-shapes';
import { printAreaFor } from '../config/print-areas';
import { buildTemplate, compositionWidth, templateFonts, type BuiltLayer, type PrintTemplate } from '../config/templates';
import { ensureFont } from './fonts';
import { START_MAX_CM, startTop } from './placement';
import type { Garment, PrintArea, Side } from './types';

/**
 * Слои шаблона для зоны печати выбранной стороны изделия: композиция вписывается в зону целиком.
 * Сначала грузит шрифты шаблона: по ним меряются надписи у края и буквы под фото.
 */
export async function templateLayers(tpl: PrintTemplate, garment: Garment, side: Side, light: boolean): Promise<BuiltLayer[]> {
  await Promise.all(templateFonts(tpl).map((f) => ensureFont(f.family, f.bold, f.italic, f.text).catch(() => {})));
  return layersForArea(tpl, printAreaFor(garment, side), side, light);
}

const maxWidthOf = (tpl: PrintTemplate, pa: PrintArea) => Math.min(START_MAX_CM, tpl.maxCm ?? Infinity) / pa.widthCm;
const aspectOf = (pa: PrintArea) => (pa.height * FRAME.h) / (pa.width * FRAME.w);

/** Слои шаблона в зоне печати: размер и место — как у нового принта (не шире START_MAX_CM и maxCm шаблона, под горловиной). */
export function layersForArea(tpl: PrintTemplate, pa: PrintArea, side: Side, light: boolean): BuiltLayer[] {
  return buildTemplate(tpl, aspectOf(pa), light, { maxWidth: maxWidthOf(tpl, pa), top: startTop(pa, side) });
}

/** Размер принта на изделии без измерения шрифтов: по нему считается цена на витрине (в том числе на сервере). */
export function templateSizeCm(tpl: PrintTemplate, pa: PrintArea) {
  const unit = compositionWidth(tpl, aspectOf(pa), maxWidthOf(tpl, pa)) * pa.widthCm;
  const ink = tpl.ink ?? { w: 1, h: tpl.height };
  return { wCm: unit * ink.w, hCm: unit * ink.h };
}
