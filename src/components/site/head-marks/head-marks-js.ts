import { STAFF_HINT_KEY } from '@/components/shared-components/auth/admin-area';
import { SEASON_JS } from '@/components/site/season/season';

/**
 * Скрипт для <head>, до первой отрисовки. Метки на <html>: js-reveal (скрытие блоков до появления), data-staff
 * (вид админки до ответа о роли), метки сезона. Если скрипт появления не запустился за 3 с — reveal-all показывает всё.
 * Метки ставит window.__headMarks: HeadMarks вызывает её ещё раз после гидратации (см. там).
 */
export const HEAD_MARKS_JS = `window.__headMarks=function(){var h=document.documentElement;h.classList.add('js-reveal');try{if(localStorage.getItem('${STAFF_HINT_KEY}')==='1')h.setAttribute('data-staff','')}catch(e){}${SEASON_JS}};window.__headMarks();setTimeout(function(){if(!window.__revealReady)document.documentElement.classList.add('reveal-all')},3000);`;
