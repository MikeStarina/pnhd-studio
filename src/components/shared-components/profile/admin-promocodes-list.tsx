"use client";
import React from "react";
import Link from "next/link";
import {
  useDeletePromocodeMutation,
  useGetAdminPromocodesQuery,
  useUpdatePromocodeMutation,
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
} from "@/components/shared-components/admin-ui/admin-ui";
import { IPromocode } from "@/app/utils/types";
import {
  formatDay,
  getPromocodeStatus,
  ratioToPercent,
} from "@/app/utils/promocode";

const statusView = {
  active: { label: "Действует", tone: "on" },
  off: { label: "Выключен", tone: "off" },
  expired: { label: "Истёк", tone: "error" },
} as const;

const AdminPromocodesList: React.FC = () => {
  const { data, isLoading, error, refetch } = useGetAdminPromocodesQuery();
  const [updatePromocode, { isLoading: isUpdating, error: updateError }] =
    useUpdatePromocodeMutation();
  const [deletePromocode, { isLoading: isDeleting, error: deleteError }] =
    useDeletePromocodeMutation();

  const items = data?.data ?? [];
  const isBusy = isUpdating || isDeleting;
  const actionError = updateError || deleteError;

  const toggleHandler = async (item: IPromocode) => {
    try {
      await updatePromocode({
        id: item._id,
        body: { isActive: !item.isActive },
      }).unwrap();
    } catch {
      /* error from mutation state */
    }
  };

  const deleteHandler = async (item: IPromocode) => {
    if (
      !window.confirm(
        `Удалить промокод «${item.name}»? Это нельзя отменить. Чтобы только остановить действие, выключи его.`
      )
    )
      return;
    try {
      await deletePromocode(item._id).unwrap();
    } catch {
      /* error from mutation state */
    }
  };

  const create = <AdminButton href="/profile/promocodes/new">Создать промокод</AdminButton>;

  return (
    <>
      <AdminHead
        title="Промокоды"
        count={isLoading || error ? undefined : items.length}
        lead="Скидка в&nbsp;корзине по&nbsp;коду. Выключенный или истёкший код покупатель ввести не&nbsp;сможет."
        actions={items.length > 0 ? create : undefined}
      />

      {actionError && <AdminNotice tone="error">{getErrorMessage(actionError)}</AdminNotice>}

      {isLoading ? (
        <AdminLoading label="Загружаем промокоды" />
      ) : error ? (
        <AdminError error={error} onRetry={refetch} />
      ) : items.length === 0 ? (
        <AdminEmpty
          title="Промокодов пока нет"
          text="Создай первый: код, размер скидки и&nbsp;срок действия."
          action={create}
        />
      ) : (
        <AdminTable columns={["Код", "Что даёт", "Срок", "Статус", ""]}>
          {items.map((item) => {
            const statusKey = getPromocodeStatus(item);
            const status = statusView[statusKey];
            return (
              <tr key={item._id}>
                <AdminCell kind="main">
                  <Link href={`/profile/promocodes/${item._id}`}>{item.name}</Link>
                </AdminCell>
                <AdminCell label="Что даёт">
                  {item.mechanic === "freeShipping"
                    ? "Бесплатная доставка"
                    : `−${ratioToPercent(item.discount_ratio)} %`}
                </AdminCell>
                <AdminCell label="Срок" kind="muted">
                  {item.expiresAt ? `до ${formatDay(item.expiresAt)}` : "бессрочно"}
                </AdminCell>
                <AdminCell label="Статус">
                  <AdminBadge tone={status.tone}>{status.label}</AdminBadge>
                </AdminCell>
                <AdminCell kind="actions">
                  {statusKey === "expired" ? (
                    // Switching an expired code on or off changes nothing for customers: the date has to move.
                    <AdminButton variant="secondary" href={`/profile/promocodes/${item._id}`}>
                      Продлить
                    </AdminButton>
                  ) : (
                    <AdminButton
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() => toggleHandler(item)}
                    >
                      {item.isActive ? "Выключить" : "Включить"}
                    </AdminButton>
                  )}
                  <AdminButton variant="secondary" href={`/profile/promocodes/${item._id}`}>
                    Изменить
                  </AdminButton>
                  <AdminButton
                    variant="danger"
                    disabled={isBusy}
                    onClick={() => deleteHandler(item)}
                  >
                    Удалить
                  </AdminButton>
                </AdminCell>
              </tr>
            );
          })}
        </AdminTable>
      )}
    </>
  );
};

export default AdminPromocodesList;
