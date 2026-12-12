"use client";
import React, { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthFormFrame from "./auth-form-frame";
import { AdminTextButton } from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";
import { useAppDispatch, useAppSelector } from "@/redux/redux-hooks";
import { actions as authActions } from "@/redux/auth-slice/auth.slice";
import { useRegisterMutation } from "@/api/api";
import ConsentField from "@/components/site/consent-field/consent-field";
import { formatPhone } from "@/components/site/phone";

/** initialEmail — почта из ссылки «Зарегистрироваться» на форме восстановления */
const RegisterForm: React.FC<{ initialEmail?: string }> = ({ initialEmail = "" }) => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((store) => store.auth.user);
  const [email, setEmail] = useState(initialEmail);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [agreeError, setAgreeError] = useState("");
  const [register, { isLoading, error }] = useRegisterMutation();

  useEffect(() => {
    if (user) router.replace("/profile");
  }, [user, router]);

  const phoneDigits = phone.replace(/\D/g, "");
  const isValid =
    email.trim() !== "" && name.trim() !== "" && phoneDigits.length === 11 && password.length >= 6;

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!agree) {
      setAgreeError("Отметь согласие на обработку персональных данных, иначе зарегистрироваться не получится");
      document.getElementById("register-agree")?.focus();
      return;
    }
    const trimmedEmail = email.trim();
    try {
      await register({
        email: trimmedEmail,
        name: name.trim(),
        phone: `+${phoneDigits}`,
        password,
      }).unwrap();
      dispatch(authActions.setPendingEmail(trimmedEmail));
      router.push("/auth/verify");
    } catch {
      /* error is rendered from the mutation state */
    }
  };

  return (
    <AuthFormFrame
      title="Регистрация"
      lead="После регистрации пришлём код на&nbsp;почту для&nbsp;подтверждения."
      onSubmit={submitHandler}
      busy={isLoading}
      submitLabel="Зарегистрироваться"
      busyLabel="Отправляем код…"
      submitDisabled={!isValid}
      error={error}
      footer={<AdminTextButton href="/auth/login">Уже есть аккаунт? Войти</AdminTextButton>}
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
        label="Имя"
        required
        autoComplete="name"
        placeholder="Как&nbsp;к&nbsp;тебе обращаться"
        value={name}
        onChange={setName}
      />
      <TextField
        type="tel"
        label="Телефон"
        required
        autoComplete="tel"
        inputMode="tel"
        placeholder="+7 (999) 999-99-99"
        value={phone}
        onChange={(value) => setPhone(formatPhone(value))}
      />
      <TextField
        type="password"
        label="Пароль"
        required
        autoComplete="new-password"
        hint="Не&nbsp;короче 6&nbsp;символов"
        value={password}
        onChange={setPassword}
      />
      <ConsentField
        id="register-agree"
        checked={agree}
        error={agreeError}
        onChange={(checked) => {
          setAgree(checked);
          if (checked) setAgreeError("");
        }}
      />
    </AuthFormFrame>
  );
};

export default RegisterForm;
