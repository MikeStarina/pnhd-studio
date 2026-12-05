// Заглушка проверки промокодов api.pnhd.ru для e2e: сервер сайта проверяет код заявки здесь, а не на боевом бэкенде.
// Запуск: node e2e/promocode-stub.mjs <порт>
import { createServer } from 'node:http';

const [port] = process.argv.slice(2);
/** Коды как в ответе бэкенда (POST /api/promocodes/): найден — массив из одного, нет — пустой. */
const CODES = {
  E2E10: { name: 'E2E10', mechanic: 'discount', discounted_item: 'all', discount_ratio: 0.9, message: '', _id: 'e2e-1' },
};

createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const name = String(JSON.parse(body || '{}').user_promocode ?? '').trim().toUpperCase();
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ promocode: CODES[name] ? [CODES[name]] : [] }));
  });
}).listen(Number(port));
