"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminOrderCard from "@/components/shared-components/profile/admin-order-card";
import { useGetAdminOrderQuery } from "@/api/api";
import {
  AdminError,
  AdminHead,
  AdminLoading,
} from "@/components/shared-components/admin-ui/admin-ui";

const back = { href: "/profile/orders", label: "Заявки" };

const AdminOrderPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetAdminOrderQuery(id, { skip: !id });

  if (data?.data) return <AdminOrderCard order={data.data} />;

  return (
    <>
      <AdminHead back={back} title="Заявка" />
      {isLoading ? (
        <AdminLoading label="Загружаем заявку" rows={4} />
      ) : (
        <AdminError error={error} fallback="Заявка не найдена" onRetry={id ? refetch : undefined} />
      )}
    </>
  );
};

export default AdminOrderPage;
