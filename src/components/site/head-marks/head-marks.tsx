'use client';
import { useEffect } from 'react';

/**
 * Ставит метки из <head> ещё раз после гидратации. Если HTML сервера не совпал со страницей (расширение браузера,
 * переводчик), React перерисовывает документ с нуля, и метки на <html> пропадают.
 * Стоит раньше RevealObserver: его эффект должен видеть js-reveal.
 */
const HeadMarks: React.FC = () => {
  useEffect(() => {
    (window as unknown as { __headMarks?: () => void }).__headMarks?.();
  }, []);
  return null;
};

export default HeadMarks;
