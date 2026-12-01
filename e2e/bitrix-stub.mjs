// Заглушка Битрикс24 для e2e: принимает вызовы REST, пишет их построчно в журнал (JSON Lines) и отвечает успехом.
// Запуск: node e2e/bitrix-stub.mjs <порт> <файл журнала>
import { appendFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [port, log] = process.argv.slice(2);
writeFileSync(log, '');
/** Дольше двух тиков повторной отправки в тестах (ORDER_RETRY_EVERY_MS в playwright.bitrix.config.ts). */
const SLOW_MS = 15_000;
const RESULT = { 'crm.deal.add': 11 };
/**
 * Контакты: первый получает id 7, следующие — по порядку. Поиск (crm.duplicate.findbycomm) идёт по телефону и почте
 * карточек: так проверяется, что повторный клиент не создаёт второй контакт, а общий номер не склеивает разных людей.
 */
const cards = new Map();
const digits = (v) => String(v ?? '').replace(/\D/g, '').slice(-10);
const result = (method, fields, payload) => {
  if (method === 'crm.contact.add') {
    const id = 7 + cards.size;
    cards.set(id, { ID: id, NAME: fields?.NAME ?? '', LAST_NAME: fields?.LAST_NAME ?? '', PHONE: fields?.PHONE ?? [], EMAIL: fields?.EMAIL ?? [], IM: fields?.IM ?? [] });
    return id;
  }
  if (method === 'crm.duplicate.findbycomm') {
    const wanted = (payload.values ?? []).map((v) => (payload.type === 'PHONE' ? digits(v) : String(v).toLowerCase()));
    const found = [...cards.values()].filter((card) => (payload.type === 'PHONE' ? card.PHONE : card.EMAIL)
      .some((x) => wanted.includes(payload.type === 'PHONE' ? digits(x.VALUE) : String(x.VALUE).toLowerCase()))).map((card) => card.ID);
    return found.length ? { CONTACT: found } : [];
  }
  if (method === 'crm.contact.get') return cards.get(Number(payload.id)) ?? { ID: payload.id };
  if (method === 'crm.contact.update') {
    const card = cards.get(Number(payload.id));
    if (card) for (const key of ['PHONE', 'EMAIL', 'IM']) card[key] = [...card[key], ...(fields?.[key] ?? [])];
    return true;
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
    const payload = JSON.parse(body || '{}');
    // Карточку контакта с именем «Недоступный» Битрикс «не отдаёт» — так проверяется сверка при сбое одной карточки.
    if (method === 'crm.contact.get' && cards.get(Number(payload.id))?.NAME === 'Недоступный') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: 'ACCESS_DENIED', error_description: 'access denied' }));
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ result: method ? result(method, payload.fields, payload) : 'ok' }));
  });
}).listen(Number(port));
