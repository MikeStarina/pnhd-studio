'use client';
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { EASE_OUT_SOFT, motionPixels, motionSeconds } from '@/styles/motion';
import { readOrderNumbers } from '../checkout/sent-orders';
import styles from './order-numbers.module.css';

/** Номера заявок на изделия со своим принтом: по ним покупатель называет заказ менеджеру. Строка под заголовком «Спасибо». */
const OrderNumbers: React.FC = () => {
  const [numbers, setNumbers] = useState<string[]>([]);
  useEffect(() => setNumbers(readOrderNumbers()), []);
  if (!numbers.length) return null;
  return (
    <motion.p
      className={styles.numbers}
      // Встаёт сразу за заголовком карточки (status-screen.tsx): номера читаются из браузера уже после её появления
      initial={{ opacity: 0, y: motionPixels('--reveal-shift') }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: motionSeconds('--duration-reveal-part'), ease: EASE_OUT_SOFT, delay: motionSeconds('--reveal-stagger') * 2 }}
    >
      {numbers.length > 1 ? 'Заявки' : 'Заявка'} <span className={styles.value}>{numbers.join(', ')}</span>
    </motion.p>
  );
};

export default OrderNumbers;
