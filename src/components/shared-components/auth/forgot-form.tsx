"use client";
import React, { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthFormFrame from "./auth-form-frame";
import { AdminNotice, AdminTextButton } from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";
import { useAppDispatch } from "@/redux/redux-hooks";
import { actions as authActions } from "@/redux/auth-slice/auth.slice";
import { useForgotPasswordMutation, useResendOtpMutation } from "@/api/api";
import { getErrorCode, getErrorMessage } from "./auth-utils";
import styles from "./auth.module.css";

/** Почему код восстановления не отправлен — по машинному коду ответа API */
type TProblem =
  | { kind: "not_registered"; email: string }
  | { kind: "not_verified"; email: string }
  | { kind: "cooldown"; email: string; until: number };

const secondsLeft = (until: number) => Math.max(0, Math.ceil((until - Date.now()) / 1000));

const ForgotForm: React.FC = () => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<TProblem | null>(null);
  const [, setTick] = useState(0);
  const [forgotPassword, { isLoading, error, reset }] = useForgotPasswordMutation();
  const [resendOtp, { isLoading: isResending, error: resendError, reset: resetResend }] =
    useResendOtpMutation();

  const cooldownUntil = problem?.kind === "cooldown" ? problem.until : 0;
  useEffect(() => {
    if (!cooldownUntil) return;
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      if (secondsLeft(cooldownUntil) === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    setProblem(null);
    resetResend();
    try {
      await forgotPassword({ email: trimmedEmail }).unwrap();
      dispatch(authActions.setPendingEmail(trimmedEmail));
      router.push("/auth/reset");
    } catch (err) {
      const { code, retryAfter } = getErrorCode(err);
      if (code === "not_registered" || code === "not_verified") {
        setProblem({ kind: code, email: trimmedEmail });
      } else if (code === "cooldown" && retryAfter) {
        setProblem({ kind: "cooldown", email: trimmedEmail, until: Date.now() + retryAfter * 1000 });
      }
    }
  };

  const changeEmail = (value: string) => {
    setEmail(value);
    if (problem || error || resendError) {
      setProblem(null);
      reset();
      resetResend();
    }
  };

  const openResetWithCode = (cooldown: TProblem & { kind: "cooldown" }) => {
    dispatch(authActions.setPendingEmail(cooldown.email));
    router.push(`/auth/reset?wait=${secondsLeft(cooldown.until)}`);
  };

  const confirmEmail = async (address: string) => {
    try {
      await resendOtp({ email: address, purpose: "register" }).unwrap();
    } catch (err) {
      // Inside the resend pause the code sent a minute ago still works.
      if (getErrorCode(err).code !== "cooldown") return;
    }
    dispatch(authActions.setPendingEmail(address));
    router.push("/auth/verify");
  };

  const alert = (() => {
    if (!problem) return undefined;
    if (problem.kind === "not_registered") {
      return (
        <div className={styles.alert}>
          <AdminNotice tone="error">Аккаунта с&nbsp;такой почтой нет. Проверь адрес или&nbsp;зарегистрируйся.</AdminNotice>
          <AdminTextButton href={`/auth/register?email=${encodeURIComponent(problem.email)}`}>
            Зарегистрироваться
          </AdminTextButton>
        </div>
      );
    }
    if (problem.kind === "not_verified") {
      return (
        <div className={styles.alert}>
          <AdminNotice tone="error">
            {resendError
              ? getErrorMessage(resendError)
              : "Почта не\u00a0подтверждена. Пришлём код подтверждения\u00a0— после него можно войти или\u00a0сменить пароль."}
          </AdminNotice>
          <AdminTextButton onClick={() => confirmEmail(problem.email)} disabled={isResending}>
            {isResending ? "Отправляем код…" : "Подтвердить почту"}
          </AdminTextButton>
        </div>
      );
    }
    const left = secondsLeft(problem.until);
    return (
      <div className={styles.alert}>
        <AdminNotice tone="info">
          {left > 0
            ? `Код уже отправлен, новый можно запросить через ${left}\u00a0с. Введи код из\u00a0последнего письма.`
            : "Можно запросить новый код."}
        </AdminNotice>
        <AdminTextButton onClick={() => openResetWithCode(problem)}>Ввести код</AdminTextButton>
      </div>
    );
  })();

  return (
    <AuthFormFrame
      title="Восстановление пароля"
      lead="Укажи почту, на&nbsp;неё придёт код для&nbsp;нового пароля."
      onSubmit={submitHandler}
      busy={isLoading}
      submitLabel="Отправить код"
      busyLabel="Отправляем код…"
      error={error}
      alert={alert}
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
        onChange={changeEmail}
      />
    </AuthFormFrame>
  );
};

export default ForgotForm;
