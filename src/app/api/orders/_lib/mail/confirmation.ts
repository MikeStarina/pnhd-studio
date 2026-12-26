import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { siteContacts, studioRouteHref } from '@/components/site/contacts';
import type { ConfirmationMail, MailItem } from './types';

export interface MailAttachment { cid: string; content: Buffer; contentType: string; filename: string }
export interface RenderedMail { subject: string; html: string; text: string; attachments: MailAttachment[] }

/*
 * Цвета и скругления — значения токенов сайта (src/app/tokens.css): почтовые программы не понимают CSS-переменные.
 * Вёрстка таблицами и стилями в атрибутах: так письмо одинаково выглядит в Gmail, Яндекс Почте, Mail.ru и Outlook.
 */
const INK = '#050505';
const LIME = '#b4fb53';
const MUTED = '#8a8a84';
const LINE = '#cfcfcf';
const LINE_DARK = '#595959';
const PAPER = '#f2f2f2';
const FONT = "Roboto, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const HEAD = `font-family:${FONT};font-weight:900;text-transform:uppercase;letter-spacing:0.01em;`;
const SITE = 'https://studio.pnhd.ru';
const LOGO_CID = 'logo@studio.pnhd.ru';

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rub = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} ₽`;
const deliveryPrice = (price: number | null) => (price === null ? 'рассчитает менеджер' : price > 0 ? rub(price) : 'бесплатно');

/** Письмо покупателю после оформления корзины: что заказано, доставка, итог и что будет дальше. */
export async function confirmationMail(data: ConfirmationMail): Promise<RenderedMail> {
  const logo = await readFile(path.join(process.cwd(), 'public/brand/logo-email.png'));
  const attachments: MailAttachment[] = [{ cid: LOGO_CID, content: logo, contentType: 'image/png', filename: 'logo.png' }];
  const imageSrc = (item: MailItem, i: number) => {
    if (!item.image) return null;
    if ('url' in item.image) return item.image.url;
    attachments.push({ ...item.image, filename: `item-${i + 1}.png` });
    return `cid:${item.image.cid}`;
  };
  const rows = data.items.map((item, i) => itemRow(item, imageSrc(item, i))).join('');

  const numbers = data.numbers.length
    ? `${data.numbers.length > 1 ? 'Заявки' : 'Заявка'} ${data.numbers.map((n) => `<span style="color:${LIME};">${esc(n)}</span>`).join(', ')}`
    : '';
  const lead = 'Менеджер напишет тебе в&nbsp;Telegram в&nbsp;рабочее время, подтвердит заказ и&nbsp;пришлёт ссылку на&nbsp;оплату.';
  // Шаги заказа, как полоса шагов конструктора: первый пройден, остальные впереди.
  const steps = ['Заявка принята', 'Менеджер подтвердит', 'Оплата', 'Печать'].map((label, i) => `<td width="25%" valign="top" style="width:25%;padding:0 ${i < 3 ? 6 : 0}px 0 0;">
            <div style="height:4px;line-height:4px;font-size:0;border-radius:2px;background:${i ? LINE_DARK : LIME};">&nbsp;</div>
            <div class="step-label" style="padding-top:8px;font-size:12px;line-height:16px;${i ? `color:${i === 1 ? '#ffffff' : MUTED};` : `color:${LIME};font-weight:700;`}">${label}</div>
          </td>`).join('');
  // Чат с менеджером открывается с готовым вопросом и номером заявки (параметр text у ссылки t.me).
  // У заказа из одних товаров каталога номера заявки нет: менеджер найдёт его по дате и сумме.
  const order = data.numbers.length
    ? data.numbers.join(', ')
    : `от ${new Date().toLocaleDateString('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'long' })} на ${rub(data.total)}`;
  const question = `Здравствуйте! У меня вопрос по заказу ${order}: `;
  const telegram = `https://t.me/${siteContacts.managerTelegram}?text=${encodeURIComponent(question)}`;
  const link = `color:${INK};font-weight:700;text-decoration:none;`;
  // Каждый способ связи — своей строкой, без разделителей-точек.
  const contactRows = [
    ['Телефон', `<a href="${siteContacts.phoneHref}" style="${link}">${esc(siteContacts.phone)}</a>`],
    ['Telegram', `<a href="${telegram}" style="${link}">@${siteContacts.managerTelegram}</a>`],
    ['Почта', `<a href="mailto:${siteContacts.email}" style="${link}">${siteContacts.email}</a>`],
    ['Адрес', `<a href="${esc(studioRouteHref)}" style="color:${INK};text-decoration:underline;">${esc(siteContacts.address).replace(/(ул\.|д\.) /g, '$1&nbsp;')}</a>
            <div style="font-size:13px;line-height:19px;color:${MUTED};">${esc(siteContacts.hours)}, <a href="${esc(studioRouteHref)}" style="color:${MUTED};">построить маршрут</a></div>`],
  ].map(([label, value]) => `<tr>
          <td width="84" valign="top" style="width:84px;padding:6px 12px 6px 0;font-size:13px;line-height:22px;color:${MUTED};">${label}</td>
          <td valign="top" style="padding:6px 0;">${value}</td>
        </tr>`).join('');
  // Адрес самовывоза — ссылкой на маршрут в Яндекс Картах: адрес простым текстом Gmail сам превращает в ссылку на Google Maps.
  const pickupPlace = data.delivery.kind === 'pickup'
    ? `<a href="${esc(studioRouteHref)}" style="color:${MUTED};text-decoration:underline;">${esc(data.delivery.text)}</a>`
    : esc(data.delivery.text);
  const preheader = `В твоём заказе: ${data.items.map((x) => x.name).join(', ')}. Итого ${rub(data.total)}.`;

  const html = `<!DOCTYPE html>
<html lang="ru" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Спасибо за заказ</title>
<style>
  @media (max-width: 620px) {
    .px { padding-left: 20px !important; padding-right: 20px !important; }
    .hero { padding: 28px 24px !important; border-radius: 20px !important; }
    .h1 { font-size: 30px !important; line-height: 32px !important; }
    .thumb, .thumb img { width: 72px !important; height: 72px !important; }
  }
  @media (max-width: 359px) {
    .px { padding-left: 12px !important; padding-right: 12px !important; }
    .hero { padding: 24px 16px !important; }
    .step-label { font-size: 11px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;">
<tr><td align="center" style="padding:24px 0 40px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;font-family:${FONT};color:${INK};">

  <tr><td class="px" style="padding:8px 32px 24px;">
    <a href="${SITE}" style="text-decoration:none;"><img src="cid:${LOGO_CID}" width="220" height="32" alt="Пинхэд Студия" style="display:block;border:0;width:220px;height:auto;"></a>
  </td></tr>

  <tr><td class="px" style="padding:0 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${INK};border-radius:24px;">
      <tr><td class="hero" style="padding:32px 40px 32px;color:#ffffff;">
        <h1 class="h1" style="margin:0;${HEAD}font-size:40px;line-height:42px;color:#ffffff;">Спасибо за&nbsp;заказ!</h1>
        ${numbers ? `<p style="margin:10px 0 0;font-size:16px;line-height:24px;font-weight:700;color:#ffffff;">${numbers}</p>` : ''}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          ${spacer(24, 4)}<tr>
          ${steps}
        </tr></table>
        <p style="margin:20px 0 0;font-size:16px;line-height:24px;color:#ffffff;">${lead}</p>
        <p style="margin:16px 0 0;font-size:13px;line-height:20px;color:${MUTED};">Работаем ${esc(siteContacts.hours.toLowerCase())}</p>
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="px" style="padding:40px 32px 8px;">
    <h2 style="margin:0;${HEAD}font-size:24px;line-height:28px;">В&nbsp;твоём заказе</h2>
  </td></tr>
  <tr><td class="px" style="padding:0 32px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
  </td></tr>

  <tr><td class="px" style="padding:8px 32px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr>
        <td style="padding:20px 0 4px;font-size:15px;line-height:22px;">
          ${data.delivery.kind === 'pickup' ? 'Самовывоз' : 'Доставка'}
          <div style="font-size:13px;line-height:19px;color:${MUTED};">${pickupPlace}</div>
        </td>
        <td align="right" valign="top" style="padding:20px 0 4px 16px;font-size:15px;line-height:22px;white-space:nowrap;">${deliveryPrice(data.delivery.price)}</td>
      </tr>
      <tr>
        <td style="padding:16px 0 0;${HEAD}font-size:22px;line-height:26px;">Итого</td>
        <td align="right" style="padding:16px 0 0 16px;${HEAD}font-size:22px;line-height:26px;white-space:nowrap;">${rub(data.total)}</td>
      </tr>
      <tr><td colspan="2" style="padding:6px 0 0;font-size:13px;line-height:19px;color:${MUTED};">Платить сейчас не&nbsp;нужно: ссылку на&nbsp;оплату пришлёт менеджер после подтверждения.</td></tr>
    </table>
  </td></tr>

  <tr><td class="px" style="padding:40px 16px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};border-radius:20px;">
      <tr><td style="padding:24px 24px 26px;">
        <p style="margin:0;${HEAD}font-size:18px;line-height:22px;">Есть вопрос по&nbsp;заказу?</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-size:15px;line-height:22px;">${spacer(12, 2)}${contactRows}</table>
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="px" style="padding:28px 32px 0;font-size:12px;line-height:18px;color:${MUTED};">
    Письмо пришло после заказа на&nbsp;<a href="${SITE}" style="color:${MUTED};">studio.pnhd.ru</a>. Отвечать на&nbsp;него не&nbsp;нужно: этот адрес не&nbsp;читается. Менеджер сам напишет в&nbsp;Telegram или&nbsp;позвонит.<br>
    ${esc(siteContacts.company)}
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    'Спасибо за заказ!',
    data.numbers.length ? `${data.numbers.length > 1 ? 'Номера заявок' : 'Номер заявки'}: ${data.numbers.join(', ')}` : '',
    'Менеджер напишет тебе в Telegram в рабочее время, подтвердит заказ и пришлёт ссылку на оплату.',
    '',
    'В твоём заказе:',
    ...data.items.map((x) => `— ${x.name}${x.details.length ? ` (${x.details.join('; ')})` : ''}: ${x.qty} шт, ${rub(x.total)}`),
    '',
    `${data.delivery.kind === 'pickup' ? 'Самовывоз' : 'Доставка'}: ${data.delivery.text} — ${deliveryPrice(data.delivery.price)}`,
    `Итого: ${rub(data.total)}`,
    '',
    `Вопросы по заказу: ${siteContacts.phone}, Telegram https://t.me/${siteContacts.managerTelegram}, ${siteContacts.email}`,
    `Адрес: ${siteContacts.address}, ${siteContacts.hours.toLowerCase()}. Маршрут: ${studioRouteHref}`,
    'Отвечать на это письмо не нужно: адрес не читается. Менеджер сам напишет в Telegram или позвонит.',
    siteContacts.company,
  ].filter((line, i, all) => line || all[i - 1]).join('\n');

  // Номер в теме: с одинаковой темой почта склеивает письма о разных заявках в одну цепочку.
  const subject = data.numbers.length
    ? `${data.numbers.length > 1 ? 'Заявки' : 'Заявка'} ${data.numbers.join(', ')} ${data.numbers.length > 1 ? 'приняты' : 'принята'} — Пинхэд Студия`
    : 'Спасибо за заказ в Пинхэд Студии';
  return { subject, html, text, attachments };
}

/** Отступ над таблицей — пустой строкой: Outlook не применяет margin у таблиц. */
const spacer = (px: number, cols: number) =>
  `<tr><td colspan="${cols}" height="${px}" style="height:${px}px;line-height:${px}px;font-size:0;">&nbsp;</td></tr>`;

function itemRow(item: MailItem, src: string | null): string {
  const thumb = src
    ? `<img src="${esc(src)}" width="96" height="96" alt="" style="display:block;width:96px;height:96px;border:0;border-radius:12px;object-fit:cover;background:${PAPER};">`
    : '';
  const details = item.details.map((d) => `<div>${esc(d)}</div>`).join('');
  return `<tr>
    <td class="thumb" width="96" valign="top" style="width:96px;padding:20px 16px 20px 0;border-bottom:1px solid ${LINE};">
      <div class="thumb" style="width:96px;height:96px;border-radius:12px;background:${PAPER};overflow:hidden;">${thumb}</div>
    </td>
    <td valign="top" style="padding:20px 0;border-bottom:1px solid ${LINE};">
      <div style="font-size:16px;line-height:22px;font-weight:700;">${esc(item.name)}</div>
      <div style="margin-top:4px;font-size:13px;line-height:19px;color:${MUTED};">${details}<div>${item.qty}&nbsp;шт</div></div>
    </td>
    <td valign="top" align="right" style="padding:20px 0 20px 12px;border-bottom:1px solid ${LINE};white-space:nowrap;">
      ${item.fullTotal && item.fullTotal > item.total ? `<div style="font-size:13px;line-height:19px;color:${MUTED};text-decoration:line-through;">${rub(item.fullTotal)}</div>` : ''}
      <div style="font-size:16px;line-height:22px;font-weight:700;">${rub(item.total)}</div>
    </td>
  </tr>`;
}
