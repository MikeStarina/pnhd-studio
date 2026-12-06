'use client';
import React from 'react';
import { usePathname } from 'next/navigation';
import { useAppSelector } from '@/redux/redux-hooks';
import { isAdminArea } from '@/components/shared-components/auth/admin-area';

/**
 * Скрывает обвязку сайта там, где она мешает: на входе и в админке — шапку и подвал (у админки своя полоса
 * с логотипом и ссылкой на сайт), в конструкторе — только подвал (шапка остаётся, чтобы можно было вернуться на сайт).
 * Кабинет покупателя остаётся с шапкой сайта.
 */
const ChromeGate: React.FC<{ part: 'header' | 'footer'; children: React.ReactNode }> = ({ part, children }) => {
  const pathname = usePathname() ?? '';
  const role = useAppSelector((store) => store.auth.user?.role);
  const inConstructor = pathname.includes('/constructor');
  const bare =
    pathname.startsWith('/auth') ||
    isAdminArea(pathname, role) ||
    (inConstructor && (part === 'footer' || pathname !== '/constructor'));
  return bare ? null : <>{children}</>;
};

export default ChromeGate;
