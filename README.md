# Пинхэд Студия — studio.pnhd.ru

Сайт студии печати на одежде: каталог, корзина и оформление заказа, конструктор принтов (`/constructor`),
блог и кабинет администратора (`/profile`).

Next.js 14 (App Router), React 18, TypeScript, CSS Modules, Redux Toolkit, Konva (холст конструктора).
Данные каталога, заказов и блога приходят из API (`NEXT_PUBLIC_API_URL`, бэкенд — отдельный репозиторий).

## Запуск

```bash
npm ci
cp .env.example .env.local   # заполнить адрес API и нужные ключи
npm run dev                  # http://localhost:3000
```

Переменные описаны в `.env.example`. Без ключей Битрикса, Telegram и почты заявки конструктора
сохраняются на диск и в журнал сервера, письмо покупателю не отправляется.

## Проверки

```bash
npm run lint
npm run typecheck
npm run build
npm run test:e2e             # Playwright: поднимает свой dev-сервер и заглушки внешних сервисов
```

Сборка пишет в `.next`. Если рядом работает `npm run dev`, собирайте в другую папку:
`NEXT_DIST_DIR=.next-check npm run build`.

## Выкладка

Сайт выкладывается GitHub Actions (`.github/workflows/deploy-fe.yml`) при пуше в ветку `redesign`:
сборка Docker-образа и запуск на сервере (`deploy/`). Изменения попадают в `redesign` через pull request.
Порядок выкладки и отката — `DEPLOY.md`. Архитектурные решения — `adr/`.

Цвета, отступы, слои и движение задаются токенами в `src/styles/tokens.css`: свои числа в стилях не пишем.
