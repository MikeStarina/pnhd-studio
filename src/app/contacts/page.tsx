import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO, CONTACTS } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import MarkupScript from '@/components/shared-components/markup-script/markup-script';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import RouteLink from '@/components/home/about/route-link';
import StudioMap from '@/components/site/studio-map/studio-map';
import { Icon } from '@/features/constructor/ui/icons';
import { siteContacts } from '@/components/site/contacts';
import SocialLink from '@/components/site/social-link';
import { businessSiteHref, constructorHref, ogImageHref } from '@/components/site/links';
import styles from './page.module.css';

const description =
  'Контакты Пинхэд Студии, печать на одежде в Санкт-Петербурге: телефон, почта, Telegram и MAX, адрес у метро «Петроградская», часы работы и реквизиты.';

export const metadata: Metadata = {
  title: 'Контакты Пинхэд Студии — печать на одежде в Петербурге',
  description,
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/contacts' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Контакты — Пинхэд Студия', images: ogImageHref },
};

const requisites = [
  { title: 'Организация', value: siteContacts.company },
  { title: 'ИНН', value: siteContacts.inn },
  { title: 'КПП', value: siteContacts.kpp },
];

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: SITE_INFO.name,
  alternateName: SITE_INFO.alternate_names,
  legalName: siteContacts.company,
  taxID: siteContacts.inn,
  url: `${SITE_INFO.domain}/`,
  description,
  address: {
    '@type': 'PostalAddress',
    streetAddress: CONTACTS.address.street,
    addressLocality: CONTACTS.address.locality,
    postalCode: CONTACTS.address.postal_code,
    addressCountry: 'RU',
  },
  contactPoint: {
    '@type': 'ContactPoint',
    telephone: CONTACTS.phone.raw,
    contactType: 'customer service',
    email: siteContacts.email,
    availableLanguage: ['Russian'],
  },
  sameAs: siteContacts.socials.map((social) => social.href),
};

/** «Контакты»: телефон, мессенджеры, адрес с картой и дорогой до студии, ниже — реквизиты. */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" labelledBy="contacts-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Контакты', href: '/contacts' }]} />
      </div>
      <SectionHead
        as="h1"
        titleId="contacts-title"
        title="Контакты"
        lead="Звони, пиши в&nbsp;мессенджер или&nbsp;приезжай в&nbsp;студию на&nbsp;Петроградской&nbsp;— поможем с&nbsp;принтом и&nbsp;макетом"
      />

      <div className={styles.card} data-reveal-group>
        <div className={styles.info}>
          <div className={styles.primary}>
            <a href={siteContacts.phoneHref} className={styles.phone}>
              {siteContacts.phone}
            </a>
            <a href={`mailto:${siteContacts.email}`} className={styles.email}>
              {siteContacts.email}
            </a>
          </div>

          <div className={styles.socials}>
            {siteContacts.socials.map((social) => (
              <SocialLink key={social.href} social={social} className={styles.social}>
                <Icon name={social.icon} size={20} />
                {social.label}
              </SocialLink>
            ))}
          </div>

          <dl className={styles.details}>
            <div className={styles.detail}>
              <dt>Адрес</dt>
              <dd>
                {CONTACTS.address.postal_code}, {siteContacts.address}, метро «Петроградская»
                <RouteLink />
              </dd>
            </div>
            <div className={styles.detail}>
              <dt>Часы работы</dt>
              <dd>{siteContacts.hours}</dd>
            </div>
            <div className={styles.detail}>
              <dt>Как&nbsp;пройти</dt>
              <dd>
                С&nbsp;Каменноостровского проспекта поверни на&nbsp;улицу Чапыгина и&nbsp;пройди к&nbsp;следующему крыльцу после
                Вайлдберриз
              </dd>
            </div>
          </dl>
        </div>

        <div className={styles.map}>
          <StudioMap />
        </div>
      </div>
    </Section>

    <Section tone="black" id="requisites" labelledBy="requisites-title">
      <SectionHead titleId="requisites-title" title="Реквизиты" lead="Пригодятся для&nbsp;договора и&nbsp;счёта" />
      <dl className={styles.requisites} data-reveal-group>
        {requisites.map((row) => (
          <div key={row.title} className={styles.requisite}>
            <dt className={styles.requisiteTitle}>{row.title}</dt>
            <dd className={styles.requisiteValue}>{row.value}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.bar} data-reveal>
        <p className={styles.hint}>
          Нужен тираж для&nbsp;компании? <a href={businessSiteHref}>Pinhead для&nbsp;бизнеса</a>
        </p>
        <MoreLink href={constructorHref} size="l">
          Нанести принт
        </MoreLink>
      </div>
    </Section>
    <MarkupScript jsonLd={jsonLd} />
  </div>
);

export default Page;
