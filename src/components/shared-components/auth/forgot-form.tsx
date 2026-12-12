"use client";
import React, { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AuthFormFrame from "./auth-form-frame";
import { AdminNotice, AdminTextButton } from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";
import { useAppDispatch, useAppSelector } from "@/redux/redux-hooks";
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

/** done=verified — вернулись после подтверждения почты: почта уже в поле, осталось запросить код */
const ForgotForm: React.FC<{ done?: string }> = ({ done }) => {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const pendingEmail = useAppSelector((store) => store.auth.pendingEmail);
  // Only the address just confirmed is filled in: one left by an abandoned step stays out of the field.
  const verifiedEmail = done === "verified" ? pendingEmail : "";
  const [email, setEmail] = useState(verifiedEmail);
  const [showVerified, setShowVerified] = useState(Boolean(verifiedEmail));
  // Each submit, confirm and edit bumps it: an answer that arrives after the form moved on is dropped.
  const attempt = useRef(0);
  const [problem, setProblem] = useState<TProblem | null>(null);
  const [, setTick] = useState(0);
  // Kept here, not taken from the mutation: only the answer to the latest attempt may show up.
  const [failure, setFailure] = useState<unknown>(null);
  const [forgotPassword, { isLoading }] = useForgotPasswordMutation();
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
    const id = ++attempt.current;
    setShowVerified(false);
    setProblem(null);
    setFailure(null);
    resetResend();
    try {
      await forgotPassword({ email: trimmedEmail }).unwrap();
      if (id !== attempt.current) return;
      dispatch(authActions.setPendingEmail(trimmedEmail));
      router.push("/auth/reset");
    } catch (err) {
      if (id !== attempt.current) return;
      const { code, retryAfter } = getErrorCode(err);
      if (code === "not_registered" || code === "not_verified") {
        setProblem({ kind: code, email: trimmedEmail });
      } else if (code === "cooldown" && retryAfter) {
        setProblem({ kind: "cooldown", email: trimmedEmail, until: Date.now() + retryAfter * 1000 });
      } else {
        setFailure(err);
      }
    }
  };

  const changeEmail = (value: string) => {
    setEmail(value);
    attempt.current += 1;
    setShowVerified(false);
    setProblem(null);
    setFailure(null);
    resetResend();
  };

  const openResetWithCode = (cooldown: TProblem & { kind: "cooldown" }) => {
    dispatch(authActions.setPendingEmail(cooldown.email));
    router.push(`/auth/reset?wait=${secondsLeft(cooldown.until)}`);
  };

  const confirmEmail = async (address: string) => {
    const id = ++attempt.current;
    const wait = await resendOtp({ email: address, purpose: "register" })
      .unwrap()
      .then(
        () => undefined,
        // Inside the resend pause the code sent a minute ago still works: open its screen with the remaining pause.
        (err) => {
          const { code, retryAfter } = getErrorCode(err);
          return code === "cooldown" ? retryAfter ?? 0 : null;
        }
      );
    if (id !== attempt.current || wait === null) return;
    dispatch(authActions.setPendingEmail(address));
    router.push(`/auth/verify?from=forgot${wait ? `&wait=${wait}` : ""}`);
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
      error={failure}
      alert={alert}
      notice={
        showVerified ? "Почта подтверждена. Теперь запроси код для\u00a0нового пароля." : undefined
      }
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
