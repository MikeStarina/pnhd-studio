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

/** Подменю пункта шапки: у «Каталога» — разделы, у «Методов нанесения» — методы с подстраницами */
const SUBMENU: Record<string, 'catalog' | 'methods'> = { '/shop': 'catalog', '/methods': 'methods' };

const PanelLink: React.FC<{ link: NavLink; className: string; onPick: () => void }> = ({ link, className, onPick }) => (
  <Link href={link.href} className={className} onClick={onPick}>
    {link.label}
  </Link>
);

/** Выпадающая панель пункта шапки. Открывается наведением (CSS) и кнопкой-стрелкой (data-open) */
const NavPanel: React.FC<{ id: string; label: string; kind: 'catalog' | 'methods'; open: boolean; onPick: () => void }> = ({
  id,
  label,
  kind,
  open,
  onPick,
}) => (
  <div id={id} role="region" aria-label={label} className={styles.panel} data-open={open || undefined} data-kind={kind}>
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
                    <PanelLink key={link.href} link={link} className={styles.panelLink} onPick={onPick} />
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
  // Подменю шапки, открытое кнопкой-стрелкой (наведение открывает панель само, через CSS)
  const [navOpen, setNavOpen] = useState<string | null>(null);
  // Подменю в бургере, раскрытое стрелкой
  const [menuGroup, setMenuGroup] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  const burger = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const inConstructor = pathname?.includes('/constructor') ?? false;
  const cartCount = useAppSelector((store) => (store.cart.order?.length ?? 0) + store.cartDesigns.items.length);

  useEffect(() => {
    setMenuOpen(false);
    setNavOpen(null);
  }, [pathname]);

  useEffect(() => {
    if (!navOpen) return;
    // Escape закрывает подменю и возвращает фокус на его стрелку; щелчок мимо шапки — просто закрывает
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      nav.current?.querySelector<HTMLButtonElement>(`[aria-controls="nav-${navOpen.slice(1)}"]`)?.focus();
      setNavOpen(null);
    };
    const onDown = (event: PointerEvent) => {
      if (!nav.current?.contains(event.target as Node)) setNavOpen(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [navOpen]);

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
    return () => {
      document.documentElement.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <>
      <header className={styles.header} data-source="header">
        <div className={styles.bar}>
          <Link href="/" className={styles.logo} aria-label="Пинхэд Студия — на главную">
            <img src="/brand/logo-ru.svg" alt="" width={192} height={28} />
          </Link>

          <nav ref={nav} className={styles.nav} aria-label="Основное меню">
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
              const id = `nav-${item.href.slice(1)}`;
              const open = navOpen === item.href;
              return (
                <div key={item.label} className={styles.navItem} data-open={open || undefined}>
                  {link}
                  <button
                    type="button"
                    className={styles.navToggle}
                    aria-expanded={open}
                    aria-controls={id}
                    aria-label={`Разделы: ${item.label}`}
                    onClick={() => setNavOpen(open ? null : item.href)}
                  >
                    <Icon name="chevronDown" size={14} />
                  </button>
                  <NavPanel id={id} label={item.label} kind={kind} open={open} onPick={() => setNavOpen(null)} />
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
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className={menuOpen ? styles.burgerLinesOpen : styles.burgerLines} />
            </button>
          </div>
        </div>
      </header>

      {/* Переключатель — строкой под капсулой, уезжает вместе со страницей. В конструкторе его нет: там экран под шапкой */}
      {!inConstructor && (
        <div className={styles.directionRow}>
          <DirectionSwitch />
        </div>
      )}

      <div
        className={styles.menuBackdrop}
        data-open={menuOpen || undefined}
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Меню всегда на странице, чтобы анимировать и открытие, и закрытие; закрытое скрыто через visibility */}
      <div id="site-menu" className={styles.menu} data-open={menuOpen || undefined}>
        <nav className={styles.menuNav} aria-label="Меню">
          {[...siteNav, { label: 'Блог', href: '/blog' }].map((item, i) => {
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
                {/* На телефоне крупный пункт сам раскрывает разделы: стрелке рядом с ним не хватает ширины.
                    Ссылка на весь раздел — последней строкой списка */}
                <button
                  type="button"
                  className={styles.menuLink}
                  aria-expanded={open}
                  aria-controls={id}
                  onClick={() => setMenuGroup(open ? null : item.href)}
                >
                  <span className={styles.menuLabel}>{item.label}</span>
                  <span className={styles.menuChevron}>
                    <Icon name="chevronDown" size={24} />
                  </span>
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
