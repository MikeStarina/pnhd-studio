"use client";
import React, { useId, useState } from "react";
import { Icon } from "@/features/constructor/ui/icons";
import styles from "./admin-ui.module.css";

type FieldFrameProps = {
  id: string;
  label: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
};

/** Подпись, ввод, подсказка и ошибка — общая рамка всех полей. */
const FieldFrame: React.FC<FieldFrameProps> = ({ id, label, required, hint, error, children }) => (
  <div className={styles.field}>
    <label htmlFor={id} className={styles.label}>
      {label}
      {required && (
        <span className={styles.required} aria-hidden>
          {" "}*
        </span>
      )}
    </label>
    <div className={styles.control}>{children}</div>
    {hint && !error && (
      <p id={`${id}-hint`} className={styles.hint}>
        {hint}
      </p>
    )}
    {error && (
      <p id={`${id}-error`} className={styles.error}>
        {error}
      </p>
    )}
  </div>
);

const describedBy = (id: string, hint: unknown, error?: string) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined;

type TextFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: React.ReactNode;
  /** Многострочное поле: от четырёх строк, тянется вниз */
  multiline?: boolean;
  /** Единица после значения: «%», «₽», «шт.» */
  suffix?: string;
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "className" | "style" | "children"
>;

/** Текстовое поле. У пароля — кнопка «показать». */
export const TextField: React.FC<TextFieldProps> = ({
  label,
  value,
  onChange,
  error,
  hint,
  multiline = false,
  suffix,
  required,
  type = "text",
  id: idProp,
  ...rest
}) => {
  const autoId = useId();
  const id = idProp ?? autoId;
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  const common = {
    id,
    required,
    "aria-invalid": Boolean(error),
    "aria-describedby": describedBy(id, hint, error),
  };

  return (
    <FieldFrame id={id} label={label} required={required} hint={hint} error={error}>
      {multiline ? (
        <textarea
          {...common}
          className={`${styles.input} ${styles.textarea}`}
          value={value}
          placeholder={rest.placeholder}
          maxLength={rest.maxLength}
          disabled={rest.disabled}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...rest}
          {...common}
          type={isPassword && shown ? "text" : type}
          className={styles.input}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {suffix && <span className={styles.suffix}>{suffix}</span>}
      {isPassword && (
        <button
          type="button"
          className={styles.reveal}
          aria-label={shown ? "Скрыть пароль" : "Показать пароль"}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
        >
          <Icon name={shown ? "eyeOff" : "eye"} size={20} />
        </button>
      )}
    </FieldFrame>
  );
};

type SelectFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** Пустой первый пункт «не выбрано» */
  placeholder?: string;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  disabled?: boolean;
};

/** Выбор из списка: родной select (на телефоне — системный список), шеврон из набора иконок. */
export const SelectField: React.FC<SelectFieldProps> = ({
  label,
  value,
  onChange,
  options,
  placeholder,
  error,
  hint,
  required,
  disabled,
}) => {
  const id = useId();
  return (
    <FieldFrame id={id} label={label} required={required} hint={hint} error={error}>
      <select
        id={id}
        className={`${styles.input} ${styles.select}`}
        value={value}
        required={required}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, hint, error)}
        onChange={(event) => onChange(event.target.value)}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={20} className={styles.selectIcon} />
    </FieldFrame>
  );
};

/** Галочка: «Показывать на сайте», «Новинка». */
export const CheckField: React.FC<{
  label: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: React.ReactNode;
  disabled?: boolean;
}> = ({ label, checked, onChange, hint, disabled }) => (
  <label className={styles.check}>
    <input
      type="checkbox"
      className={styles.checkInput}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
    />
    <span className={styles.checkBox} aria-hidden>
      <Icon name="checkMark" size={16} stroke={2.4} />
    </span>
    <span className={styles.checkText}>
      {label}
      {hint && <span className={styles.checkHint}>{hint}</span>}
    </span>
  </label>
);

/** Переключатель «вкл/выкл» с мгновенным действием, без кнопки «Сохранить»: показ товара на сайте. */
export const SwitchField: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Подпись только для экранного диктора: в таблице видимая подпись — заголовок столбца */
  labelHidden?: boolean;
}> = ({ label, checked, onChange, disabled, labelHidden }) => (
  <label className={styles.switch}>
    <input
      type="checkbox"
      role="switch"
      className={styles.checkInput}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
    />
    <span className={styles.switchTrack} aria-hidden />
    <span className={labelHidden ? styles.visuallyHidden : styles.checkText}>{label}</span>
  </label>
);

/** Несколько галочек в ряд. */
export const CheckGroup: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className={styles.checks}>{children}</div>
);

/** Выбор нескольких значений таблетками: категории, теги, размеры. */
export const ChipsField: React.FC<{
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  hint?: React.ReactNode;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}> = ({ label, options, value, onChange, hint, error, required, disabled }) => {
  const id = useId();
  const toggle = (option: string) =>
    onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  return (
    <fieldset
      className={styles.chips}
      disabled={disabled}
      aria-describedby={describedBy(id, hint, error)}
    >
      <legend className={`${styles.label} ${styles.chipsLegend}`}>
        {label}
        {required && (
          <span className={styles.required} aria-hidden>
            {" "}*
          </span>
        )}
      </legend>
      {options.length === 0 && <p className={styles.hint}>Пока не{" "}из{" "}чего выбрать</p>}
      {options.map((option) => (
        <label key={option.value} className={styles.chip}>
          <input
            type="checkbox"
            className={styles.checkInput}
            checked={value.includes(option.value)}
            onChange={() => toggle(option.value)}
          />
          {option.label}
        </label>
      ))}
      {hint && !error && (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      )}
    </fieldset>
  );
};

/** Загрузка файла: пунктирная зона во всю ширину, как «Файлы для печати». */
export const FileField: React.FC<{
  title: string;
  hint?: React.ReactNode;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}> = ({ title, hint, accept, multiple, disabled, onFiles }) => (
  <label className={styles.drop}>
    <input
      type="file"
      className={styles.dropInput}
      accept={accept}
      multiple={multiple}
      disabled={disabled}
      onChange={(event) => {
        onFiles(Array.from(event.target.files ?? []));
        event.target.value = "";
      }}
    />
    <Icon name="upload" size={22} />
    <span>
      <span className={styles.dropTitle}>{title}</span>
      {hint && (
        <>
          <br />
          {hint}
        </>
      )}
    </span>
  </label>
);
