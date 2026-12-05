import { contactsHref } from './links';

const MAX_HREF = 'https://max.ru/u/f9LHodD0cOLPoya-nl--At_duzt7fmJjN6-3xbnFVdcytMmjXzFDz4fRzDU';

export const siteContacts = {
  phone: '+7 (812) 904-61-56',
  phoneHref: 'tel:+78129046156',
  /** Номер из карточки Яндекс Карт — для разметки организации; на страницах номер подменяет коллтрекинг UIS */
  listedPhone: '+78123198169',
  email: 'studio@pnhd.ru',
  hours: 'Ежедневно, 10:00–20:00',
  /** Город рядом с номером в меню. Нужен для локального SEO */
  city: 'Санкт-Петербург',
  address: 'Санкт-Петербург, ул. Чапыгина, д. 1',
  /** Широта и долгота входа в студию: маршрут и разметка организации */
  coords: { lat: 59.97262, lon: 30.30643 },
  /** Мессенджер MAX: профиль студии — в кнопке «Написать нам» и в подвале */
  maxHref: MAX_HREF,
  /** Рабочий Telegram менеджеров: из него ведут заказы. В письме покупателю — он, на сайте — бот с меткой визита */
  managerTelegram: 'Pnhd_studio',
  socials: [
    { label: 'Telegram', icon: 'telegram', href: 'https://t.me/pnhd_studio_bot' },
    { label: 'MAX', icon: 'max', href: MAX_HREF },
    { label: 'ВКонтакте', icon: 'vk', href: 'https://vk.com/pinheadspb' },
  ],
  /** Реквизиты — как на прежнем сайте и в политике конфиденциальности */
  company: 'ООО «ПИНХЭД СТУДИО»',
  inn: '7810463916',
  kpp: '781301001',
} as const;

/** Маршрут до студии на машине в Яндекс Картах (на телефоне откроется приложение Карт, если оно есть) */
export const studioRouteHref = `https://yandex.ru/maps/?rtext=~${siteContacts.coords.lat},${siteContacts.coords.lon}&rtt=auto`;

export const siteNav = [
  { label: 'Каталог', href: '/shop' },
  { label: 'Методы нанесения', href: '/methods' },
  { label: 'Блог', href: '/blog' },
  { label: 'Бонусы', href: '/loyalty' },
  { label: 'Контакты', href: contactsHref },
] as const;
