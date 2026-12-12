'use client';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAppSelector } from '@/redux/redux-hooks';
import { Icon } from '@/features/constructor/ui/icons';
import { siteContacts, siteNav } from '../contacts';
import { businessSiteHref, constructorHref } from '../links';
import { catalogMenu, methodsMenu, type NavLink } from '../nav-menu';
import styles from './site-header.module.css';

/** Порядковый номер пункта меню: по нему CSS задаёт задержку появления (пункты выезжают друг за другом). */
const stagger = (index: number) => ({ '--i': index }) as React.CSSProperties;

/** Переключатель направления: «Для себя» — этот сайт, «Для бизнеса» — оптовый сайт в новой вкладке. */
const DirectionSwitch: React.FC = () => (
  <nav className={styles.direction} aria-label="Направление">
    <a href={businessSiteHref} className={styles.segment} target="_blank" rel="noopener noreferrer">
      Для&nbsp;бизнеса
      <Icon name="arrowUpRight" size={14} />
      <span className="visually-hidden"> (откроется в&nbsp;новой вкладке)</span>
    </a>
    <span className={styles.segmentCurrent} aria-current="page">
      Для&nbsp;себя
    </span>
  </nav>
);

/** Ниже этой прокрутки язычок с переключателем виден всегда; меньший сдвиг страницы не меняет его состояние */
const TAB_SHOWN_ABOVE = 80;
const TAB_SCROLL_STEP = 8;

/** Подменю пункта шапки: у «Каталога» — разделы, у «Методов нанесения» — методы с подстраницами */
const SUBMENU: Record<string, 'catalog' | 'methods'> = { '/shop': 'catalog', '/methods': 'methods' };

const PanelLink: React.FC<{ link: NavLink; className: string; onPick: () => void }> = ({ link, className, onPick }) => (
  <Link href={link.href} className={className} onClick={onPick}>
    {link.label}
  </Link>
);

/** Выпадающая панель пункта шапки: открывается наведением на пункт и фокусом внутри него (CSS) */
const NavPanel: React.FC<{ label: string; kind: 'catalog' | 'methods'; onPick: () => void }> = ({ label, kind, onPick }) => (
  <div role="region" aria-label={label} className={styles.panel}>
    {kind === 'catalog' ? (
      <div className={styles.panelList}>
        {catalogMenu.map((link) => (
          <PanelLink key={link.href} link={link} className={styles.panelLink} onPick={onPick} />
        ))}
      </div>
    ) : (
      // Методы — коротким списком; подстраницы метода выезжают сбоку при наведении или фокусе на нём
      <div className={styles.panelList}>
        {methodsMenu.map((group) => (
          <div key={group.href} className={styles.cascadeRow}>
            <Link href={group.href} className={styles.panelLink} onClick={onPick}>
              {group.label}
              {group.items.length > 0 && <Icon name="chevronRight" size={16} />}
            </Link>
            {group.items.length > 0 && (
              <div className={styles.flyout}>
                <div className={styles.panelList}>
                  {group.items.map((link) => (
                    <Link key={link.href} href={link.href} className={styles.panelLink} onClick={onPick}>
                      {/* У всех методов есть «На футболках»: скрытое название метода различает ссылки для чтения с экрана */}
                      <span className="visually-hidden">{group.label}: </span>
                      {link.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
        <PanelLink link={{ label: 'Все методы', href: '/methods' }} className={styles.panelLink} onPick={onPick} />
      </div>
    )}
  </div>
);

const SiteHeader: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  // Подменю шапки открывается наведением и фокусом (CSS). Escape или выбор пункта прячет его,
  // пока курсор и фокус не уйдут с пункта: иначе панель висела бы под курсором поверх новой страницы
  const [dismissed, setDismissed] = useState<string | null>(null);
  // Подменю в бургере, раскрытое нажатием на пункт
  const [menuGroup, setMenuGroup] = useState<string | null>(null);
  const burger = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const inConstructor = pathname?.includes('/constructor') ?? false;
  const cartCount = useAppSelector((store) => (store.cart.order?.length ?? 0) + store.cartDesigns.items.length);
  // Язычок с переключателем уходит под капсулу при прокрутке вниз и выезжает при прокрутке вверх
  const [tabHidden, setTabHidden] = useState(false);

  useEffect(() => {
    if (inConstructor) return;
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      if (y <= TAB_SHOWN_ABOVE) {
        setTabHidden(false);
        last = y;
        return;
      }
      if (Math.abs(y - last) < TAB_SCROLL_STEP) return;
      setTabHidden(y > last);
      last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [inConstructor]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    document.documentElement.style.overflow = 'hidden';
    // Escape возвращает фокус на кнопку меню: иначе он остаётся на скрытой ссылке.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      burger.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    // Ловушка фокуса: всё, что лежит под меню, недоступно для Tab и экранного диктора. Доступными остаются шапка с кнопкой
    // меню, подложка (нажатие на неё закрывает меню) и то, что нарисовано поверх меню, — уведомление о cookie.
    // Шапка бывает в обёртке (ChromeGate в кабинете), поэтому ищем по вложенности, а не по равенству
    const kept = [header.current, menu.current, backdrop.current];
    const menuLayer = menu.current ? Number(getComputedStyle(menu.current).zIndex) || 0 : 0;
    const covered = Array.from(document.body.children).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.inert &&
        !kept.some((node) => node && el.contains(node)) &&
        (Number(getComputedStyle(el).zIndex) || 0) < menuLayer,
    );
    covered.forEach((el) => (el.inert = true));
    return () => {
      document.documentElement.style.overflow = '';
      window.removeEventListener('keydown', onKey);
      covered.forEach((el) => (el.inert = false));
    };
  }, [menuOpen]);

  return (
    <>
      <header ref={header} className={styles.header} data-source="header">
        <div className={styles.bar}>
          <Link href="/" className={styles.logo} aria-label="Пинхэд Студия — на главную">
            <img src="/brand/logo-ru.svg" alt="" width={192} height={28} />
          </Link>

          <nav className={styles.nav} aria-label="Основное меню">
            {siteNav.map((item) => {
              const kind = SUBMENU[item.href];
              const link = (
                <Link
                  key={item.label}
                  href={item.href}
                  className={styles.navLink}
                  aria-current={pathname === item.href ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              );
              if (!kind) return link;
              return (
                <div
                  key={item.label}
                  className={styles.navItem}
                  data-dismissed={dismissed === item.href || undefined}
                  onKeyDown={(event) => {
                    if (event.key !== 'Escape') return;
                    setDismissed(item.href);
                    event.currentTarget.querySelector('a')?.focus();
                  }}
                  onMouseLeave={() => setDismissed(null)}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) setDismissed(null);
                  }}
                >
                  {link}
                  <NavPanel label={item.label} kind={kind} onPick={() => setDismissed(item.href)} />
                </div>
              );
            })}
          </nav>

          <div className={styles.actions}>
            {/* Номер — скрытым текстом: коллтрекинг подменяет его на странице по источнику и городу */}
            <a href={siteContacts.phoneHref} className={styles.call} title={siteContacts.phone}>
              <Icon name="call" size={20} />
              <span className="visually-hidden">Позвонить в&nbsp;студию: {siteContacts.phone}</span>
            </a>
            <Link href="/cart" className={styles.cart} aria-label={`Корзина, товаров: ${cartCount}`}>
              <Icon name="bag" size={20} />
              {cartCount > 0 && (
                <span className={styles.cartCount} aria-hidden="true">
                  {cartCount}
                </span>
              )}
            </Link>
            <Link href={constructorHref} className={styles.primary}>
              Нанести принт
            </Link>
            <button
              type="button"
              ref={burger}
              className={styles.burger}
              aria-expanded={menuOpen}
              aria-controls="site-menu"
              aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
              onClick={() => {
                // Меню открывается со свёрнутыми разделами, а не с тем, что раскрыли в прошлый раз
                if (!menuOpen) setMenuGroup(null);
                setMenuOpen(!menuOpen);
              }}
            >
              <span className={menuOpen ? styles.burgerLinesOpen : styles.burgerLines} />
            </button>
          </div>
        </div>
        {/* Переключатель — язычок, свисающий из капсулы. В конструкторе его нет: там экран под шапкой */}
        {!inConstructor && (
          <div className={styles.tabClip} data-hidden={tabHidden || menuOpen || undefined}>
            <div className={styles.tab}>
              <DirectionSwitch />
            </div>
          </div>
        )}
      </header>

      {/* Место под язычком в начале страницы: капсула с язычком закреплена и лежит поверх */}
      {!inConstructor && <div className={styles.directionSpace} aria-hidden="true" />}

      <div
        ref={backdrop}
        className={styles.menuBackdrop}
        data-open={menuOpen || undefined}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Меню всегда на странице, чтобы анимировать и открытие, и закрытие; закрытое скрыто через visibility */}
      <div id="site-menu" ref={menu} className={styles.menu} data-open={menuOpen || undefined}>
        <nav className={styles.menuNav} aria-label="Меню">
          {siteNav.map((item, i) => {
            const kind = SUBMENU[item.href];
            if (!kind) {
              return (
                <Link key={item.label} href={item.href} className={styles.menuLink} style={stagger(i)} onClick={() => setMenuOpen(false)}>
                  {item.label}
                </Link>
              );
            }
            const id = `menu-${item.href.slice(1)}`;
            const open = menuGroup === item.href;
            const links = kind === 'catalog' ? catalogMenu : [...methodsMenu, { label: 'Все методы', href: '/methods' }];
            return (
              <div key={item.label} className={styles.menuGroup} style={stagger(i)}>
                {/* Крупный пункт сам раскрывает разделы, без значка-стрелки.
                    Ссылка на весь раздел — последней строкой списка */}
                <button
                  type="button"
                  className={styles.menuLink}
                  aria-expanded={open}
                  aria-controls={id}
                  onClick={() => setMenuGroup(open ? null : item.href)}
                >
                  <span className={styles.menuLabel}>{item.label}</span>
                </button>
                <div id={id} className={styles.menuSub} hidden={!open}>
                  {links.map((sub) => (
                    <Link key={sub.href} href={sub.href} className={styles.menuSubLink} onClick={() => setMenuOpen(false)}>
                      {sub.label}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
        <Link href={constructorHref} className={styles.menuPrimary} style={stagger(siteNav.length + 1)} onClick={() => setMenuOpen(false)}>
          Нанести принт
        </Link>
        <div className={styles.menuContacts} style={stagger(siteNav.length + 2)}>
          <a href={siteContacts.phoneHref}>{siteContacts.phone}</a>
          <a href={`mailto:${siteContacts.email}`}>{siteContacts.email}</a>
          <span>
            {siteContacts.city}, {siteContacts.hours.toLowerCase()}
          </span>
        </div>
      </div>
    </>
  );
};

export default SiteHeader;
