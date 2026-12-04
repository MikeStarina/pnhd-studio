import type { IAuthUser } from "@/api/api";

export const getPostAuthPath = (_user?: Pick<IAuthUser, "role">) =>
  "/profile";

export const getErrorMessage = (
  error: unknown,
  fallback = "Что-то пошло не\u00a0так. Попробуй ещё раз."
): string => {
  if (error && typeof error === "object") {
    if ("status" in error && (error as { status?: unknown }).status === "FETCH_ERROR") {
      return "Нет связи с\u00a0сервером. Проверь интернет и\u00a0попробуй ещё раз.";
    }
    if ("data" in error) {
      const data = (error as { data?: unknown }).data;
      if (data && typeof data === "object" && "message" in data) {
        const message = (data as { message?: unknown }).message;
        if (typeof message === "string") return message;
      }
    }
  }
  return fallback;
};
