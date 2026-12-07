"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminBlogPreview from "@/components/shared-components/profile/admin-blog-preview";
import { useGetBlogByIdQuery } from "@/api/api";
import {
  AdminError,
  AdminHead,
  AdminLoading,
} from "@/components/shared-components/admin-ui/admin-ui";

const AdminBlogPreviewPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetBlogByIdQuery(id, { skip: !id });

  if (data?.data) return <AdminBlogPreview post={data.data} />;

  return (
    <>
      <AdminHead back={{ href: "/profile/blog", label: "Блог" }} title="Предпросмотр" />
      {isLoading ? (
        <AdminLoading label="Загружаем пост" rows={4} />
      ) : (
        <AdminError error={error} fallback="Пост не найден" onRetry={id ? refetch : undefined} />
      )}
    </>
  );
};

export default AdminBlogPreviewPage;
