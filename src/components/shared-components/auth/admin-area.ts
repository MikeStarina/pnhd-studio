/**
 * Админка — кабинет пользователя с ролью admin. Пока роль не пришла, админкой считается любой адрес
 * внутри /profile: там только разделы админки, и обвязка не прыгает, когда роль появляется.
 */
export const isAdminArea = (pathname: string, role: string | undefined): boolean =>
  pathname.startsWith("/profile") &&
  (role ? role === "admin" : pathname.replace(/\/$/, "") !== "/profile");
