"use client";
import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppSelector } from "@/redux/redux-hooks";
import { useGetMeQuery } from "@/api/api";
import { Icon } from "@/features/constructor/ui/icons";
import { isAdminArea, isRolePending } from "./admin-area";
import styles from "@/components/shared-components/admin-ui/admin-ui.module.css";

const ADMIN_SECTIONS = [
  { href: "/profile/orders", label: "Заявки" },
  { href: "/profile/products", label: "Товары" },
  { href: "/profile/categories", label: "Категории" },
  { href: "/profile/tags", label: "Теги" },
  { href: "/profile/promocodes", label: "Промокоды" },
  { href: "/profile/banners", label: "Баннеры" },
  { href: "/profile/promo-bar", label: "Полоса сайта" },
  { href: "/profile/blog", label: "Блог" },
];

/**
 * Кабинет: меню слева (на телефоне — лента таблеток сверху) и раздел справа.
 * В админке шапки сайта нет (ChromeGate): сверху своя узкая полоса — логотип и ссылка на сайт.
 */
const AccountShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname() ?? "";
  const reduxUser = useAppSelector((store) => store.auth.user);
  const { data } = useGetMeQuery();
  const user = reduxUser ?? data?.user;
  // Until /me answers, an admin address means an admin: the menu does not jump when the role arrives.
  const isAdmin = isAdminArea(pathname, user?.role);
  // On /profile before the role arrives the admin bar is rendered for staff only (html[data-staff], see admin-area).
  const pending = isRolePending(pathname, user?.role);
  const profileActive = pathname === "/profile" || pathname === "/profile/";
  const navRef = useRef<HTMLElement>(null);

  // On narrow screens the menu is a horizontal strip: keep the current section in view.
  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname, isAdmin]);

  return (
    <section className={styles.shell} data-layout="wide" data-admin={isAdmin || undefined} data-pending={pending || undefined}>
      {(isAdmin || pending) && (
        <div className={styles.topbar}>
          <Link href="/profile" className={styles.topbarLogo} aria-label="Пинхэд Студия — админка">
            {/* eslint-disable-next-line @next/next/no-img-element -- векторный логотип, как в шапке сайта */}
            <img src="/brand/logo-ru.svg" alt="" width={192} height={28} />
          </Link>
          <Link href="/" className={styles.topbarLink}>
            На&nbsp;сайт
            <Icon name="arrowUpRight" size={16} />
          </Link>
        </div>
      )}
      <nav ref={navRef} className={styles.nav} aria-label="Кабинет">
        <p className={styles.navTitle}>Кабинет</p>
        <Link
          href="/profile"
          className={styles.navLink}
          aria-current={profileActive ? "page" : undefined}
        >
          Профиль
        </Link>
        {isAdmin && <span className={styles.navSplit} aria-hidden />}
        {isAdmin &&
          ADMIN_SECTIONS.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className={styles.navLink}
              aria-current={pathname.startsWith(section.href) ? "page" : undefined}
            >
              {section.label}
            </Link>
          ))}
      </nav>
      <div className={styles.content}>{children}</div>
    </section>
  );
};

export default AccountShell;
