'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Icon } from '@/features/constructor/ui/icons';
import { PROMO_ENDS_AT, PROMO_TEXT, promoActive } from '@/features/constructor/config/promo';
import { constructorHref } from '../links';
import { CATALOG_CATEGORIES } from '@/components/catalog/data';
import { collabHref, findCollab, type Collab } from '@/components/collab/collabs';
import type { PromoBarSetting } from '@/app/utils/promo-bar';
import { SITE_INFO } from '@/app/constants';
import styles from './promo-bar.module.css';

/** Скрытая заглушка той же ширины, что отсчёт, — пока браузер не посчитал время */
const PLACEHOLDER = '0\u00a0дней 00:00:00';

/** Где видна полоса акции: главная, каталог с разделами и страницы товаров. В конструкторе цены со скидкой и так на виду */
const shownOn = (pathname: string) =>
  pathname === '/' || pathname === '/shop' || pathname.startsWith('/shop/') && !pathname.endsWith('/constructor') ||
  CATALOG_CATEGORIES.some((category) => pathname === category.href);

const pad = (n: number) => String(n).padStart(2, '0');

const daysWord = (n: number) => {
  const d = n % 10, h = n % 100;
  return d === 1 && h !== 11 ? 'день' : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'дня' : 'дней';
};

/** Сколько осталось до конца акции: «3 дня 05:12:44», в последние сутки — только часы */
const left = (now: number) => {
  const s = Math.max(0, Math.floor((PROMO_ENDS_AT - now) / 1000));
  const days = Math.floor(s / 86400);
  const clock = `${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return days ? `${days} ${daysWord(days)} ${clock}` : clock;
};

type BarFrameProps = {
  href: string;
  preview: boolean;
  source: string;
  label: string;
  theme?: string;
  children: React.ReactNode;
};

/**
 * Оболочка полосы из настройки. Вся полоса — ссылка: внутренняя через Link, внешняя https — обычная `<a>`.
 * В предпросмотре админки (preview) — не ссылка и без data-promo-bar: он двигает шапку сайта.
 */
const BarFrame: React.FC<BarFrameProps> = ({ href, preview, source, label, theme, children }) => {
  const inner = (
    <span className={styles.inner} aria-hidden="true">
      {children}
      <span className={styles.arrow}>
        <Icon name="arrowRight" size={18} stroke={2} />
      </span>
    </span>
  );
  if (preview) {
    return (
      <div className={styles.bar} data-source={source} data-collab={theme}>
        {inner}
      </div>
    );
  }
  const common = { className: styles.bar, 'data-promo-bar': true, 'data-source': source, 'data-collab': theme, 'aria-label': label };
  return href.startsWith('/') ? (
    <Link href={href} {...common}>
      {inner}
    </Link>
  ) : (
    <a href={href} rel="noopener" {...common}>
      {inner}
    </a>
  );
};

/** Полоса коллаборации: метка, название и стрелка, вся полоса — ссылка на страницу коллаба */
const CollabBar: React.FC<{ collab: Collab; preview: boolean }> = ({ collab, preview }) => (
  <BarFrame
    href={collabHref(collab)}
    preview={preview}
    source="collab-bar"
    theme={collab.theme}
    label={`${collab.bar.long}. Открыть страницу коллаборации`}
  >
    <Image src={collab.art.badge.src} width={collab.art.badge.width} height={collab.art.badge.height} alt="" className={styles.mark} sizes="24px" />
    <span className={styles.badge}>{collab.bar.badge}</span>
    <span className={styles.textLong}>{collab.bar.long}</span>
    <span className={styles.textShort}>{collab.bar.short}</span>
  </BarFrame>
);

/** Своя полоса: метка, длинный текст для компьютера и короткий для телефона */
const TextBar: React.FC<{ setting: PromoBarSetting; preview: boolean }> = ({ setting, preview }) => (
  <BarFrame href={setting.link} preview={preview} source="announce-bar" label={setting.textLong}>
    <span className={styles.badge}>{setting.badge}</span>
    <span className={styles.textLong}>{setting.textLong}</span>
    <span className={styles.textShort}>{setting.textShort}</span>
  </BarFrame>
);

/** Полоса из настройки админки. Неизвестный коллаб — ничего. С preview рисуется внутри страницы админки, как её увидит посетитель */
export const SettingBar: React.FC<{ setting: PromoBarSetting; preview?: boolean }> = ({ setting, preview = false }) => {
  if (setting.kind === 'text') return <TextBar setting={setting} preview={preview} />;
  const collab = findCollab(setting.collabSlug);
  return collab ? <CollabBar collab={collab} preview={preview} /> : null;
};

/** Куда ведёт полоса из настройки; неизвестный коллаб — пустая строка */
const settingHref = (setting: PromoBarSetting) => {
  if (setting.kind === 'text') return setting.link;
  const collab = findCollab(setting.collabSlug);
  return collab ? collabHref(collab) : '';
};

/**
 * Где видна полоса из настройки: везде, где есть шапка сайта, кроме конструктора, входа и кабинета.
 * На странице, куда она ведёт, полосы нет: ссылка на ту же страницу.
 */
const settingShownOn = (pathname: string, href: string) =>
  !pathname.startsWith('/auth') &&
  !pathname.startsWith('/profile') &&
  pathname !== '/constructor' &&
  !pathname.startsWith('/constructor/') &&
  pathname.replace(/\/$/, '') !== hrefPath(href);

/** Путь ссылки на этот же сайт (в админке её могут вписать полным адресом и с параметрами); пустая и чужая — null */
const hrefPath = (href: string) => {
  if (!href) return null;
  const site = new URL(SITE_INFO.domain);
  try {
    const url = new URL(href, site);
    return url.host === site.host ? url.pathname.replace(/\/$/, '') : null;
  } catch {
    // Ссылку вписывают в админке руками: у битой нет страницы, на которой полосу прятать
    return null;
  }
};

/** Сейчас вне заданных дат (часы посетителя): серверный кэш живёт до 5 минут, дата конца может пройти раньше */
const outOfDates = (setting: PromoBarSetting, now: number) =>
  (setting.startsAt !== null && now < Date.parse(setting.startsAt)) || (setting.endsAt !== null && now >= Date.parse(setting.endsAt));

/**
 * Полоса акции над шапкой (главная, каталог, товары): скидка в конструкторе и обратный отсчёт до конца. Вся полоса — ссылка в конструктор.
 * Без акции на её месте полоса из настройки админки (коллаб или свой текст), если она включена, — на всех страницах сайта (settingShownOn).
 * Отсчёт считается только в браузере: до этого место под ним занято, чтобы полоса не прыгала. После конца акции полосы нет.
 * Первая отрисовка в браузере повторяет решение сервера (`initiallyActive`), иначе при расхождении часов полоса
 * не совпала бы с HTML сервера; дальше решают часы посетителя.
 */
const PromoBar: React.FC<{ initiallyActive: boolean; setting: PromoBarSetting | null }> = ({ initiallyActive, setting }) => {
  const pathname = usePathname();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!(now === null ? initiallyActive : promoActive(now))) {
    if (!setting || (now !== null && outOfDates(setting, now))) return null;
    return settingShownOn(pathname, settingHref(setting)) ? <SettingBar setting={setting} /> : null;
  }
  if (!shownOn(pathname)) return null;

  return (
    <Link
      href={constructorHref}
      className={styles.bar}
      data-promo-bar
      data-source="promo-bar"
      aria-label={`${PROMO_TEXT.bar}, на трикотаж, до 30 ноября. Открыть конструктор`}
    >
      <span className={styles.inner} aria-hidden="true">
        <span className={styles.badge}>{PROMO_TEXT.badge}</span>
        <span className={styles.textLong}>{PROMO_TEXT.barLong}</span>
        <span className={styles.textShort}>{PROMO_TEXT.barShort}</span>
        <span className={styles.timer}>
          <span className={styles.timerLabel}>до&nbsp;конца</span>
          <time className={styles.clock} dateTime={new Date(PROMO_ENDS_AT).toISOString()} data-ready={now !== null || undefined}>
            {now === null ? PLACEHOLDER : left(now)}
          </time>
        </span>
        <span className={styles.arrow}>
          <Icon name="arrowRight" size={18} stroke={2} />
        </span>
      </span>
    </Link>
  );
};

export default PromoBar;
