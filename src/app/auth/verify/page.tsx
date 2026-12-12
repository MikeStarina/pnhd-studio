import React from "react";
import OtpForm from "@/components/shared-components/auth/otp-form";

export const metadata = { title: "Подтверждение почты | Пинхэд Студия" };

const VerifyPage = ({ searchParams }: { searchParams: { from?: string; wait?: string } }) => {
  const wait = Number(searchParams.wait);
  return (
    <OtpForm
      from={searchParams.from === "forgot" ? "forgot" : undefined}
      wait={Number.isInteger(wait) && wait > 0 && wait <= 60 ? wait : undefined}
    />
  );
};

export default VerifyPage;
