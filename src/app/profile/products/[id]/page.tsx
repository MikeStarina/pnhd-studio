"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminProductForm from "@/components/shared-components/profile/admin-product-form";
import { useGetProductByIdQuery } from "@/api/api";
import {
  AdminError,
  AdminHead,
  AdminLoading,
} from "@/components/shared-components/admin-ui/admin-ui";

const back = { href: "/profile/products", label: "Товары" };

const AdminProductEditPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetProductByIdQuery(id, {
    skip: !id,
  });

  if (data?.data) return <AdminProductForm mode="edit" product={data.data} />;

  return (
    <>
      <AdminHead back={back} title="Товар" />
      {isLoading ? (
        <AdminLoading label="Загружаем товар" rows={4} />
      ) : (
        <AdminError error={error} fallback="Товар не найден" onRetry={id ? refetch : undefined} />
      )}
    </>
  );
};

export default AdminProductEditPage;
