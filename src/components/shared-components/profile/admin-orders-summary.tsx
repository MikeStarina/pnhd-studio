"use client";
import React from "react";
import { useGetOrdersSummaryQuery } from "@/api/api";
import {
  AdminButton,
  AdminError,
  AdminLoading,
  AdminSection,
} from "@/components/shared-components/admin-ui/admin-ui";
import { IOrdersPeriodSummary } from "@/app/utils/types";
import { formatRub } from "@/app/utils/admin-orders";
import styles from "./admin-orders.module.css";

const ORDER_WORD = { one: "заявка", few: "заявки", many: "заявок", other: "заявки" } as const;
const plural = new Intl.PluralRules("ru");
const orderWord = (count: number) => ORDER_WORD[plural.select(count) as keyof typeof ORDER_WORD] ?? "заявок";

const Period: React.FC<{ title: string; summary: IOrdersPeriodSummary }> = ({ title, summary }) => (
  <div className={styles.period}>
    <h3 className={styles.periodTitle}>{title}</h3>
    <p className={styles.periodNumbers}>
      <span className={styles.periodCount}>{summary.count}&nbsp;{orderWord(summary.count)}</span>
      <span className={styles.periodSum}>{formatRub(summary.sum)}</span>
    </p>
    <p className={styles.periodPromo}>
      {summary.promocodes.length > 0
        ? `Промокоды: ${summary.promocodes.map((promo) => `${promo.name} × ${promo.count}`).join(", ")}`
        : "Промокоды не использовали"}
    </p>
  </div>
);

/** Сводка по заявкам на главной админки: сегодня и текущий месяц по Москве, без тестовых. */
const AdminOrdersSummary: React.FC = () => {
  // Вкладку с админкой держат открытой весь день: сводка сама обновляется раз в минуту.
  const { data, isLoading, error, refetch } = useGetOrdersSummaryQuery(undefined, { pollingInterval: 60_000 });

  return (
    <AdminSection
      title="Заявки"
      note="Сумма&nbsp;&mdash; по&nbsp;расчёту сайта, со&nbsp;скидкой. Тестовые заявки не&nbsp;учитываются."
    >
      {isLoading ? (
        <AdminLoading label="Загружаем сводку" rows={2} />
      ) : error || !data ? (
        <AdminError error={error} fallback="Сводка не загрузилась" onRetry={refetch} />
      ) : (
        <div className={styles.summary}>
          <Period title="Сегодня" summary={data.today} />
          <Period title="Этот месяц" summary={data.month} />
        </div>
      )}
      <div>
        <AdminButton variant="secondary" href="/profile/orders">
          Все заявки
        </AdminButton>
      </div>
    </AdminSection>
  );
};

export default AdminOrdersSummary;
