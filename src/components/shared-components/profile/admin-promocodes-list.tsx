"use client";
import React from "react";
import Link from "next/link";
import {
  useDeletePromocodeMutation,
  useGetAdminPromocodesQuery,
  useUpdatePromocodeMutation,
} from "@/api/api";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import styles from "@/app/profile/profile.module.css";
import { IPromocode } from "@/app/utils/types";
import {
  formatDay,
  getPromocodeStatus,
  ratioToPercent,
} from "@/app/utils/promocode";

const statusView = {
  active: { label: "Действует", className: styles.admin_badgeOn },
  off: { label: "Выключен", className: styles.admin_badgeOff },
  expired: { label: "Истёк", className: styles.admin_badgeExpired },
};

const AdminPromocodesList: React.FC = () => {
  const { data, isLoading, error, refetch } = useGetAdminPromocodesQuery();
  const [updatePromocode, { isLoading: isUpdating, error: updateError }] =
    useUpdatePromocodeMutation();
  const [deletePromocode, { isLoading: isDeleting, error: deleteError }] =
    useDeletePromocodeMutation();

  const items = data?.data ?? [];
  const isBusy = isUpdating || isDeleting;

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
        `Удалить промокод «${item.name}»? Это нельзя отменить. Чтобы только остановить действие, выключите\u00a0его.`
      )
    )
      return;
    try {
      await deletePromocode(item._id).unwrap();
    } catch {
      /* error from mutation state */
    }
  };

  if (isLoading) {
    return <p className={styles.admin_status}>Загружаем промокоды...</p>;
  }

  if (error) {
    return (
      <div>
        <p className={styles.admin_error}>{getErrorMessage(error)}</p>
        <button
          type="button"
          className={styles.admin_buttonSecondary}
          onClick={refetch}
        >
          Повторить
        </button>
      </div>
    );
  }

  const actionError = updateError || deleteError;

  return (
    <div>
      <div className={styles.admin_header}>
        <h1 className={styles.admin_title}>Промокоды</h1>
        <Link href="/profile/promocodes/new" className={styles.admin_button}>
          Создать
        </Link>
      </div>

      {actionError && (
        <p className={styles.admin_error}>{getErrorMessage(actionError)}</p>
      )}

      {items.length === 0 ? (
        <div>
          <p className={styles.admin_status}>Промокодов пока нет</p>
          <Link href="/profile/promocodes/new" className={styles.admin_button}>
            Создать промокод
          </Link>
        </div>
      ) : (
        <table className={styles.admin_table}>
          <thead>
            <tr>
              <th>Код</th>
              <th>Что даёт</th>
              <th>Срок</th>
              <th>Статус</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const statusKey = getPromocodeStatus(item);
              const status = statusView[statusKey];
              return (
                <tr key={item._id}>
                  <td>
                    <Link
                      href={`/profile/promocodes/${item._id}`}
                      className={styles.admin_rowLink}
                    >
                      {item.name}
                    </Link>
                  </td>
                  <td>
                    {item.mechanic === "freeShipping"
                      ? "Бесплатная доставка"
                      : `−${ratioToPercent(item.discount_ratio)}%`}
                  </td>
                  <td>
                    {item.expiresAt
                      ? `до ${formatDay(item.expiresAt)}`
                      : "бессрочно"}
                  </td>
                  <td>
                    <span className={status.className}>{status.label}</span>
                  </td>
                  <td>
                    <div className={styles.admin_actions}>
                      {statusKey === "expired" ? (
                        // Switching an expired code on or off changes nothing for customers: the date has to move.
                        <Link
                          href={`/profile/promocodes/${item._id}`}
                          className={styles.admin_buttonSecondary}
                        >
                          Продлить
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className={styles.admin_buttonSecondary}
                          disabled={isBusy}
                          onClick={() => toggleHandler(item)}
                        >
                          {item.isActive ? "Выключить" : "Включить"}
                        </button>
                      )}
                      <Link
                        href={`/profile/promocodes/${item._id}`}
                        className={styles.admin_buttonSecondary}
                      >
                        Изменить
                      </Link>
                      <button
                        type="button"
                        className={styles.admin_buttonDanger}
                        disabled={isBusy}
                        onClick={() => deleteHandler(item)}
                      >
                        Удалить
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default AdminPromocodesList;
