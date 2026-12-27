import { YANDEX_ORG_ID } from '@/components/home/reviews/yandex-reviews';

/** Вход в конструктор: кнопки «Нанести принт». */
export const constructorHref = '/constructor';

/** «Шаблоны принтов»: готовые композиции, каждая открывается в конструкторе. */
export const templatesHref = '/shablony';

/** «Контакты»: страница с телефоном, мессенджерами, картой и реквизитами */
export const contactsHref = '/contacts';

/** «Реквизиты» в подвале: чёрная секция страницы контактов */
export const requisitesHref = '/contacts#requisites';

/** Сайт для бизнеса (оптовое направление) — на него ведёт переключатель в шапке. */
export const businessSiteHref = 'https://pnhd.ru/';

/**
 * Превью ссылки — обычный файл из public (public/og/). Не файл-соглашение Next (app/opengraph-image.*): тот отдаётся
 * потоком без Content-Length, и Telegram показывал ссылку без картинки. Версия — в имени файла, без «?v=»:
 * соцсети кэшируют превью по адресу, а адреса с параметрами закрыты в robots.txt. Заменил картинку — новое имя файла.
 */
export const ogImageHref = '/og/home-v3.jpg';


/** Карточка студии в Яндекс Картах: «Открыть в Картах», hasMap и sameAs в разметке */
export const studioMapsHref = `https://yandex.ru/maps/org/${YANDEX_ORG_ID}`;
