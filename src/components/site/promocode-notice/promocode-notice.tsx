'use client';
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAppDispatch } from '@/redux/redux-hooks';
import { actions as cartActions } from '@/redux/cart-slice/cart.slice';
import { Icon } from '@/features/constructor/ui/icons';
import styles from './promocode-notice.module.css';

// Код приходит из адреса ссылки: принимаем только буквы, цифры, «-» и «_», иначе ссылку считаем битой и молчим
const PROMOCODE = /^[\p{L}\p{N}_-]{1,32}$/u;

/**
 * Уведомление о промокоде из ссылки (`?promocode=`): код кладётся в корзину и подставится при оформлении заказа.
 * Тёмная карточка по центру под шапкой — внизу стоит уведомление о cookie. Закрывается крестиком.
 */
const PromocodeNotice: React.FC = () => {
  const dispatch = useAppDispatch();
  const raw = useSearchParams().get('promocode')?.trim() ?? '';
  const promocode = PROMOCODE.test(raw) ? raw : '';
  const [closed, setClosed] = useState('');

  useEffect(() => {
    if (promocode) dispatch(cartActions.setUserPromocode(promocode));
  }, [dispatch, promocode]);

  // Живая область стоит всегда: читалки экрана озвучивают то, что появилось внутри неё, а не вставленное вместе с ней
  return (
    <div role="status">
      {promocode && closed !== promocode && (
        <div className={styles.notice}>
          <p className={styles.text}>
            Промокод <span className={styles.code}>{promocode}</span> сохранён&nbsp;— применишь его при&nbsp;оформлении заказа
          </p>
          <button type="button" className={styles.close} onClick={() => setClosed(promocode)} aria-label="Закрыть">
            <Icon name="close" size={18} stroke={2} />
          </button>
        </div>
      )}
    </div>
  );
};

export default PromocodeNotice;
