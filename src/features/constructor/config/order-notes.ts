/**
 * Служебные строки, которые оформление дописывает в комментарий заявки. Отдельного поля у заявки для них нет,
 * поэтому сервер отличает их от слов клиента по началу строки (api/orders/_lib/parse.ts).
 */
const WITH_CATALOG = 'Оформлено вместе с заказом каталога № ';
const FILES_IN = 'Файлы для печати от клиента — в заявке № ';

export const ORDER_NOTES = {
  withCatalog: (id: string) => `${WITH_CATALOG}${id}`,
  filesIn: (number: string) => `${FILES_IN}${number}`,
};

export const isOrderNote = (line: string) => line.startsWith(WITH_CATALOG) || line.startsWith(FILES_IN);
