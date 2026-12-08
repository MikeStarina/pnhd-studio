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
  type AdminSortDir,
} from "@/components/shared-components/admin-ui/admin-ui";
import { CheckField, SelectField, TextField } from "@/components/shared-components/admin-ui/fields";
import { formatDateShort, formatPhone, formatRub, orderSum, SOURCE_LABEL, splitOwnerName } from "@/app/utils/admin-orders";
import type { TAdminOrdersQuery, TAdminOrdersSort } from "@/app/utils/types";
import styles from "./admin-orders.module.css";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

type TSort = { key: TAdminOrdersSort; dir: AdminSortDir };

const DEFAULT_SORT: TSort = { key: "date", dir: "desc" };

const COLUMNS = [
  { label: "Заявка", sortKey: "number" },
  { label: "Дата", sortKey: "date" },
  { label: "Клиент", sortKey: "client" },
  { label: "Сумма", sortKey: "total" },
  { label: "Промокод", sortKey: "promo" },
  { label: "Получение", sortKey: "delivery" },
  { label: "Позиции", sortKey: "items" },
];

// Дата и сумма сначала показывают большее, остальные столбцы — по алфавиту и по возрастанию.
const FIRST_DIR_DESC: TAdminOrdersSort[] = ["date", "total"];

const SORT_OPTIONS = [
  { value: "date:desc", label: "Сначала новые" },
  { value: "date:asc", label: "Сначала старые" },
  { value: "number:asc", label: "Номер: по возрастанию" },
  { value: "number:desc", label: "Номер: по убыванию" },
  { value: "client:asc", label: "Клиент: А–Я" },
  { value: "client:desc", label: "Клиент: Я–А" },
  { value: "total:desc", label: "Сумма: по убыванию" },
  { value: "total:asc", label: "Сумма: по возрастанию" },
  { value: "promo:asc", label: "Промокод: А–Я" },
  { value: "promo:desc", label: "Промокод: Я–А" },
  { value: "delivery:asc", label: "Получение: сначала самовывоз" },
  { value: "delivery:desc", label: "Получение: сначала доставка" },
  { value: "items:desc", label: "Позиции: больше" },
  { value: "items:asc", label: "Позиции: меньше" },
];

const SOURCE_OPTIONS = [
  { value: "constructor", label: "Конструктор" },
  { value: "cart", label: "Корзина" },
];
const DELIVERY_OPTIONS = [
  { value: "pickup", label: "Самовывоз" },
  { value: "delivery", label: "Доставка" },
];
const PROMO_OPTIONS = [
  { value: "yes", label: "С\u00a0промокодом" },
  { value: "no", label: "Без промокода" },
];
const PRINT_OPTIONS = [
  { value: "yes", label: "С\u00a0принтом" },
  { value: "no", label: "Без принта" },
];
const QUALITY_OPTIONS = [
  { value: "low", label: "Низкое" },
  { value: "medium", label: "Среднее" },
  { value: "ok", label: "Хорошее" },
];

const AdminOrdersList: React.FC = () => {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [hideTest, setHideTest] = useState(false);
  const [source, setSource] = useState("");
  const [delivery, setDelivery] = useState("");
  const [promo, setPromo] = useState("");
  const [print, setPrint] = useState("");
  const [quality, setQuality] = useState("");
  const [sort, setSort] = useState(DEFAULT_SORT);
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
    source: source as TAdminOrdersQuery["source"],
    delivery: delivery as TAdminOrdersQuery["delivery"],
    promo: promo as TAdminOrdersQuery["promo"],
    print: print as TAdminOrdersQuery["print"],
    quality: quality as TAdminOrdersQuery["quality"],
    sort: sort.key,
    dir: sort.dir,
    page,
    limit: PAGE_SIZE,
  });

  const items = data?.data ?? [];
  const selects = [source, delivery, promo, print, quality];
  const hasFilters = Boolean(search || from || to || hideTest || selects.some(Boolean));
  const foldedCount = [from, to, hideTest, ...selects].filter(Boolean).length;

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
    setSource("");
    setDelivery("");
    setPromo("");
    setPrint("");
    setQuality("");
    setPage(1);
  };

  const changeSort = (key: string) => {
    const column = key as TAdminOrdersSort;
    setSort((current) =>
      current.key === column
        ? { key: column, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key: column, dir: FIRST_DIR_DESC.includes(column) ? "desc" : "asc" },
    );
    setPage(1);
  };

  const changeSortOption = (value: string) => {
    const [key, dir] = value.split(":") as [TAdminOrdersSort, AdminSortDir];
    setSort({ key, dir });
    setPage(1);
  };

  return (
    <>
      <AdminHead
        title="Заявки"
        count={data ? data.total : undefined}
        lead="Заявки с&nbsp;сайта. Сумма&nbsp;&mdash; по&nbsp;расчёту сайта, со&nbsp;скидкой. Качество файла известно только у&nbsp;заявок из&nbsp;конструктора."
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
          <div className={styles.filtersSort}>
            <SelectField
              label="Сортировка"
              value={`${sort.key}:${sort.dir}`}
              onChange={changeSortOption}
              options={SORT_OPTIONS}
            />
          </div>
          <TextField label="С даты" type="date" value={from} onChange={changeFilter(setFrom)} />
          <TextField label="По дату" type="date" value={to} onChange={changeFilter(setTo)} />
          <div className={styles.filtersCheck}>
            <CheckField label="Скрыть тестовые" checked={hideTest} onChange={changeFilter(setHideTest)} />
          </div>
          <SelectField
            label="Источник"
            value={source}
            onChange={changeFilter(setSource)}
            options={SOURCE_OPTIONS}
            placeholder="Все"
          />
          <SelectField
            label="Получение"
            value={delivery}
            onChange={changeFilter(setDelivery)}
            options={DELIVERY_OPTIONS}
            placeholder="Все"
          />
          <SelectField
            label="Промокод"
            value={promo}
            onChange={changeFilter(setPromo)}
            options={PROMO_OPTIONS}
            placeholder="Все"
          />
          <SelectField
            label="Принт"
            value={print}
            onChange={changeFilter(setPrint)}
            options={PRINT_OPTIONS}
            placeholder="Все"
          />
          <SelectField
            label="Качество файла"
            value={quality}
            onChange={changeFilter(setQuality)}
            options={QUALITY_OPTIONS}
            placeholder="Любое"
          />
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
              ? "Проверь номер, телефон, даты и\u00a0фильтры или сбрось их."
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
            <AdminTable columns={COLUMNS} sort={sort} onSort={changeSort}>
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
                    ) : item.imported ? (
                      <span className={styles.sub}>Контакты не&nbsp;сохранились</span>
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
                    {item.imported ? "—" : item.isShipping ? "Доставка" : "Самовывоз"}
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
