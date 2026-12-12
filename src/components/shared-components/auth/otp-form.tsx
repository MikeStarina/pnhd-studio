"use client";
import React, { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AuthFormFrame from "./auth-form-frame";
import { AdminTextButton } from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";
import { useAppDispatch, useAppSelector } from "@/redux/redux-hooks";
import { actions as authActions } from "@/redux/auth-slice/auth.slice";
import { useVerifyOtpMutation, useResendOtpMutation } from "@/api/api";

const RESEND_COOLDOWN = 60;

const OtpForm: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const pendingEmail = useAppSelector((store) => store.auth.pendingEmail);
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);
  const [verifyOtp, { isLoading, error }] = useVerifyOtpMutation();
  const [resendOtp, { isLoading: isResending, error: resendError }] = useResendOtpMutation();

  // After success the flow is reset on the way to login: do not bounce back to the first step.
  const finished = useRef(false);
  useEffect(() => {
    if (!pendingEmail && !finished.current) router.replace("/auth/register");
  }, [pendingEmail, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await verifyOtp({ email: pendingEmail, code }).unwrap();
      finished.current = true;
      dispatch(authActions.resetAuthFlow());
      router.push("/auth/login?done=verified");
    } catch {
      /* error is rendered from the mutation state */
    }
  };

  const resendHandler = async () => {
    try {
      await resendOtp({ email: pendingEmail, purpose: "register" }).unwrap();
      setCooldown(RESEND_COOLDOWN);
    } catch {
      /* error is rendered from the mutation state */
    }
  };

  return (
    <AuthFormFrame
      title="Подтверди почту"
      lead={
        <>
          Мы отправили код из&nbsp;6&nbsp;цифр на&nbsp;<b>{pendingEmail}</b>. Письмо может попасть в&nbsp;«Спам».
        </>
      }
      onSubmit={submitHandler}
      busy={isLoading}
      submitLabel="Подтвердить"
      busyLabel="Проверяем…"
      submitDisabled={code.length !== 6}
      error={error || resendError}
      footer={
        <>
          <AdminTextButton onClick={resendHandler} disabled={cooldown > 0 || isResending}>
            {cooldown > 0 ? `Новый код через ${cooldown} с` : "Прислать код ещё раз"}
          </AdminTextButton>
          <AdminTextButton href="/auth/register">Изменить почту</AdminTextButton>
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
    </AuthFormFrame>
  );
};

export default OtpForm;
