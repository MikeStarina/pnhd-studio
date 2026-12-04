"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminTagForm from "@/components/shared-components/profile/admin-tag-form";
import { useGetTagByIdQuery } from "@/api/api";
import {
  AdminError,
  AdminHead,
  AdminLoading,
} from "@/components/shared-components/admin-ui/admin-ui";

const back = { href: "/profile/tags", label: "Теги" };

const AdminTagEditPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetTagByIdQuery(id, {
    skip: !id,
  });

  if (data?.data) return <AdminTagForm mode="edit" tag={data.data} />;

  return (
    <>
      <AdminHead back={back} title="Тег" />
      {isLoading ? (
        <AdminLoading label="Загружаем тег" rows={2} />
      ) : (
        <AdminError error={error} fallback="Тег не найден" onRetry={id ? refetch : undefined} />
      )}
    </>
  );
};

export default AdminTagEditPage;
