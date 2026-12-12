import { FRAME } from '../config/garment-shapes';
import { printAreaFor } from '../config/print-areas';
import { buildTemplate, templateFonts, type BuiltLayer, type PrintTemplate } from '../config/templates';
import { ensureFont } from './fonts';
import { START_MAX_CM, startTop } from './placement';
import type { Garment, Side } from './types';

/**
 * Слои шаблона для зоны печати выбранной стороны изделия: композиция вписывается в зону целиком.
 * Сначала грузит шрифты шаблона: по ним меряются надписи у края и буквы под фото.
 */
export async function templateLayers(tpl: PrintTemplate, garment: Garment, side: Side, light: boolean): Promise<BuiltLayer[]> {
  await Promise.all(templateFonts(tpl).map((f) => ensureFont(f.family, f.bold, f.italic, f.text).catch(() => {})));
  const pa = printAreaFor(garment, side);
  return buildTemplate(tpl, (pa.height * FRAME.h) / (pa.width * FRAME.w), light, { maxWidth: Math.min(START_MAX_CM, tpl.maxCm ?? Infinity) / pa.widthCm, top: startTop(pa, side) });
}
