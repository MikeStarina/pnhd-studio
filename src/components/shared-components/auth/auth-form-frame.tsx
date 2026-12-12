"use client";
import React from "react";
import { AdminButton, AdminNotice } from "@/components/shared-components/admin-ui/admin-ui";
import { getErrorMessage } from "./auth-utils";
import styles from "./auth.module.css";

/** Общий вид форм входа: заголовок, пояснение, поля, сообщения, кнопка во всю ширину и ссылки под ней. */
const AuthFormFrame: React.FC<{
  title: string;
  lead?: React.ReactNode;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  submitLabel: string;
  busyLabel: string;
  submitDisabled?: boolean;
  /** Ошибка запроса — показывается над кнопкой, введённое не стирается */
  error?: unknown;
  /** Своё сообщение с действием вместо текста ошибки — на том же месте */
  alert?: React.ReactNode;
  /** Сообщение об успехе прошлого шага: «Почта подтверждена», «Пароль сменён» */
  notice?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({
  title,
  lead,
  onSubmit,
  busy,
  submitLabel,
  busyLabel,
  submitDisabled = false,
  error,
  alert,
  notice,
  footer,
  children,
}) => (
  <form className={styles.form} onSubmit={onSubmit} aria-busy={busy}>
    <div className={styles.head}>
      <h1 className={styles.title}>{title}</h1>
      {lead && <p className={styles.lead}>{lead}</p>}
    </div>
    {notice && <AdminNotice tone="success">{notice}</AdminNotice>}
    <div className={styles.fields}>{children}</div>
    {alert ?? (Boolean(error) && <AdminNotice tone="error">{getErrorMessage(error)}</AdminNotice>)}
    <AdminButton type="submit" wide disabled={busy || submitDisabled}>
      {busy ? busyLabel : submitLabel}
    </AdminButton>
    {footer && <div className={styles.footer}>{footer}</div>}
  </form>
);

export default AuthFormFrame;
