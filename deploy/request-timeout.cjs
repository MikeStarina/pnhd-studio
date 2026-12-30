/**
 * Подключается до server.js (Dockerfile, node -r). Node отводит на приём запроса 5 минут и отвечает 408, а заказ
 * с файлами по медленной связи идёт дольше. Next 14 этот предел настроить не даёт.
 * Зависшую отправку раньше обрывает сам браузер (features/constructor/cart/sendDesign.ts).
 */
const http = require('node:http');

const createServer = http.createServer;
http.createServer = (...args) => {
  const server = createServer(...args);
  server.requestTimeout = Number(process.env.REQUEST_TIMEOUT_MS) || 30 * 60_000;
  return server;
};
