"use client";
import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppSelector } from "@/redux/redux-hooks";
import { useGetMeQuery } from "@/api/api";
import styles from "@/components/shared-components/admin-ui/admin-ui.module.css";

const ADMIN_SECTIONS = [
  { href: "/profile/orders", label: "Заявки" },
  { href: "/profile/products", label: "Товары" },
  { href: "/profile/categories", label: "Категории" },
  { href: "/profile/tags", label: "Теги" },
  { href: "/profile/promocodes", label: "Промокоды" },
  { href: "/profile/banners", label: "Баннеры" },
  { href: "/profile/blog", label: "Блог" },
];

/** Кабинет: меню слева (на телефоне — лента таблеток сверху) и раздел справа. */
const AccountShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname() ?? "";
  const reduxUser = useAppSelector((store) => store.auth.user);
  const { data } = useGetMeQuery();
  const user = reduxUser ?? data?.user;
  // Until /me answers, an admin address means an admin: the menu does not jump when the role arrives.
  const isAdmin = user
    ? user.role === "admin"
    : ADMIN_SECTIONS.some((section) => pathname.startsWith(section.href));
  const profileActive = pathname === "/profile" || pathname === "/profile/";
  const navRef = useRef<HTMLElement>(null);

  // On narrow screens the menu is a horizontal strip: keep the current section in view.
  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname, isAdmin]);

  return (
    <section className={styles.shell} data-layout="wide">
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
