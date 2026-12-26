/**
 * Служебные строки, которые оформление дописывает в комментарий заявки. Отдельного поля у заявки для них нет,
 * поэтому сервер отличает их от слов клиента по началу строки (api/orders/_lib/parse.ts).
 */
const WITH_CATALOG = 'Оформлено вместе с заказом каталога № ';
const FILES_IN = 'Файлы для печати от клиента — в заявке № ';
const PART = 'Большой заказ: часть ';

export const ORDER_NOTES = {
  withCatalog: (id: string) => `${WITH_CATALOG}${id}`,
  filesIn: (number: string) => `${FILES_IN}${number}`,
  /** first — номер первой заявки; у самой первой его нет: номера следующих ещё не выданы. */
  part: (part: number, total: number, first?: string) =>
    `${PART}${part} из ${total}, ${first ? `начало в заявке № ${first}` : 'продолжение в следующей заявке'}`,
};

export const isOrderNote = (line: string) => [WITH_CATALOG, FILES_IN, PART].some((note) => line.startsWith(note));
