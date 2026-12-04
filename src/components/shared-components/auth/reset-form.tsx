"use client";
import React, { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthFormFrame from "./auth-form-frame";
import { AdminTextButton } from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";
import { useAppDispatch, useAppSelector } from "@/redux/redux-hooks";
import { actions as authActions } from "@/redux/auth-slice/auth.slice";
import { useResetPasswordMutation, useResendOtpMutation } from "@/api/api";

const RESEND_COOLDOWN = 60;

const ResetForm: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const pendingEmail = useAppSelector((store) => store.auth.pendingEmail);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);
  const [resetPassword, { isLoading, error }] = useResetPasswordMutation();
  const [resendOtp, { isLoading: isResending, error: resendError }] = useResendOtpMutation();

  useEffect(() => {
    if (!pendingEmail) router.replace("/auth/forgot");
  }, [pendingEmail, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await resetPassword({ email: pendingEmail, code, newPassword }).unwrap();
      dispatch(authActions.resetAuthFlow());
      router.push("/auth/login?done=reset");
    } catch {
      /* error is rendered from the mutation state */
    }
  };

  const resendHandler = async () => {
    try {
      await resendOtp({ email: pendingEmail, purpose: "reset" }).unwrap();
      setCooldown(RESEND_COOLDOWN);
    } catch {
      /* error is rendered from the mutation state */
    }
  };

  return (
    <AuthFormFrame
      title="Новый пароль"
      lead={
        <>
          Код отправлен на&nbsp;<b>{pendingEmail}</b>. Введи его и&nbsp;придумай новый пароль.
        </>
      }
      onSubmit={submitHandler}
      busy={isLoading}
      submitLabel="Сохранить пароль"
      busyLabel="Сохраняем…"
      submitDisabled={code.length !== 6 || newPassword.length < 6}
      error={error || resendError}
      footer={
        <>
          <AdminTextButton onClick={resendHandler} disabled={cooldown > 0 || isResending}>
            {cooldown > 0 ? `Новый код через ${cooldown} с` : "Прислать код ещё раз"}
          </AdminTextButton>
          <AdminTextButton href="/auth/login">Назад ко&nbsp;входу</AdminTextButton>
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
    </AuthFormFrame>
  );
};

export default ResetForm;
