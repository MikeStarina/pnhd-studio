import { YANDEX_ORG_ID } from '@/components/home/reviews/yandex-reviews';

/** Вход в конструктор: кнопки «Нанести принт». */
export const constructorHref = '/constructor';

/** «Контакты»: страница с телефоном, мессенджерами, картой и реквизитами */
export const contactsHref = '/contacts';

/** «Реквизиты» в подвале: чёрная секция страницы контактов */
export const requisitesHref = '/contacts#requisites';

/** Сайт для бизнеса (оптовое направление) — на него ведёт переключатель в шапке. */
export const businessSiteHref = 'https://pnhd.ru/';

/** Превью ссылки (src/app/opengraph-image.jpg). Версию в адресе поднимать при каждой замене картинки: соцсети кэшируют превью по адресу. */
export const ogImageHref = '/opengraph-image.jpg?v=2';


/** Карточка студии в Яндекс Картах: «Открыть в Картах», hasMap и sameAs в разметке */
export const studioMapsHref = `https://yandex.ru/maps/org/${YANDEX_ORG_ID}`;
