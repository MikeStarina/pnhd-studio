import { SITE_INFO } from '@/app/constants';

export const LocalBusinessJsonLD = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "name": SITE_INFO.name,
  "alternateName": SITE_INFO.alternate_names,
  "legalName": "ООО «ПИНХЭД СТУДИО»",
  "description": "Печать на одежде на заказ от 1 штуки в Санкт-Петербурге по выгодной цене в Пинхэд Студии. Сколько стоит печать на одежде смотрите онлайн на нашем сайте.",
  "url": "https://studio.pnhd.ru/",
  "telephone": "+78129046156",
  "email": "studio@pnhd.ru",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "ул. Чапыгина, д. 1",
    "addressLocality": "Санкт-Петербург",
    "postalCode": "197022",
    "addressCountry": "RU"
  },
  "openingHours": ["Mo-Su 10:00-20:00"],
  "priceRange": "₽",
  "areaServed": "Санкт-Петербург и область"
}

// Название сайта для поисковиков (Google берёт его из WebSite на главной).
export const WebSiteJsonLD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "name": SITE_INFO.name,
  "alternateName": SITE_INFO.alternate_names,
  "url": "https://studio.pnhd.ru/",
}

export const WebPageJsonLD = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "name": "Печать на одежде в Санкт-Петербурге — Pinhead Studio",
  "description": "Печать на одежде на заказ от 1 штуки в Санкт-Петербурге по выгодной цене в Пинхэд Студии. Сколько стоит печать на одежде смотрите онлайн на нашем сайте.",
  "url": "https://studio.pnhd.ru/",
  "mainEntity": {
    "@type": "Service",
    "name": "Печать на одежде",
    "description": "Печать на одежде в Санкт-Петербурге на заказ"
  }
}


export const ServiceJsonLD = {
  "@context": "https://schema.org",
  "@type": "Service",
  "serviceType": "Печать на одежде",
  "provider": {
    "@type": "LocalBusiness",
    "name": SITE_INFO.name
  },
  "description": "Печать на одежде в Санкт-Петербурге на заказ",
  "areaServed": "Санкт-Петербург и область",
  "availableChannel": {
    "@type": "ServiceChannel",
    "serviceUrl": "https://studio.pnhd.ru/",
    "servicePhone": "+78129046156"
  }
}

export const CatalogPageNavigationJsonLD = {
  "@context": "https://schema.org",
  "@type": "SiteNavigationElement",
  "name": "Каталог",
  "url": "https://studio.pnhd.ru/shop",
  "description": "Каталог одежды и сумок для печати в Санкт-Петербурге. Печать на футболках,толстовках, шопперах на заказ от 1 штуки по выгодной цене в Пинхэд Студии"
}