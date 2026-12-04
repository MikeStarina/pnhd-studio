import React from "react";
import Link from "next/link";
import styles from "./auth-layout.module.css";

export default function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <section className={styles.screen} data-layout="wide">
      <div className={styles.top}>
        <Link href="/" className={styles.logo} aria-label="Пинхэд Студия — на главную">
          {/* eslint-disable-next-line @next/next/no-img-element -- векторный логотип, как в шапке сайта */}
          <img src="/brand/logo-ru.svg" alt="" width={192} height={28} />
        </Link>
      </div>
      <div className={styles.card}>{children}</div>
    </section>
  );
}
