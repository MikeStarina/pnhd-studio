export const formatPhone = (value: string): string => {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  // Первая 7 или 8 — код страны: в уже отформатированном «+7…», в первой набранной цифре и в полном номере из 11 цифр.
  // В номере из 10 цифр она часть кода города: «812 123-45-67».
  const prefixed = /^[78]/.test(digits) && (value.trim().startsWith('+7') || digits.length === 1 || digits.length > 10);
  const national = (prefixed ? digits.slice(1) : digits).slice(0, 10);
  const [a, b, c, d] = [national.slice(0, 3), national.slice(3, 6), national.slice(6, 8), national.slice(8, 10)];
  // Скобку закрываем вместе со следующей цифрой: иначе её не стереть — формат тут же дописал бы её обратно.
  return `+7${a ? ` (${a}` : ''}${b ? `) ${b}` : ''}${c ? `-${c}` : ''}${d ? `-${d}` : ''}`;
};
