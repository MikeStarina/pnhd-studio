/**
 * Файлы для печати, которые клиент прикладывает к заявке сам: макеты в PDF, AI, PSD и т. п.
 * Одни правила для формы (что выбрать) и для сервера (что принять). Сервер дополнительно проверяет содержимое.
 */
export const PRINT_FILES = {
  /** Расширения, которые принимаем. */
  ext: ['pdf', 'ai', 'eps', 'ps', 'psd', 'psb', 'cdr', 'tif', 'tiff', 'png', 'jpg', 'jpeg', 'webp', 'svg', 'zip', 'rar', 'heic', 'heif'],
  maxCount: 10,
  /** Предел одного файла: больше Битрикс через вебхук не принимает надёжно, а бот Telegram — вовсе. */
  maxMb: 50,
  /** Предел всех файлов вместе: сервер принимает заявку до 300 МБ, остальное — место для макетов и картинок изделия. */
  totalMb: 150,
} as const;

/** HEIC в списке поля нет намеренно: без него iPhone сам отдаёт фото в JPG. Перетащить HEIC в поле можно. */
export const PRINT_FILES_ACCEPT = PRINT_FILES.ext.filter((x) => !x.startsWith('hei')).map((x) => `.${x}`).join(',');

export const fileExt = (name: string) => name.match(/\.([^.]+)$/)?.[1].toLowerCase() ?? '';

/** Почему файл не подходит — текст для клиента; пустая строка — подходит. */
export function printFileProblem(file: File): string {
  if (!(PRINT_FILES.ext as readonly string[]).includes(fileExt(file.name))) return `${file.name}: такой формат не принимаем`;
  if (file.size === 0) return `${file.name}: пустой файл`;
  if (file.size > PRINT_FILES.maxMb * 1024 * 1024) return `${file.name}: больше ${PRINT_FILES.maxMb} МБ — пришли его менеджеру ссылкой`;
  return '';
}

/** Файл нельзя прочитать: после выбора его изменили, перенесли или удалили. Отправка с ним сорвалась бы при каждом повторе. */
export const isStale = (file: File): Promise<boolean> => file.slice(0, 1).arrayBuffer().then(() => false, () => true);
