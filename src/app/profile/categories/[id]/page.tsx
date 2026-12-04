"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminCategoryForm from "@/components/shared-components/profile/admin-category-form";
import { useGetCategoryByIdQuery } from "@/api/api";
import {
  AdminError,
  AdminHead,
  AdminLoading,
} from "@/components/shared-components/admin-ui/admin-ui";

const back = { href: "/profile/categories", label: "Категории" };

const AdminCategoryEditPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetCategoryByIdQuery(id, {
    skip: !id,
  });

  if (data?.data) return <AdminCategoryForm mode="edit" category={data.data} />;

  return (
    <>
      <AdminHead back={back} title="Категория" />
      {isLoading ? (
        <AdminLoading label="Загружаем категорию" rows={2} />
      ) : (
        <AdminError error={error} fallback="Категория не найдена" onRetry={id ? refetch : undefined} />
      )}
    </>
  );
};

export default AdminCategoryEditPage;
