"use client";
import React from "react";
import { useParams } from "next/navigation";
import AdminPromocodeForm from "@/components/shared-components/profile/admin-promocode-form";
import { useGetPromocodeByIdQuery } from "@/api/api";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import styles from "@/app/profile/profile.module.css";

const AdminPromocodeEditPage = () => {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const { data, isLoading, error, refetch } = useGetPromocodeByIdQuery(id, {
    skip: !id,
  });

  if (!id) {
    return <p className={styles.admin_error}>Некорректный id промокода</p>;
  }

  if (isLoading) {
    return <p className={styles.admin_status}>Загружаем промокод...</p>;
  }

  if (error || !data?.data) {
    return (
      <div>
        <p className={styles.admin_error}>
          {getErrorMessage(error, "Промокод не найден")}
        </p>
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

  return <AdminPromocodeForm mode="edit" promocode={data.data} />;
};

export default AdminPromocodeEditPage;
