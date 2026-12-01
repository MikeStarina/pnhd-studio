import { DTF_METER } from '@/features/constructor/config/pricing';

const FILM_WIDTH_CM = 50;
const TRANSFER_PRICE = 150;

/** Стоимость плёнки: метры округляются вверх, цена метра зависит от длины заказа, от bulkFrom — ещё минус 10 %. */
const filmPrice = (meters: number) => {
  const { price } = DTF_METER.steps.find(({ upTo }) => meters <= upTo)!;
  return Math.round(meters * price * (meters >= DTF_METER.bulkFrom ? 0.9 : 1));
};

/**
 * Принт: ширина и высота в см, к каждой стороне прибавляется 1 см на поля.
 * Возвращает готовые строки «Подпись: значение» — их разбирает dtf-calculator.tsx.
 */
export const dtfCalculatorFunc = (params: { width: string; height: string; qty: string }) => {
  const width = parseInt(params.width);
  const height = parseInt(params.height);
  const qty = parseInt(params.qty);
  const valid = Boolean(width && height && qty);
  const [shortSide, longSide] = [width + 1, height + 1].sort((a, b) => a - b);
  const fits = valid && shortSide <= FILM_WIDTH_CM;

  const common = {
    printSize: `Размер: ШхВ ${width} х ${height} см.`,
    printOrientation: 'Раскладка: по ширине',
    qty: `Количество: ${qty}  шт.`,
  };

  if (!fits) {
    return {
      ...common,
      filmLength: 'м.',
      printPrice: 'Стоимость печати:  р.',
      transferPrice: 'Стоимость переноса:  р.',
      totalPrice: 'Итоговая стоимость:  р.',
    };
  }

  const rows = Math.ceil(qty / Math.floor(FILM_WIDTH_CM / shortSide));
  const length = (rows * longSide) / 100;
  const film = filmPrice(Math.ceil(length));
  const transfer = qty * TRANSFER_PRICE;

  return {
    ...common,
    filmLength: `Длинна пленки: ${length} м.`,
    printPrice: `Стоимость печати: ${film} р.`,
    transferPrice: `Стоимость переноса: ${transfer} р.`,
    totalPrice: `${film + transfer} р.`,
  };
};
