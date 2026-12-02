/** Пользовательский масштаб холста: шаг кнопок «−/+» и предел. Отдельно от DesignStage — без Konva. */
export const ZOOM_STEP = 1.25;
export const MAX_USER_ZOOM = 3;
/** Щипок на тачпаде и Ctrl+колесо: во сколько раз меняется масштаб на пиксель колеса — exp(−deltaY × rate). */
export const WHEEL_ZOOM_RATE = 0.01;
