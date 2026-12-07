"use client";
import React, { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/redux/redux-hooks";
import { actions as authActions } from "@/redux/auth-slice/auth.slice";
import {
  useLogoutMutation,
  useRequestChangePasswordMutation,
  useChangePasswordMutation,
} from "@/api/api";
import { getErrorMessage } from "./auth-utils";
import {
  AdminButton,
  AdminFacts,
  AdminForm,
  AdminFormActions,
  AdminHead,
  AdminLoading,
  AdminNotice,
  AdminSection,
  AdminTextButton,
} from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";
import AdminOrdersSummary from "@/components/shared-components/profile/admin-orders-summary";

const AccountView: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((store) => store.auth.user);
  const [isChanging, setIsChanging] = useState(false);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [logout, { isLoading: isLoggingOut }] = useLogoutMutation();
  const [requestChange, { isLoading: isRequesting, error: requestError }] =
    useRequestChangePasswordMutation();
  const [changePassword, { isLoading: isSaving, error }] = useChangePasswordMutation();

  const logoutHandler = async () => {
    try {
      await logout().unwrap();
    } catch {
      /* clear locally regardless */
    }
    dispatch(authActions.setUser(null));
    dispatch(authActions.resetAuthFlow());
    router.push("/");
  };

  const requestChangeHandler = async () => {
    setSuccessMessage("");
    try {
      await requestChange().unwrap();
      setIsChanging(true);
    } catch {
      /* error rendered below */
    }
  };

  const changeSubmitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSuccessMessage("");
    try {
      await changePassword({ code, newPassword }).unwrap();
      setIsChanging(false);
      setCode("");
      setNewPassword("");
      setSuccessMessage("Пароль сменён.");
    } catch {
      /* error rendered below */
    }
  };

  if (!user) {
    return (
      <>
        <AdminHead title="Профиль" />
        <AdminLoading label="Загружаем профиль" rows={3} />
      </>
    );
  }

  return (
    <>
      <AdminHead
        title="Профиль"
        actions={
          <AdminButton variant="secondary" onClick={logoutHandler} disabled={isLoggingOut}>
            {isLoggingOut ? "Выходим…" : "Выйти"}
          </AdminButton>
        }
      />

      {user.role === "admin" && <AdminOrdersSummary />}

      <AdminFacts
        items={[
          { label: "Имя", value: user.name },
          { label: "Почта", value: user.email },
          { label: "Телефон", value: user.phone },
          ...(user.role === "admin" ? [{ label: "Роль", value: "администратор" }] : []),
        ]}
      />

      {!isChanging ? (
        <AdminSection title="Пароль" note="Пришлём код на&nbsp;почту, с&nbsp;ним задашь новый пароль.">
          {successMessage && <AdminNotice tone="success">{successMessage}</AdminNotice>}
          {requestError && <AdminNotice tone="error">{getErrorMessage(requestError)}</AdminNotice>}
          <div>
            <AdminButton onClick={requestChangeHandler} disabled={isRequesting}>
              {isRequesting ? "Отправляем код…" : "Сменить пароль"}
            </AdminButton>
          </div>
        </AdminSection>
      ) : (
        <AdminForm onSubmit={changeSubmitHandler} busy={isSaving}>
          <AdminSection
            title="Новый пароль"
            note={
              <>
                Код отправлен на&nbsp;<b>{user.email}</b>.
              </>
            }
          >
            <TextField
              label="Код из письма"
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(value) => setCode(value.replace(/\D/g, ""))}
            />
            <TextField
              type="password"
              label="Новый пароль"
              required
              autoComplete="new-password"
              hint="Не&nbsp;короче 6&nbsp;символов"
              value={newPassword}
              onChange={setNewPassword}
            />
          </AdminSection>
          {error && <AdminNotice tone="error">{getErrorMessage(error)}</AdminNotice>}
          <AdminFormActions>
            <AdminButton
              type="submit"
              disabled={isSaving || code.length !== 6 || newPassword.length < 6}
            >
              {isSaving ? "Сохраняем…" : "Сохранить пароль"}
            </AdminButton>
            <AdminTextButton onClick={() => setIsChanging(false)}>Отмена</AdminTextButton>
          </AdminFormActions>
        </AdminForm>
      )}
    </>
  );
};

export default AccountView;
