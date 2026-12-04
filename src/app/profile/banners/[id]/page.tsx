"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminBannerForm from "@/components/shared-components/profile/admin-banner-form";
import { useGetBannerByIdQuery } from "@/api/api";
import {
  AdminError,
  AdminHead,
  AdminLoading,
} from "@/components/shared-components/admin-ui/admin-ui";

const back = { href: "/profile/banners", label: "Баннеры" };

const AdminBannerEditPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetBannerByIdQuery(id, {
    skip: !id,
  });

  if (data?.data) return <AdminBannerForm mode="edit" banner={data.data} />;

  return (
    <>
      <AdminHead back={back} title="Баннер" />
      {isLoading ? (
        <AdminLoading label="Загружаем баннер" rows={4} />
      ) : (
        <AdminError error={error} fallback="Баннер не найден" onRetry={id ? refetch : undefined} />
      )}
    </>
  );
};

export default AdminBannerEditPage;
