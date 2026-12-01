// Заглушка Битрикс24 для e2e: принимает вызовы REST, пишет их построчно в журнал (JSON Lines) и отвечает успехом.
// Запуск: node e2e/bitrix-stub.mjs <порт> <файл журнала>
import { appendFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [port, log] = process.argv.slice(2);
writeFileSync(log, '');
/** Дольше двух тиков повторной отправки в тестах (ORDER_RETRY_EVERY_MS в playwright.bitrix.config.ts). */
const SLOW_MS = 15_000;
const RESULT = { 'crm.deal.add': 11 };
/** Контакты по телефону: первый получает id 7, следующие — по порядку. Так проверяется, что повторный клиент не создаёт второй контакт. */
const contacts = new Map();
/** Поля контактов по id: crm.contact.get отдаёт их, crm.contact.update дописывает почту и мессенджеры. */
const cards = new Map();
const result = (method, fields, payload) => {
  if (method === 'crm.contact.add') {
    const id = 7 + contacts.size;
    contacts.set(fields?.PHONE?.[0]?.VALUE ?? `no-phone-${id}`, id);
    cards.set(id, { ID: id, EMAIL: fields?.EMAIL ?? [], IM: fields?.IM ?? [] });
    return id;
  }
  if (method === 'crm.contact.get') return cards.get(Number(payload.id)) ?? { ID: payload.id };
  if (method === 'crm.contact.update') {
    const card = cards.get(Number(payload.id));
    if (card) for (const key of ['EMAIL', 'IM']) card[key] = [...card[key], ...(fields?.[key] ?? [])];
    return true;
  }
  if (method === 'crm.duplicate.findbycomm') {
    const found = (payload.values ?? []).map((v) => contacts.get(v)).filter(Boolean);
    return found.length ? { CONTACT: found } : [];
  }
  return RESULT[method] ?? true;
};

createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', async () => {
    const method = (req.url ?? '').match(/\/([\w.]+)\.json$/)?.[1];
    if (req.method === 'POST' && method) appendFileSync(log, `${JSON.stringify({ method, body: JSON.parse(body || '{}') })}\n`);
    // Файл с «медленный» в имени Битрикс принимает долго — так проверяется приём заявки при медленном Битриксе.
    if (method === 'crm.timeline.comment.add' && (JSON.parse(body || '{}').fields?.FILES ?? []).some(([name]) => /медленный/.test(name))) {
      await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
    }
    // Файл с «слишком-большой» в имени Битрикс «не принимает» — так проверяется судьба недоставленных файлов.
    if (method === 'crm.timeline.comment.add' && (JSON.parse(body || '{}').fields?.FILES ?? []).some(([name]) => /слишком-большой/.test(name))) {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: 'ERROR_FILE_TOO_LARGE', error_description: 'file too large' }));
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    const payload = JSON.parse(body || '{}');
    res.end(JSON.stringify({ result: method ? result(method, payload.fields, payload) : 'ok' }));
  });
}).listen(Number(port));
