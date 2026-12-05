// Заглушка площадок отзывов для e2e: API Авито (токен, оценка, отзывы, профиль) и виджет отзывов Яндекс Карт.
// Сервер сайта ходит сюда вместо api.avito.ru и yandex.ru (AVITO_API_URL, YANDEX_REVIEWS_URL).
// Запуск: node e2e/reviews-stub.mjs <порт>
import { createServer } from 'node:http';

const [port] = process.argv.slice(2);
const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);

const review = (score, stage, text, name, daysAgo) => ({
  id: daysAgo,
  score,
  stage,
  text,
  sender: name ? { name } : null,
  createdAt: now() - daysAgo * DAY,
  usedInScore: true,
  canAnswer: false,
  images: [],
});

const avito = {
  '/ratings/v1/info': () => ({ isEnabled: true, rating: { score: 4.9, reviewsCount: 24, reviewsWithScoreCount: 22 } }),
  '/ratings/v1/reviews': () => ({
    total: 26,
    reviews: [
      review(5, 'done', 'Худи с вышивкой сделали за три дня, всё ровно', 'Мария Иванова', 1),
      review(2, 'done', 'Низкая оценка на главную не попадает', 'Олег', 2),
      review(5, 'not_communicate', 'Не общались, на главную не попадает', 'Пётр', 3),
      review(5, 'done', '   ', 'Анна', 4),
      review(4, 'fell_through', 'Сделка сорвалась, но отзыв хороший', 'Ирина Петрова', 40),
    ],
  }),
  '/core/v1/accounts/self': () => ({
    id: 1,
    name: 'Студия',
    email: 'e2e-private@example.com',
    phone: '79990000000',
    profile_url: 'https://www.avito.ru/user/e2e-stub/profile',
  }),
};

const stars = (n) => '<li class="stars-list__star"></li>'.repeat(n) + '<li class="stars-list__star stars-list__star_empty"></li>'.repeat(5 - n);
const comment = (name, date, text, n) =>
  `<div class="comment"><p class="comment__name">${name}</p><p class="comment__date">${date}</p><ul>${stars(n)}</ul><p class="comment__text">${text}</p></div>`;
const yandexWidget = `<html><body>
  <div class="mini-badge__stars-count">5,0</div><a>396 отзывов • 484 оценки</a>
  ${comment('Иван Ахтырский', '2 сентября', 'Футболки с принтом забрали в тот же день', 5)}
  ${comment('Сергей', '1 сентября', 'Тройка на главную не попадает', 3)}
  ${comment('Ольга Смирнова', '20 августа', 'Помогли с макетом, печать отличная', 5)}
</body></html>`;

createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://stub');
  if (pathname === '/token' && req.method === 'POST') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ access_token: 'e2e-token', expires_in: 86400, token_type: 'Bearer' }));
  }
  if (pathname.startsWith('/maps-reviews-widget/')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(yandexWidget);
  }
  const handler = avito[pathname];
  if (!handler || req.headers.authorization !== 'Bearer e2e-token') {
    res.writeHead(handler ? 401 : 404);
    return res.end();
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(handler()));
}).listen(Number(port));
