import React from "react";
import LoginForm from "@/components/shared-components/auth/login-form";

export const metadata = { title: "Вход | Пинхэд Студия" };

const LoginPage = ({ searchParams }: { searchParams: { done?: string } }) => (
  <LoginForm done={searchParams.done} />
);

export default LoginPage;
