'use client';
import React, { useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/redux/redux-hooks';
import { actions as cartActions } from '@/redux/cart-slice/cart.slice';
import { formatPhone } from '@/components/site/phone';
import { emailSuggestion } from '@/app/utils/email';
import form from '../form/form.module.css';

export type TCheckoutErrors = Partial<Record<'name' | 'surname' | 'phone' | 'email' | 'telegram' | 'city' | 'point' | 'feedback' | 'printFiles' | 'lowQuality' | 'promo' | 'agree', string>>;

const FIELDS = [
  { key: 'name', label: 'Имя', type: 'text', autoComplete: 'given-name', placeholder: 'Как\u00a0к\u00a0тебе обращаться' },
  { key: 'surname', label: 'Фамилия', type: 'text', autoComplete: 'family-name', placeholder: 'Для\u00a0получения заказа' },
  { key: 'phone', label: 'Телефон', type: 'tel', autoComplete: 'tel', placeholder: '+7 (999) 999-99-99' },
  { key: 'telegram', label: 'Ник в\u00a0Telegram, если есть', type: 'text', autoComplete: 'off', placeholder: '@pinhead_fan' },
  { key: 'email', label: 'Почта', type: 'email', autoComplete: 'email', placeholder: 'name@example.ru' },
] as const;

/**
 * Контакты покупателя. Телефон в состоянии хранится как «+79991234567»: так его ждёт сборка заказа
 * (`checkoutOrderObjectCreateFunc` отрезает «+»), а в поле показывается с пробелами и скобками.
 * Почта с опечаткой в домене — подсказка с исправленным адресом; emailDoubt — из-за неё остановлена отправка заказа,
 * onEmailFix — исправленный адрес подставлен, ошибка поля больше не нужна.
 */
const MainUserData: React.FC<{ errors: TCheckoutErrors; emailDoubt: boolean; disabled: boolean; onEmailFix: () => void }> = ({ errors, emailDoubt, disabled, onEmailFix }) => {
  const dispatch = useAppDispatch();
  const userData = useAppSelector((store) => store.cart.userData);
  // Пока адрес набирают, он всегда похож на опечатку: подсказка ждёт ухода из поля или отправки по Enter.
  const [emailTyping, setEmailTyping] = useState(false);
  const suggestion = !emailTyping || emailDoubt ? emailSuggestion(userData.email) : null;

  const change = (key: (typeof FIELDS)[number]['key'], value: string) => {
    const digits = formatPhone(value).replace(/\D/g, '');
    dispatch(cartActions.setUserData({ id: key, value: key === 'phone' ? (digits ? `+${digits}` : '') : value }));
  };

  return (
    <fieldset className={form.section} disabled={disabled}>
      <legend className={form.legend}>
        <span className={form.step}>01</span>
        Контакты
      </legend>
      <div className={form.grid}>
        {FIELDS.map((field) => {
          const id = `checkout-${field.key}`;
          const error = errors[field.key];
          const value = field.key === 'phone' ? formatPhone(userData.phone) : userData[field.key];
          const hint = field.key === 'email' ? suggestion : null;
          return (
            <div className={form.field} key={field.key}>
              <label htmlFor={id} className={form.label}>
                {field.label}
              </label>
              <input
                id={id}
                className={form.input}
                type={field.type}
                inputMode={field.type === 'tel' ? 'tel' : undefined}
                autoComplete={field.autoComplete}
                placeholder={field.placeholder}
                maxLength={field.key === 'email' || field.key === 'telegram' ? 100 : 40}
                autoCapitalize={field.key === 'telegram' ? 'none' : undefined}
                spellCheck={field.key === 'telegram' ? false : undefined}
                value={value}
                onChange={(event) => {
                  if (field.key === 'email') setEmailTyping(true);
                  change(field.key, event.target.value);
                }}
                onBlur={field.key === 'email' ? () => setEmailTyping(false) : undefined}
                onKeyDown={field.key === 'email' ? (event) => event.key === 'Enter' && setEmailTyping(false) : undefined}
                aria-invalid={Boolean(error)}
                aria-describedby={[error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined}
              />
              {error && (
                <p id={`${id}-error`} className={form.error}>
                  {error}
                </p>
              )}
              {hint && (
                <p id={`${id}-hint`} className={form.suggest} role="status">
                  Может быть,{' '}
                  <button
                    type="button"
                    className={form.fix}
                    onClick={(event) => {
                      change('email', hint);
                      onEmailFix();
                      // Кнопка исчезает вместе с подсказкой. С клавиатуры фокус возвращаем в поле, а касанию клавиатуру не открываем.
                      if (event.detail === 0) document.getElementById(id)?.focus();
                    }}
                  >
                    {hint}
                  </button>
                  ?{emailDoubt && ' Если всё верно, нажми «Оформить заказ» ещё\u00a0раз'}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
};

export default MainUserData;
