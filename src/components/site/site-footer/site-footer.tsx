'use client';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '@/features/constructor/ui/icons';
import SocialLink from '../social-link';
import { siteContacts } from '../contacts';
import { constructorHref, contactsHref, requisitesHref, templatesHref } from '../links';
import SeasonSnow from '../season/season-snow';
import styles from './site-footer.module.css';

/** Две колонки до пяти строк: CSS раскладывает по столбцам, поэтому порядок здесь — сверху вниз, потом вправо */
const footerNav = [
  { label: 'Каталог', href: '/shop' },
  { label: 'Шаблоны принтов', href: templatesHref },
  { label: 'Услуги', href: '/#methods' },
  { label: 'Методы нанесения', href: '/methods' },
  { label: 'Бонусы', href: '/loyalty' },
  { label: 'О\u00a0нас', href: '/#about' },
  { label: 'Блог', href: '/blog' },
  { label: 'Как\u00a0заказать', href: '/howto' },
  { label: 'Контакты', href: contactsHref },
];

const legal = [
  { label: 'Политика конфиденциальности', href: '/privacy' },
  { label: 'Договор оферты', href: '/oferta' },
  { label: 'Реквизиты', href: requisitesHref },
];

/** Полный подвал — только на главной; на остальных страницах компактный, чтобы не занимал целый экран */
const SiteFooter: React.FC<{ year: number }> = ({ year }) => {
  const compact = usePathname() !== '/';

  const navLinks = footerNav.map((item) => (
    <Link key={item.label} href={item.href} className={styles.navLink}>
      {item.label}
    </Link>
  ));

  const socials = (
    <span className={styles.socials}>
      {siteContacts.socials.map((social) => (
        <SocialLink key={social.href} social={social} className={styles.social} aria-label={social.label} title={social.label}>
          <Icon name={social.icon} size={22} />
        </SocialLink>
      ))}
    </span>
  );

  const legalRow = (
    <div className={styles.legal}>
      <div className={styles.legalLinks}>
        {legal.map((item) => (
          <Link key={item.label} href={item.href} className={styles.legalLink}>
            {item.label}
          </Link>
        ))}
      </div>
      <p className={styles.company}>
        <span>{siteContacts.company}</span>
        <span>ИНН {siteContacts.inn}</span>
        <span>КПП {siteContacts.kpp}</span>
        <span>© 2021–{year} Pinhead&nbsp;Studio (Пинхэд&nbsp;Студия)</span>
      </p>
    </div>
  );

  if (compact) {
    return (
      <footer className={`${styles.footer} ${styles.compact}`} data-surface="dark" data-source="footer">
        <div className={styles.inner}>
          <div className={styles.bar}>
            <Link href="/" className={styles.smallLogo} aria-label="Пинхэд Студия — на главную">
              <img src="/brand/logo-ru-light.svg" alt="" width={1276} height={184} loading="lazy" />
            </Link>
            <nav className={styles.inlineNav} aria-label="Навигация в подвале">
              {navLinks}
            </nav>
          </div>

          <address className={styles.bar}>
            <span className={styles.inlineContacts}>
              <a href={siteContacts.phoneHref} className={styles.phoneS}>
                {siteContacts.phone}
              </a>
              <a href={`mailto:${siteContacts.email}`} className={styles.contactS}>
                {siteContacts.email}
              </a>
              <span className={styles.contactS}>{siteContacts.hours}</span>
              <span className={styles.contactS}>{siteContacts.address}</span>
            </span>
            {socials}
          </address>

          {legalRow}
        </div>
      </footer>
    );
  }

  return (
    <footer className={styles.footer} data-surface="dark" data-source="footer">
      <SeasonSnow />
      <div className={styles.inner}>
        <div className={styles.top} data-reveal-group>
          <nav className={styles.column} aria-label="Навигация в подвале">
            <p className={styles.caption}>Навигация</p>
            <div className={styles.navList}>{navLinks}</div>
          </nav>

          <address className={styles.column}>
            <p className={styles.caption}>Контакты</p>
            <span className={styles.contactList}>
              <a href={siteContacts.phoneHref} className={styles.phone}>
                {siteContacts.phone}
              </a>
              <a href={`mailto:${siteContacts.email}`} className={styles.contact}>
                {siteContacts.email}
              </a>
              <span className={styles.contact}>{siteContacts.hours}</span>
              <span className={styles.contact}>{siteContacts.address}</span>
            </span>
            {socials}
          </address>

          <Link href={constructorHref} className={styles.button}>
            Нанести принт
          </Link>
        </div>

        <Link href="/" className={styles.logo} data-reveal aria-label="Пинхэд Студия — на главную">
          <img src="/brand/logo-ru-light.svg" alt="" width={1276} height={184} loading="lazy" />
        </Link>

        {legalRow}
      </div>
    </footer>
  );
};

export default SiteFooter;
