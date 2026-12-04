"use client";
import React, { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import AuthFormFrame from "./auth-form-frame";
import { AdminTextButton } from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";
import { useAppDispatch } from "@/redux/redux-hooks";
import { actions as authActions } from "@/redux/auth-slice/auth.slice";
import { useForgotPasswordMutation } from "@/api/api";

const ForgotForm: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [email, setEmail] = useState("");
  const [forgotPassword, { isLoading, error }] = useForgotPasswordMutation();

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    try {
      await forgotPassword({ email: trimmedEmail }).unwrap();
      dispatch(authActions.setPendingEmail(trimmedEmail));
      router.push("/auth/reset");
    } catch {
      /* error is rendered from the mutation state */
    }
  };

  return (
    <AuthFormFrame
      title="Восстановление пароля"
      lead="Укажи почту, на&nbsp;неё придёт код для&nbsp;нового пароля."
      onSubmit={submitHandler}
      busy={isLoading}
      submitLabel="Отправить код"
      busyLabel="Отправляем код…"
      error={error}
      footer={<AdminTextButton href="/auth/login">Назад ко&nbsp;входу</AdminTextButton>}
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
    </AuthFormFrame>
  );
};

export default ForgotForm;
