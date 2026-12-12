import React from "react";
import RegisterForm from "@/components/shared-components/auth/register-form";

export const metadata = { title: "Регистрация | Пинхэд Студия" };

const RegisterPage = ({ searchParams }: { searchParams: { email?: string } }) => (
  <RegisterForm initialEmail={typeof searchParams.email === "string" ? searchParams.email.slice(0, 254) : ""} />
);

export default RegisterPage;
