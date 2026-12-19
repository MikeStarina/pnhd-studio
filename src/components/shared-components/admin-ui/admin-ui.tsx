"use client";
import React from "react";
import Link from "next/link";
import { Icon } from "@/features/constructor/ui/icons";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import styles from "./admin-ui.module.css";

type ButtonProps = {
  variant?: "primary" | "secondary" | "danger";
  /** Главная кнопка формы во всю ширину, высотой --submit-height */
  wide?: boolean;
  /** Мелкая кнопка внутри строки */
  small?: boolean;
  href?: string;
  /** Ссылка на файл или чужой адрес: обычный <a>, открывается в новой вкладке. */
  external?: boolean;
  children: React.ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className" | "style">;

/** Кнопка-действие: таблетка без стрелки. С href — ссылка того же вида. */
export const AdminButton: React.FC<ButtonProps> = ({
  variant = "primary",
  wide = false,
  small = false,
  href,
  external = false,
  children,
  type = "button",
  ...rest
}) => {
  const className = [styles.button, styles[variant], wide && styles.wide, small && styles.small]
    .filter(Boolean)
    .join(" ");
  if (href && external) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <button type={type} className={className} {...rest}>
      {children}
    </button>
  );
};

/** Второстепенное действие текстом: «Отмена», «Выйти», «Забыли пароль?». */
export const AdminTextButton: React.FC<
  { href?: string; children: React.ReactNode } & Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "className" | "style"
  >
> = ({ href, children, type = "button", ...rest }) =>
  href ? (
    <Link href={href} className={styles.textButton}>
      {children}
    </Link>
  ) : (
    <button type={type} className={styles.textButton} {...rest}>
      {children}
    </button>
  );

/** Шапка раздела: «назад», заголовок со счётчиком, пояснение и действия справа. */
export const AdminHead: React.FC<{
  title: string;
  count?: number;
  lead?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
}> = ({ title, count, lead, back, actions }) => (
  <header className={styles.head}>
    <div className={styles.headText}>
      {back && (
        <Link href={back.href} className={styles.back}>
          <Icon name="chevronLeft" size={16} />
          {back.label}
        </Link>
      )}
      <h1 className={styles.title}>
        {title}
        {count !== undefined && <span className={styles.count}>{count}</span>}
      </h1>
      {lead && <p className={styles.lead}>{lead}</p>}
    </div>
    {actions && <div className={styles.headActions}>{actions}</div>}
  </header>
);

export type AdminSortDir = "asc" | "desc";

export type AdminColumn = string | { label: string; sortKey: string };

type AdminTableProps = {
  columns: AdminColumn[];
  /** Активная сортировка; столбцы с `sortKey` становятся кнопками */
  sort?: { key: string; dir: AdminSortDir };
  onSort?: (key: string) => void;
  children: React.ReactNode;
};

/** Таблица списка. На телефоне строки становятся карточками: подпись столбца берётся из label ячейки. */
export const AdminTable: React.FC<AdminTableProps> = ({ columns, sort, onSort, children }) => (
  <table className={styles.table}>
    <thead>
      <tr>
        {columns.map((column, index) => {
          if (typeof column === "string") {
            return (
              <th key={index} scope="col">
                {column}
              </th>
            );
          }
          const active = sort?.key === column.sortKey;
          return (
            <th
              key={index}
              scope="col"
              aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
            >
              <button type="button" className={styles.sortButton} onClick={() => onSort?.(column.sortKey)}>
                {column.label}
                {active && <Icon name={sort.dir === "asc" ? "arrowUp" : "arrowDown"} size={14} />}
              </button>
            </th>
          );
        })}
      </tr>
    </thead>
    <tbody>{children}</tbody>
  </table>
);

const cellClass = {
  plain: undefined,
  main: styles.cellMain,
  muted: styles.cellMuted,
  thumb: styles.cellThumb,
  actions: styles.cellActions,
  /** Кнопки столбиком: для широких таблиц, где строка в ряд не помещается на 1280 */
  actionsStacked: styles.cellActions,
};

export const AdminCell: React.FC<{
  /** Подпись над значением в карточке на телефоне; у названия, превью и действий не нужна */
  label?: string;
  kind?: keyof typeof cellClass;
  children?: React.ReactNode;
}> = ({ label, kind = "plain", children }) => (
  <td data-label={label} className={cellClass[kind]}>
    {kind === "actions" || kind === "actionsStacked" ? (
      <div className={kind === "actions" ? styles.actions : `${styles.actions} ${styles.actionsStacked}`}>{children}</div>
    ) : (
      children
    )}
  </td>
);

export const AdminThumb: React.FC<{ src?: string; alt?: string }> = ({ src, alt = "" }) =>
  src ? (
    // eslint-disable-next-line @next/next/no-img-element -- адреса картинок с API, размеры заранее неизвестны
    <img className={styles.thumb} src={src} alt={alt} loading="lazy" />
  ) : (
    <span className={styles.thumb} aria-hidden />
  );

const badgeClass = {
  on: styles.badgeOn,
  off: styles.badgeOff,
  error: styles.badgeError,
  warn: styles.badgeWarn,
};

export const AdminBadge: React.FC<{ tone: keyof typeof badgeClass; children: React.ReactNode }> = ({
  tone,
  children,
}) => <span className={`${styles.badge} ${badgeClass[tone]}`}>{children}</span>;

/** Несколько меток в ряд */
export const AdminBadges: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className={styles.badges}>{children}</span>
);

/** Загрузка: серые строки-заглушки; экранному диктору — текст. */
export const AdminLoading: React.FC<{ label: string; rows?: number }> = ({ label, rows = 5 }) => (
  <div className={styles.skeleton} role="status" aria-live="polite">
    <span className="visually-hidden">{label}</span>
    {Array.from({ length: rows }, (_, index) => (
      <span key={index} className={styles.skeletonRow} aria-hidden />
    ))}
  </div>
);

export const AdminEmpty: React.FC<{
  title: string;
  text?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title, text, action }) => (
  <div className={styles.state}>
    <p className={styles.stateTitle}>{title}</p>
    {text && <p className={styles.stateText}>{text}</p>}
    {action}
  </div>
);

/** Ошибка загрузки раздела с кнопкой «Повторить». */
export const AdminError: React.FC<{ error: unknown; fallback?: string; onRetry?: () => void }> = ({
  error,
  fallback,
  onRetry,
}) => (
  <div className={`${styles.state} ${styles.stateError}`} role="alert">
    <p className={styles.stateTitle}>Не{" "}загрузилось</p>
    <p className={styles.stateText}>{getErrorMessage(error, fallback)}</p>
    {onRetry && (
      <AdminButton variant="secondary" onClick={onRetry}>
        Повторить
      </AdminButton>
    )}
  </div>
);

const noticeView = {
  success: { className: styles.noticeSuccess, icon: "checkMark", role: "status" },
  error: { className: styles.noticeError, icon: "alert", role: "alert" },
  info: { className: styles.noticeInfo, icon: "info", role: "status" },
} as const;

/** Сообщение после действия: «Сохранено», ошибка запроса, подсказка. */
export const AdminNotice: React.FC<{ tone: keyof typeof noticeView; children: React.ReactNode }> = ({
  tone,
  children,
}) => {
  const view = noticeView[tone];
  return (
    <p className={`${styles.notice} ${view.className}`} role={view.role}>
      <Icon name={view.icon} size={18} />
      <span>{children}</span>
    </p>
  );
};

/** Форма админки: колонка разделов шириной --admin-form-width. */
export const AdminForm: React.FC<{
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  /** Пока идёт отправка, форма помечена занятой */
  busy?: boolean;
  children: React.ReactNode;
}> = ({ onSubmit, busy = false, children }) => (
  <form className={styles.form} onSubmit={onSubmit} aria-busy={busy} noValidate>
    {children}
  </form>
);

export const AdminSection: React.FC<{
  title?: string;
  note?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, note, children }) => (
  <fieldset className={styles.section}>
    {title && <legend className={styles.sectionTitle}>{title}</legend>}
    {note && <p className={styles.sectionNote}>{note}</p>}
    {children}
  </fieldset>
);

export const AdminGrid: React.FC<{ columns?: 2 | 3; children: React.ReactNode }> = ({
  columns = 2,
  children,
}) => (
  <div className={columns === 3 ? `${styles.grid} ${styles.grid3}` : styles.grid}>{children}</div>
);

/** Кнопки формы — липкая полоса снизу. С onDelete справа «Удалить»: на телефоне — круглая кнопка с корзиной в той же строке. */
export const AdminFormActions: React.FC<{
  children: React.ReactNode;
  onDelete?: () => void;
  deleting?: boolean;
  disabled?: boolean;
}> = ({ children, onDelete, deleting = false, disabled = false }) => (
  <div className={styles.formActions}>
    {children}
    {onDelete && (
      <button
        type="button"
        className={`${styles.button} ${styles.danger} ${styles.deleteButton}`}
        disabled={disabled}
        onClick={onDelete}
      >
        <Icon name="trash" size={20} />
        <span className={styles.deleteLabel}>{deleting ? "Удаляем…" : "Удалить"}</span>
      </button>
    )}
  </div>
);

/** Превью загруженной картинки (баннер, обложка); без картинки — серая плашка с подписью. */
export const AdminPreview: React.FC<{ src?: string; alt: string; empty: string; narrow?: boolean }> = ({
  src,
  alt,
  empty,
  narrow = false,
}) => {
  const className = narrow ? `${styles.preview} ${styles.previewNarrow}` : styles.preview;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- адрес картинки с API, размеры заранее неизвестны
    <img className={className} src={src} alt={alt} />
  ) : (
    <p className={`${className} ${styles.previewEmpty}`}>{empty}</p>
  );
};

/** Данные списком «подпись — значение»: профиль, сведения о записи. */
export const AdminFacts: React.FC<{ items: { label: string; value: React.ReactNode }[] }> = ({ items }) => (
  <dl className={styles.facts}>
    {items.map((item) => (
      <div key={item.label} className={styles.fact}>
        <dt>{item.label}</dt>
        <dd>{item.value}</dd>
      </div>
    ))}
  </dl>
);
