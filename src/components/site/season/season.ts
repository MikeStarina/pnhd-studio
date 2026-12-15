/**
 * Новогоднее оформление сайта. Окно дат — по Москве; вне окна всё сезонное скрыто само, без выкладки.
 * На <html> скрипт до первой отрисовки ставит две метки:
 * data-season-window — окно открыто (видна кнопка в шапке), data-season — оформление включено (видны акценты).
 * Посетитель выключает оформление кнопкой в шапке, выбор хранится в браузере.
 */
export const SEASON = 'newyear';
const from = Date.parse('2026-12-15T00:00:00+03:00');
const to = Date.parse('2027-01-11T00:00:00+03:00');
// Ключ с годом: выбор «выключено» не переходит на следующий сезон
export const SEASON_OFF_KEY = 'season-off-newyear-2026';

/** Слова сезона для бегущих строк главной */
export const SEASON_WORDS = ['Подарки к\u00a0Новому году'];

export const SEASON_JS = `(function(){var n=Date.now();if(n<${from}||n>=${to})return;var h=document.documentElement,off=false;h.setAttribute('data-season-window','');try{off=localStorage.getItem('${SEASON_OFF_KEY}')==='1'}catch(e){}if(!off)h.setAttribute('data-season','${SEASON}')})();`;
