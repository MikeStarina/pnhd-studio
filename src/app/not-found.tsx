import React from 'react';
import type { Metadata } from 'next';
import StatusScreen from '@/components/site/status-screen/status-screen';

export const metadata: Metadata = { title: 'Страница не найдена | Пинхэд Студия' };

const NotFound: React.FC = () => (
  <StatusScreen
    tone="problem"
    title={<>Такой страницы нет</>}
    text={<>Возможно, адрес изменился или&nbsp;в&nbsp;ссылке опечатка. Начни с&nbsp;главной или&nbsp;загляни в&nbsp;каталог.</>}
    actions={[
      { label: 'На\u00a0главную', href: '/' },
      { label: 'В\u00a0каталог', href: '/shop' },
    ]}
  />
);

export default NotFound;
