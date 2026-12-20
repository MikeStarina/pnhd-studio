import React from 'react';
import type { Metadata } from 'next';
import PayClient from './payClient';

export const metadata: Metadata = {
  title: 'Оплата заказа | Пинхэд Студия',
  robots: { index: false, follow: false },
};

/** Страница оплаты заказа: сюда возвращается покупатель из банка. Ключ платежа — в `?k=`, без него ссылка не открывается. */
const Page: React.FC<{ params: { id: string }; searchParams: { k?: string | string[] } }> = ({ params, searchParams }) => (
  <PayClient id={params.id} paymentKey={typeof searchParams.k === 'string' ? searchParams.k : ''} />
);

export default Page;
