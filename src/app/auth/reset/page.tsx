import React from "react";
import ResetForm from "@/components/shared-components/auth/reset-form";

export const metadata = { title: "Новый пароль | Пинхэд Студия" };

const ResetPage = ({ searchParams }: { searchParams: { wait?: string } }) => {
  const wait = Number(searchParams.wait);
  return <ResetForm wait={Number.isInteger(wait) && wait >= 0 && wait <= 60 ? wait : undefined} />;
};

export default ResetPage;
