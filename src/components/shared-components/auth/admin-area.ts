const inCabinet = (pathname: string): boolean => pathname === "/profile" || pathname.startsWith("/profile/");

const isCabinetRoot = (pathname: string): boolean => pathname.replace(/\/$/, "") === "/profile";

/**
 * Админка — кабинет пользователя с ролью admin. Пока роль не пришла, админкой считается любой адрес
 * глубже /profile: там только разделы админки, и обвязка не прыгает, когда роль появляется.
 */
export const isAdminArea = (pathname: string, role: string | undefined): boolean =>
  inCabinet(pathname) && (role ? role === "admin" : !isCabinetRoot(pathname));

/**
 * Сам /profile, пока роль не пришла: это и профиль покупателя, и вход в админку. Что показывать в этот момент,
 * решает подсказка с прошлого визита (STAFF_HINT_KEY), иначе у администратора при каждой загрузке мелькала бы шапка сайта.
 */
export const isRolePending = (pathname: string, role: string | undefined): boolean => !role && isCabinetRoot(pathname);

/**
 * Подсказка «в этом браузере работал администратор». AuthInit пишет её, когда узнаёт роль; скрипт в <head> до первой
 * отрисовки ставит по ней html[data-staff], а стили (globals.css, admin-ui) сразу показывают обвязку админки.
 * Доступов не даёт: это только вид страницы до ответа сервера.
 */
export const STAFF_HINT_KEY = "pinhead_staff";

export const rememberStaff = (isStaff: boolean): void => {
  document.documentElement.toggleAttribute("data-staff", isStaff);
  try {
    if (isStaff) localStorage.setItem(STAFF_HINT_KEY, "1");
    else localStorage.removeItem(STAFF_HINT_KEY);
  } catch {
    // хранилище недоступно — подсказка действует до перезагрузки страницы
  }
};
