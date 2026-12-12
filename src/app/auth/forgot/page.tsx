import React from "react";
import ForgotForm from "@/components/shared-components/auth/forgot-form";

export const metadata = { title: "Восстановление пароля | Пинхэд Студия" };

const ForgotPage = ({ searchParams }: { searchParams: { done?: string } }) => (
  <ForgotForm done={typeof searchParams.done === "string" ? searchParams.done : undefined} />
);

export default ForgotPage;
