import { FRAME } from '../config/garment-shapes';
import { printAreaFor } from '../config/print-areas';
import { buildTemplate, templateFonts, type BuiltLayer, type PrintTemplate } from '../config/templates';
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

/** Слои шаблона в зоне печати: размер и место — как у нового принта (не шире START_MAX_CM и maxCm шаблона, под горловиной). */
export function layersForArea(tpl: PrintTemplate, pa: PrintArea, side: Side, light: boolean): BuiltLayer[] {
  const maxWidth = Math.min(START_MAX_CM, tpl.maxCm ?? Infinity) / pa.widthCm;
  return buildTemplate(tpl, (pa.height * FRAME.h) / (pa.width * FRAME.w), light, { maxWidth, top: startTop(pa, side) });
}
