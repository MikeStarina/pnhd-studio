import { sidesFor } from '../config/print-areas';
import type { PrintTemplate } from '../config/templates';
import { useConstructor } from './store';
import { templateLayers } from './templateLayers';
import type { Garment, Side } from './types';

/** Сторона, на которую встанет шаблон: свой шаблон для спины — на спину, если она есть у модели, остальные — на текущую. */
export const templateSide = (tpl: PrintTemplate, garment: Garment, side: Side): Side =>
  (tpl.side && sidesFor(garment).includes(tpl.side) ? tpl.side : side);

/** Ставит шаблон на изделие и переключает на его сторону. */
export async function placeTemplate(tpl: PrintTemplate, garment: Garment, light: boolean) {
  const st = useConstructor.getState();
  const side = templateSide(tpl, garment, st.side);
  if (side !== st.side) st.setSide(side);
  const layers = await templateLayers(tpl, garment, side, light);
  // Пока грузились шрифты, человек мог сменить модель: слои посчитаны под зону прежней, на новую их не ставим.
  if (useConstructor.getState().garmentId !== garment.id) return false;
  // Сторону передаём явно: за это же время её могли переключить.
  st.applyTemplate(layers, side);
  return true;
}
