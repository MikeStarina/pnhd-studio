import { useEffect, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const DIALOG = '[role="dialog"], [role="alertdialog"]';

/**
 * Окно поверх экрана: при открытии фокус встаёт на `initial` (без него — на первую кнопку окна), Tab ходит по кругу внутри,
 * при закрытии фокус возвращается туда, откуда окно открыли. Элемент `dialog` — сам узел с role="dialog".
 */
export function useFocusTrap(dialog: RefObject<HTMLElement>, open: boolean, initial?: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = dialog.current;
    if (!open || !el) return;
    const opener = document.activeElement as HTMLElement | null;
    (initial?.current ?? el.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const active = document.activeElement;
      // Фокус на странице (кнопка под ним пропала) или на самом окне — тоже внутри: Tab ведёт к краю окна.
      const loose = active === document.body || active === el;
      // Фокус вне окна — поверх открыто другое окно (таблица размеров): его Tab не трогаем.
      if (!loose && !el.contains(active)) return;
      // Фокус во вложенном окне (подтверждение внутри листа): им занимается его собственная ловушка.
      if (!loose && active?.closest(DIALOG) !== el) return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => !item.closest('[inert]'));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first) return;
      if (e.shiftKey && (loose || active === first)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (loose || active === last)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [dialog, open, initial]);
}
