import { useEffect, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Окно поверх экрана: при открытии фокус встаёт на его первую кнопку, Tab ходит по кругу внутри,
 * при закрытии фокус возвращается туда, откуда окно открыли.
 */
export function useFocusTrap(dialog: RefObject<HTMLElement>, open: boolean) {
  useEffect(() => {
    const el = dialog.current;
    if (!open || !el) return;
    const opener = document.activeElement as HTMLElement | null;
    el.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const onKey = (e: KeyboardEvent) => {
      // Фокус вне окна — поверх открыто другое окно (таблица размеров): его Tab не трогаем.
      if (e.key !== 'Tab' || !el.contains(document.activeElement)) return;
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [dialog, open]);
}
