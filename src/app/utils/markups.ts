import { CONTACTS, SITE_INFO } from '@/app/constants';
import { siteContacts } from '@/components/site/contacts';
import { studioMapsHref } from '@/components/site/links';

export const ORGANIZATION_ID = `${SITE_INFO.domain}/#organization`;

/** Ссылка на единственный узел организации: для provider, publisher и т. п. на остальных страницах */
export const organizationRef = { '@id': ORGANIZATION_ID };

/** Единственное полное описание студии: выводится на главной и в контактах, остальные страницы ссылаются на него по @id */
export const organizationNode = {
  "@type": "LocalBusiness",
  "@id": ORGANIZATION_ID,
  "name": SITE_INFO.name,
  "alternateName": SITE_INFO.alternate_names,
  "legalName": siteContacts.company,
  "taxID": siteContacts.inn,
  "description": "Печать на одежде на заказ от 1 штуки в Санкт-Петербурге по выгодной цене в Пинхэд Студии. Сколько стоит печать на одежде смотрите онлайн на нашем сайте.",
  "url": `${SITE_INFO.domain}/`,
  "logo": `${SITE_INFO.domain}/brand/logo-ru.svg`,
  "image": `${SITE_INFO.domain}/opengraph-image.jpg`,
  "telephone": siteContacts.listedPhone,
  "foundingDate": "2021",
  // Студия (розница) открыта в 2021; производство Пинхэд работает с 2015
  "parentOrganization": { "@type": "Organization", "name": "Пинхэд", "alternateName": "Pinhead", "url": "https://pnhd.ru", "foundingDate": "2015" },
  "email": siteContacts.email,
  "address": {
    "@type": "PostalAddress",
    "streetAddress": CONTACTS.address.street,
    "addressLocality": CONTACTS.address.locality,
    "postalCode": CONTACTS.address.postal_code,
    "addressCountry": "RU"
  },
  "geo": {
    "@type": "GeoCoordinates",
    "latitude": siteContacts.coords.lat,
    "longitude": siteContacts.coords.lon
  },
  "hasMap": studioMapsHref,
  "openingHoursSpecification": {
    "@type": "OpeningHoursSpecification",
    "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    "opens": "10:00",
    "closes": "20:00"
  },
  "areaServed": "Санкт-Петербург и область",
  "sameAs": [studioMapsHref, ...siteContacts.socials.map((social) => social.href)]
}

export const LocalBusinessJsonLD = {
  "@context": "https://schema.org",
  ...organizationNode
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
  "provider": organizationRef,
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