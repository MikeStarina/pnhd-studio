"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminPromocodeForm from "@/components/shared-components/profile/admin-promocode-form";
import { useGetPromocodeByIdQuery } from "@/api/api";
import {
  AdminError,
  AdminHead,
  AdminLoading,
} from "@/components/shared-components/admin-ui/admin-ui";

const back = { href: "/profile/promocodes", label: "Промокоды" };

const AdminPromocodeEditPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetPromocodeByIdQuery(id, {
    skip: !id,
  });

  if (data?.data) return <AdminPromocodeForm mode="edit" promocode={data.data} />;

  return (
    <>
      <AdminHead back={back} title="Промокод" />
      {isLoading ? (
        <AdminLoading label="Загружаем промокод" rows={4} />
      ) : (
        <AdminError error={error} fallback="Промокод не найден" onRetry={id ? refetch : undefined} />
      )}
    </>
  );
};

export default AdminPromocodeEditPage;
