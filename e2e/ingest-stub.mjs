// Заглушка приёма заявок бэкенда (POST /api/orders/site) для e2e.
// Первую отправку каждой заявки отклоняет (503): так проверяется повтор. Принятые — отдаёт по GET /accepted.
// Журнал прежних заявок (POST /api/orders/site/ledger) принимает сразу и отдаёт по GET /ledger.
// POST /down — бэкенд «лежит»: все заявки отклоняются (503), пока не придёт POST /up.
// Запуск: node e2e/ingest-stub.mjs <порт>
import { createServer } from 'node:http';

const [port] = process.argv.slice(2);
const seen = new Set();
const accepted = [];
const ledgers = [];
let down = false;

createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    res.setHeader('content-type', 'application/json');
    if (req.method === 'GET' && req.url === '/accepted') return res.end(JSON.stringify(accepted));
    if (req.method === 'GET' && req.url === '/ledger') return res.end(JSON.stringify(ledgers));
    if (req.method === 'POST' && (req.url === '/down' || req.url === '/up')) {
      down = req.url === '/down';
      return res.end('{}');
    }
    if (req.method === 'POST' && req.url === '/api/orders/site/ledger') {
      const { entries = [] } = JSON.parse(body || '{}');
      ledgers.push({ authorization: req.headers.authorization, entries });
      return res.end(JSON.stringify({ ok: true, created: entries.length, skipped: 0 }));
    }
    if (req.method !== 'POST' || req.url !== '/api/orders/site') { res.statusCode = 404; return res.end('{}'); }
    const order = JSON.parse(body || '{}');
    if (down || !seen.has(order.number)) {
      seen.add(order.number);
      res.statusCode = 503;
      return res.end('{}');
    }
    accepted.push({ authorization: req.headers.authorization, order });
    res.end(JSON.stringify({ ok: true, number: order.number, created: true }));
  });
}).listen(Number(port));
