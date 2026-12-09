/**
 * Рваный нижний край бумаги, как на лендинге Creative Fire Department: clip-path с зубцами.
 * Зубцы псевдослучайные, но одинаковые при каждой отрисовке (seed), иначе сервер и браузер разошлись бы.
 */
export const tornEdge = (seed = 7, teeth = 28, depth = 14): string => {
  let state = seed;
  const next = () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
  const points = Array.from({ length: teeth + 1 }, (_, index) => {
    const x = (index / teeth) * 100;
    const y = Math.round(next() * depth);
    return `${x.toFixed(2)}% calc(100% - ${y}px)`;
  });
  return `polygon(0 0, 100% 0, ${points.reverse().join(', ')})`;
};
