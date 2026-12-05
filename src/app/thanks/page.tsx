import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { siteContacts } from '@/components/site/contacts';
import OrderNumbers from './order-numbers';
import OrderItems from './order-items';
import StatusScreen from '@/components/site/status-screen/status-screen';

export const metadata: Metadata = {
  title: 'Спасибо за заказ | Пинхэд Студия',
  robots: { index: false, follow: false },
};

/** Страница после оформления заказа. Без `?from=checkout` (прямой заход) — на главную. */
const Page: React.FC<{ searchParams: { [n: string]: string | undefined } }> = ({ searchParams }) => {
  if (searchParams.from !== 'checkout') redirect('/');

  return (
    <StatusScreen
      tone="success"
      title={<>Спасибо за&nbsp;заказ</>}
      text={
        <>
          Менеджер напишет тебе в&nbsp;Telegram в&nbsp;рабочее время, подтвердит заказ
          и&nbsp;пришлёт ссылку на&nbsp;оплату.
        </>
      }
      progress={{ caption: <OrderNumbers />, steps: ['Заявка принята', 'Менеджер подтвердит', 'Оплата', 'Печать'] }}
      note={`Работаем ${siteContacts.hours.toLowerCase()}`}
      actions={[
        { label: 'Вернуться в\u00a0каталог', href: '/shop' },
        { label: 'На\u00a0главную', href: '/' },
      ]}
    >
      <OrderItems />
    </StatusScreen>
  );
};

export default Page;
