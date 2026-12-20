'use client';
import React, { useEffect, useRef, useState } from 'react';
import { siteContacts } from '@/components/site/contacts';
import StatusScreen from '@/components/site/status-screen/status-screen';
import { rub } from '@/components/catalog/data';
import { loadPayment, retryPayment, type PaymentInfo } from '@/features/payments/api';
import numbers from '../../thanks/order-numbers.module.css';

const POLL_EVERY_MS = 3000;
const POLL_LIMIT_MS = 60_000;

type Screen =
  | { kind: 'loading' }
  | { kind: 'slow'; info: PaymentInfo }
  | { kind: 'info'; info: PaymentInfo }
  | { kind: 'notFound' }
  | { kind: 'error' };

type Action = React.ComponentProps<typeof StatusScreen>['actions'][number];

const HOME: Action = { label: 'На\u00a0главную', href: '/' };
const CONTACTS: Action = { label: 'Контакты', href: '/contacts' };

const phoneLink = <a href={siteContacts.phoneHref}>{siteContacts.phone}</a>;

/** Оплата заказа: ждём подтверждение банка и показываем итог. Повторная оплата — только по ключу из ссылки. */
const PayClient: React.FC<{ id: string; paymentKey: string }> = ({ id, paymentKey }) => {
  const [screen, setScreen] = useState<Screen>({ kind: paymentKey ? 'loading' : 'notFound' });
  // Новый круг проверки: «Проверить ещё раз», «Повторить» и возврат на страницу кнопкой «Назад» из банка.
  const [round, setRound] = useState(0);
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryError, setRetryError] = useState('');
  const retrying = useRef(false);

  useEffect(() => {
    if (!paymentKey) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();
    const poll = async () => {
      const result = await loadPayment(id, paymentKey);
      if (stopped) return;
      if (result.kind === 'notFound') return setScreen({ kind: 'notFound' });
      if (result.kind === 'error') return setScreen({ kind: 'error' });
      if (result.info.status !== 'awaiting') return setScreen({ kind: 'info', info: result.info });
      if (Date.now() - startedAt >= POLL_LIMIT_MS) return setScreen({ kind: 'slow', info: result.info });
      timer = setTimeout(poll, POLL_EVERY_MS);
    };
    setScreen({ kind: 'loading' });
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id, paymentKey, round]);

  // Из банка кнопкой «Назад» страница возвращается из памяти браузера с занятой кнопкой: сбрасываем и проверяем заново.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      retrying.current = false;
      setRetryBusy(false);
      setRound((n) => n + 1);
    };
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, []);

  const retry = async () => {
    if (retrying.current) return;
    retrying.current = true;
    setRetryBusy(true);
    setRetryError('');
    const result = await retryPayment(id, paymentKey);
    if (result.kind === 'bank') return window.location.assign(result.url);
    retrying.current = false;
    setRetryBusy(false);
    if (result.kind === 'paid') return setRound((n) => n + 1);
    if (result.kind === 'notFound') return setScreen({ kind: 'notFound' });
    setRetryError(result.kind === 'unavailable'
      ? 'Повторить оплату сейчас нельзя. Напиши нам\u00a0— поможем.'
      : 'Не\u00a0удалось создать новую ссылку. Проверь соединение и\u00a0нажми «Оплатить снова» ещё раз.');
  };

  const again: Action = { label: 'Оплатить снова', onClick: retry, busy: retryBusy };
  const view = describe(screen, { again, recheck: () => setRound((n) => n + 1) });
  const note = retryError ? <span role="alert">{retryError}</span> : view.note;

  return (
    <>
      <p className="visually-hidden" role="status">{view.title}</p>
      <StatusScreen key={`${screen.kind}-${'info' in screen ? screen.info.status : ''}`} tone={view.tone} title={view.title} text={view.text} note={note} actions={view.actions} />
    </>
  );
};

function describe(screen: Screen, { again, recheck }: { again: Action; recheck: () => void }): {
  tone: 'success' | 'problem' | 'neutral';
  title: string;
  text: React.ReactNode;
  note?: React.ReactNode;
  actions: Action[];
} {
  if (screen.kind === 'loading')
    return { tone: 'neutral', title: 'Проверяем оплату…', text: 'Банк подтверждает платёж, обычно это занимает несколько секунд. Страницу можно не\u00a0закрывать.', actions: [HOME] };

  if (screen.kind === 'notFound')
    return {
      tone: 'problem',
      title: 'Ссылка на\u00a0оплату не\u00a0найдена',
      text: <>Проверь, что ссылка скопирована целиком. Если не&nbsp;помогло, напиши или&nbsp;позвони нам: {phoneLink}.</>,
      actions: [CONTACTS, HOME],
    };

  if (screen.kind === 'error')
    return {
      tone: 'problem',
      title: 'Не\u00a0удалось проверить оплату',
      text: 'Не\u00a0получилось связаться с\u00a0сервером. Проверь интернет и\u00a0нажми «Повторить».',
      actions: [{ label: 'Повторить', onClick: recheck }, HOME],
    };

  if (screen.kind === 'slow')
    return {
      tone: 'neutral',
      title: 'Оплата ещё не\u00a0пришла',
      text: 'Если оплата уже прошла, подожди минуту и\u00a0проверь ещё раз. Если нет, вернись к\u00a0оплате.',
      actions: [
        ...(screen.info.paymentUrl ? [{ label: 'Перейти к\u00a0оплате', onClick: () => window.location.assign(screen.info.paymentUrl!) }] : []),
        { label: 'Проверить ещё раз', onClick: recheck },
      ],
    };

  const { status, amount, numbers: orders } = screen.info;
  const orderLine = orders.length ? (
    <>{orders.length > 1 ? 'Заказы' : 'Заказ'} <span className={numbers.value}>{orders.join(', ')}</span></>
  ) : undefined;

  switch (status) {
    case 'paid':
      return {
        tone: 'success',
        title: 'Заказ оплачен',
        text: `Мы получили ${rub(amount)}. Менеджер свяжется с\u00a0тобой, чек придёт на\u00a0почту.`,
        note: orderLine,
        actions: [HOME, { label: 'Вернуться в\u00a0каталог', href: '/shop' }],
      };
    case 'failed':
      return {
        tone: 'problem',
        title: 'Оплата не\u00a0прошла',
        text: 'Деньги не\u00a0списаны. Попробуй ещё раз или\u00a0выбери другой банк.',
        note: orderLine,
        actions: [again, CONTACTS],
      };
    case 'expired':
      return {
        tone: 'problem',
        title: 'Ссылка на\u00a0оплату истекла',
        text: 'Заказ сохранён. Нажми «Оплатить снова», и\u00a0мы создадим новую ссылку.',
        note: orderLine,
        actions: [again, CONTACTS],
      };
    case 'canceled':
      return {
        tone: 'problem',
        title: 'Оплата отменена',
        text: 'Оплатить заказ по\u00a0этой ссылке уже нельзя. Напиши нам\u00a0— разберёмся.',
        note: orderLine,
        actions: [CONTACTS, HOME],
      };
    case 'refunded':
    case 'partially_refunded':
      return {
        tone: 'neutral',
        title: 'Деньги возвращены',
        text: status === 'refunded'
          ? 'Возврат отправлен туда, откуда шла оплата. Банк может зачислить его в\u00a0течение нескольких дней.'
          : 'Часть суммы возвращена туда, откуда шла оплата. Банк может зачислить её в\u00a0течение нескольких дней. Подробности расскажет менеджер.',
        note: orderLine,
        actions: [HOME, CONTACTS],
      };
    default:
      // awaiting здесь не бывает: ожидание — экраны loading и slow
      return { tone: 'neutral', title: 'Проверяем оплату…', text: '', actions: [HOME] };
  }
}

export default PayClient;
