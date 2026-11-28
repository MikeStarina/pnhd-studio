'use client';

import React, { useState } from 'react';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import { dtfCalculatorFunc } from '@/app/utils/dtf-calculator-utils';
import styles from './dtf-calculator.module.css';

type Params = { width: string; height: string; qty: string };
type Errors = Partial<Record<keyof Params, string>>;
type Calc = ReturnType<typeof dtfCalculatorFunc>;

const FIELDS: { name: keyof Params; label: string; unit: string; placeholder: string }[] = [
  { name: 'width', label: 'Ширина принта', unit: 'см', placeholder: '20' },
  { name: 'height', label: 'Высота принта', unit: 'см', placeholder: '30' },
  { name: 'qty', label: 'Количество', unit: 'шт', placeholder: '50' },
];

const validate = (params: Params): Errors =>
  Object.fromEntries(
    FIELDS.filter(({ name }) => !/^[1-9]\d{0,4}$/.test(params[name].trim())).map(({ name }) => [
      name,
      'Введи целое число больше нуля',
    ]),
  );

// Утилита отдаёт готовые строки «Подпись: значение» с числами вида «1.55» и «4000»: подписи берём свои,
// значения — после двоеточия, числа по-русски («1,55», «4 000»), пробелы неразрывные, чтобы число не отрывалось от единицы
const valueOf = (line: string) =>
  line
    .slice(line.indexOf(':') + 1)
    .trim()
    .replace(/\d+(?:\.\d+)?/g, (number) => Number(number).toLocaleString('ru-RU'))
    .replace(/р\.$/, '₽')
    .replace(/\s+/g, '\u00a0');

const rows = (calc: Calc): { label: string; value: string }[] => [
  { label: 'Длина плёнки', value: valueOf(calc.filmLength).replace(/м\.$/, 'м') },
  { label: 'Размер, Ш×В', value: valueOf(calc.printSize).replace(/^ШхВ\u00a0/, '').replace('х', '×').replace(/см\.$/, 'см') },
  { label: 'Раскладка', value: valueOf(calc.printOrientation) },
  { label: 'Количество', value: valueOf(calc.qty).replace(/шт\.$/, 'шт') },
  { label: 'Печать', value: valueOf(calc.printPrice) },
  { label: 'Перенос', value: valueOf(calc.transferPrice) },
];

/** Калькулятор DTF-печати: размер принта и тираж → длина плёнки и цена. Расчёт — в app/utils/dtf-calculator-utils */
const DtfCalculator: React.FC = () => {
  const [params, setParams] = useState<Params>({ width: '', height: '', qty: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [calc, setCalc] = useState<Calc | null>(null);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validate(params);
    setErrors(found);
    setCalc(Object.keys(found).length > 0 ? null : dtfCalculatorFunc(params));
  };

  // Принт шире плёнки: утилита возвращает строки без итоговой цены
  const tooBig = calc !== null && calc.totalPrice.startsWith('Итоговая');

  return (
    <Section tone="white" id="dtfcalculator" labelledBy="dtf-calc-title">
      <SectionHead
        title="Рассчитать DTF"
        titleId="dtf-calc-title"
        lead="Укажи размер принта и&nbsp;тираж&nbsp;— посчитаем длину плёнки и&nbsp;примерную стоимость"
      />
      <div className={styles.grid}>
        <form className={styles.card} onSubmit={submit} noValidate>
          {FIELDS.map(({ name, label, unit, placeholder }) => (
            <div key={name} className={styles.field}>
              <label htmlFor={`dtf-${name}`} className={styles.fieldLabel}>
                {label}, {unit}
              </label>
              <input
                id={`dtf-${name}`}
                className={styles.input}
                type="text"
                name={name}
                inputMode="numeric"
                autoComplete="off"
                placeholder={placeholder}
                value={params[name]}
                onChange={(event) => setParams({ ...params, [name]: event.target.value })}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `dtf-${name}-error` : undefined}
              />
              {errors[name] && (
                <p id={`dtf-${name}-error`} className={styles.error}>
                  {errors[name]}
                </p>
              )}
            </div>
          ))}
          <button type="submit" className={styles.submit}>
            Рассчитать
          </button>
        </form>
        <div className={styles.result} aria-live="polite">
          {calc === null && (
            <p className={styles.hint}>Введи размер принта и&nbsp;количество, нажми «Рассчитать»&nbsp;— здесь появится стоимость</p>
          )}
          {tooBig && (
            <p className={styles.hint}>
              Принт не&nbsp;помещается на&nbsp;плёнку: хотя&nbsp;бы одна сторона принта должна быть не&nbsp;больше 49&nbsp;см (по&nbsp;1&nbsp;см уходит на&nbsp;поля). Уменьши размер или&nbsp;напиши менеджеру&nbsp;— подберём решение
            </p>
          )}
          {calc !== null && !tooBig && (
            <>
              <dl className={styles.rows}>
                {rows(calc).map(({ label, value }) => (
                  <div key={label} className={styles.row}>
                    <dt className={styles.rowLabel}>{label}</dt>
                    <dd className={styles.rowValue}>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className={styles.total}>
                <span className={styles.totalLabel}>Итого</span>
                <span className={styles.totalValue}>{valueOf(`:${calc.totalPrice}`)}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </Section>
  );
};

export default DtfCalculator;
