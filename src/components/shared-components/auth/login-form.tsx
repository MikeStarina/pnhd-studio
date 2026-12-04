"use client";
import React, { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getPostAuthPath } from "./auth-utils";
import AuthFormFrame from "./auth-form-frame";
import { AdminTextButton } from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";
import { useAppDispatch, useAppSelector } from "@/redux/redux-hooks";
import { actions as authActions } from "@/redux/auth-slice/auth.slice";
import { useLoginMutation } from "@/api/api";

const notices = {
  verified: "Почта подтверждена. Теперь войди с паролем.",
  reset: "Пароль сменён. Войди с новым паролем.",
};

const LoginForm: React.FC<{ done?: string }> = ({ done }) => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((store) => store.auth.user);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [login, { isLoading, error }] = useLoginMutation();

  useEffect(() => {
    if (user) router.replace(getPostAuthPath(user));
  }, [user, router]);

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      const res = await login({ email: email.trim(), password }).unwrap();
      dispatch(authActions.setUser(res.user));
      router.push(getPostAuthPath(res.user));
    } catch {
      /* error is rendered from the mutation state */
    }
  };

  return (
    <AuthFormFrame
      title="Вход"
      lead="Личный кабинет Пинхэд Студии."
      notice={done && Object.prototype.hasOwnProperty.call(notices, done) ? notices[done as keyof typeof notices] : undefined}
      onSubmit={submitHandler}
      busy={isLoading}
      submitLabel="Войти"
      busyLabel="Входим…"
      error={error}
      footer={
        <>
          <AdminTextButton href="/auth/register">Регистрация</AdminTextButton>
          <AdminTextButton href="/auth/forgot">Забыл пароль?</AdminTextButton>
        </>
      }
    >
      <TextField
        type="email"
        label="Почта"
        required
        autoComplete="email"
        inputMode="email"
        placeholder="name@example.ru"
        value={email}
        onChange={setEmail}
      />
      <TextField
        type="password"
        label="Пароль"
        required
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
      />
    </AuthFormFrame>
  );
};

export default LoginForm;
