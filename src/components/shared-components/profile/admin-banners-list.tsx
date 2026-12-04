"use client";
import React from "react";
import Link from "next/link";
import {
  useDeleteBannerMutation,
  useGetAdminBannersQuery,
} from "@/api/api";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import {
  AdminBadge,
  AdminButton,
  AdminCell,
  AdminEmpty,
  AdminError,
  AdminHead,
  AdminLoading,
  AdminNotice,
  AdminTable,
  AdminThumb,
} from "@/components/shared-components/admin-ui/admin-ui";
import { IBanner } from "@/app/utils/types";

const AdminBannersList: React.FC = () => {
  const { data, isLoading, error, refetch } = useGetAdminBannersQuery();
  const [deleteBanner, { isLoading: isDeleting, error: deleteError }] =
    useDeleteBannerMutation();

  const banners = data?.data ?? [];

  const deleteHandler = async (banner: IBanner) => {
    if (!window.confirm("Удалить этот баннер? Это нельзя отменить.")) return;
    try {
      await deleteBanner(banner._id).unwrap();
    } catch {
      /* error from mutation state */
    }
  };

  const create = <AdminButton href="/profile/banners/new">Создать баннер</AdminButton>;

  return (
    <>
      <AdminHead
        title="Баннеры"
        count={isLoading || error ? undefined : banners.length}
        lead="Карусель на&nbsp;главной странице. Чем меньше порядок, тем раньше показывается баннер."
        actions={banners.length > 0 ? create : undefined}
      />

      {deleteError && <AdminNotice tone="error">{getErrorMessage(deleteError)}</AdminNotice>}

      {isLoading ? (
        <AdminLoading label="Загружаем баннеры" />
      ) : error ? (
        <AdminError error={error} onRetry={refetch} />
      ) : banners.length === 0 ? (
        <AdminEmpty
          title="Баннеров пока нет"
          text="Создай первый: картинки для&nbsp;компьютера и&nbsp;телефона и&nbsp;ссылка."
          action={create}
        />
      ) : (
        <AdminTable columns={["Компьютер", "Телефон", "Ссылка", "Порядок", "Статус", ""]}>
          {banners.map((banner) => (
            <tr key={banner._id}>
              <AdminCell kind="thumb">
                <AdminThumb src={banner.imageUrl} />
              </AdminCell>
              <AdminCell label="Телефон" kind="thumb">
                <AdminThumb src={banner.mobileImageUrl || undefined} />
              </AdminCell>
              <AdminCell kind="main">
                <Link href={`/profile/banners/${banner._id}`}>{banner.link}</Link>
              </AdminCell>
              <AdminCell label="Порядок" kind="muted">
                {banner.order}
              </AdminCell>
              <AdminCell label="Статус">
                <AdminBadge tone={banner.isActive ? "on" : "off"}>
                  {banner.isActive ? "Включён" : "Выключен"}
                </AdminBadge>
              </AdminCell>
              <AdminCell kind="actions">
                <AdminButton variant="secondary" href={`/profile/banners/${banner._id}`}>
                  Изменить
                </AdminButton>
                <AdminButton
                  variant="danger"
                  disabled={isDeleting}
                  onClick={() => deleteHandler(banner)}
                >
                  Удалить
                </AdminButton>
              </AdminCell>
            </tr>
          ))}
        </AdminTable>
      )}
    </>
  );
};

export default AdminBannersList;
