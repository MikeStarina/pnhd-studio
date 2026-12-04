"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminBlogForm from "@/components/shared-components/profile/admin-blog-form";
import { useGetBlogByIdQuery } from "@/api/api";
import {
  AdminError,
  AdminHead,
  AdminLoading,
} from "@/components/shared-components/admin-ui/admin-ui";

const back = { href: "/profile/blog", label: "Блог" };

const AdminBlogEditPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetBlogByIdQuery(id, {
    skip: !id,
  });

  if (data?.data) return <AdminBlogForm mode="edit" post={data.data} />;

  return (
    <>
      <AdminHead back={back} title="Пост" />
      {isLoading ? (
        <AdminLoading label="Загружаем пост" rows={4} />
      ) : (
        <AdminError error={error} fallback="Пост не найден" onRetry={id ? refetch : undefined} />
      )}
    </>
  );
};

export default AdminBlogEditPage;
