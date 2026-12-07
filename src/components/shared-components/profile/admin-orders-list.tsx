"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useGetAdminOrdersQuery } from "@/api/api";
import {
  AdminBadge,
  AdminButton,
  AdminCell,
  AdminEmpty,
  AdminError,
  AdminHead,
  AdminLoading,
  AdminTable,
} from "@/components/shared-components/admin-ui/admin-ui";
import { CheckField, TextField } from "@/components/shared-components/admin-ui/fields";
import { formatDateShort, formatPhone, formatRub, orderSum, SOURCE_LABEL, splitOwnerName } from "@/app/utils/admin-orders";
import styles from "./admin-orders.module.css";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

const AdminOrdersList: React.FC = () => {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [hideTest, setHideTest] = useState(false);
  const [page, setPage] = useState(1);
  // On a phone the dates and the test switch are folded under «Фильтры»: the list stays on the first screen.
  const [filtersOpen, setFiltersOpen] = useState(false);

  // The search goes to the server once typing pauses; a changed filter starts again from page 1.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, isFetching, error, refetch } = useGetAdminOrdersQuery({
    search,
    from,
    to,
    hideTest,
    page,
    limit: PAGE_SIZE,
  });

  const items = data?.data ?? [];
  const hasFilters = Boolean(search || from || to || hideTest);
  const foldedCount = [from, to, hideTest].filter(Boolean).length;

  const changeFilter = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setFrom("");
    setTo("");
    setHideTest(false);
    setPage(1);
  };

  return (
    <>
      <AdminHead
        title="Заявки"
        count={data ? data.total : undefined}
        lead="Заявки с&nbsp;сайта, новые сверху. Сумма&nbsp;&mdash; по&nbsp;расчёту сайта, со&nbsp;скидкой."
      />

      <div className={styles.filters}>
        <TextField
          label="Поиск"
          type="search"
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Номер, ST-номер, телефон или имя"
          autoComplete="off"
        />
        <div className={styles.filtersToggle}>
          <AdminButton
            variant="secondary"
            aria-expanded={filtersOpen}
            aria-controls="orders-filters-more"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            {foldedCount ? `Фильтры: ${foldedCount}` : "Фильтры"}
          </AdminButton>
        </div>
        <div id="orders-filters-more" className={styles.filtersMore} data-open={filtersOpen || undefined}>
          <TextField label="С даты" type="date" value={from} onChange={changeFilter(setFrom)} />
          <TextField label="По дату" type="date" value={to} onChange={changeFilter(setTo)} />
          <div className={styles.filtersCheck}>
            <CheckField label="Скрыть тестовые" checked={hideTest} onChange={changeFilter(setHideTest)} />
          </div>
        </div>
      </div>

      {isLoading ? (
        <AdminLoading label="Загружаем заявки" />
      ) : error && !data ? (
        <AdminError error={error} onRetry={refetch} />
      ) : items.length === 0 ? (
        <AdminEmpty
          title={hasFilters ? "Ничего не найдено" : "Заявок пока нет"}
          text={
            hasFilters
              ? "Проверь номер, телефон и\u00a0даты или сбрось фильтры."
              : "Когда покупатель оформит заказ, он появится здесь."
          }
          action={
            hasFilters ? (
              <AdminButton variant="secondary" onClick={resetFilters}>
                Сбросить фильтры
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className={`${styles.list} ${isFetching ? styles.listBusy : ""}`} aria-busy={isFetching}>
            <AdminTable
              columns={["Заявка", "Дата", "Клиент", "Сумма", "Промокод", "Получение", "Позиции"]}
            >
              {items.map((item) => (
                <tr key={item._id}>
                  <AdminCell kind="main">
                    <span className={styles.numberCell}>
                      <Link href={`/profile/orders/${item._id}`}>
                        {item.shortId.startsWith("ST-") ? item.shortId : <>№&nbsp;{item.shortId}</>}
                      </Link>
                      <AdminBadge tone="off">{SOURCE_LABEL[item.source]}</AdminBadge>
                      {item.isTest && <AdminBadge tone="off">Тестовая</AdminBadge>}
                    </span>
                  </AdminCell>
                  <AdminCell label="Дата" kind="muted">
                    {formatDateShort(item.createdAt)}
                  </AdminCell>
                  <AdminCell label="Клиент">
                    {item.anonymized ? (
                      <span className={styles.sub}>Данные удалены</span>
                    ) : (
                      <span className={styles.client}>
                        {splitOwnerName(item.owner_name).name}
                        <span className={styles.sub}>
                          {[formatPhone(item.owner_phone), splitOwnerName(item.owner_name).nick]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </span>
                    )}
                  </AdminCell>
                  <AdminCell label="Сумма">
                    {formatRub(orderSum(item))}
                    {item.discounted_price != null && item.discounted_price < item.total_price && (
                      <span className={styles.struck}>{formatRub(item.total_price)}</span>
                    )}
                  </AdminCell>
                  <AdminCell label="Промокод" kind="muted">
                    {item.promocode || "—"}
                  </AdminCell>
                  <AdminCell label="Получение" kind="muted">
                    {item.isShipping ? "Доставка" : "Самовывоз"}
                  </AdminCell>
                  <AdminCell label="Позиции">
                    <span className={styles.positions}>
                      {item.itemsCount}&nbsp;шт.
                      {item.hasPrint && <AdminBadge tone="on">Принт</AdminBadge>}
                    </span>
                  </AdminCell>
                </tr>
              ))}
            </AdminTable>
          </div>

          {data && data.pages > 1 && (
            <nav className={styles.pager} aria-label="Страницы списка">
              <span className={styles.pagerStatus} aria-live="polite">
                Страница {data.page}&nbsp;из&nbsp;{data.pages}
              </span>
              <div className={styles.pagerButtons}>
                <AdminButton
                  variant="secondary"
                  disabled={data.page <= 1 || isFetching}
                  onClick={() => setPage(data.page - 1)}
                >
                  Назад
                </AdminButton>
                <AdminButton
                  variant="secondary"
                  disabled={data.page >= data.pages || isFetching}
                  onClick={() => setPage(data.page + 1)}
                >
                  Вперёд
                </AdminButton>
              </div>
            </nav>
          )}
        </>
      )}
    </>
  );
};

export default AdminOrdersList;
