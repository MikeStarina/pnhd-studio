"use client";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  useDeleteProductMutation,
  useGetAdminProductsQuery,
  useGetCategoriesQuery,
  useUpdateProductMutation,
} from "@/api/api";
import { stockFileName, stockWorkbook } from "@/app/utils/stock-xlsx";
import { productPhotoSources } from "@/app/utils/product-photos";
import { revalidateShopData } from "@/app/utils/server-actions";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import {
  AdminButton,
  AdminCell,
  AdminEmpty,
  AdminError,
  AdminHead,
  AdminLoading,
  AdminNotice,
  AdminTable,
} from "@/components/shared-components/admin-ui/admin-ui";
import { SwitchField } from "@/components/shared-components/admin-ui/fields";
import { IProduct } from "@/app/utils/types";
import { toCategoryArray } from "@/app/utils/product-categories";
import { ImageComponent } from "@/components/pages-components/shop-page/product-photos/imageComponent";
import styles from "./admin-product-form.module.css";

const categoryLabels = (
  category: unknown,
  categoryMap: Map<string, string>
): string =>
  toCategoryArray(category)
    .map((value) => categoryMap.get(value) ?? value)
    .join(", ");

const AdminProductsList: React.FC = () => {
  const { data, isLoading, error, refetch } = useGetAdminProductsQuery();
  const { data: categoriesData } = useGetCategoriesQuery();
  const [deleteProduct, { isLoading: isDeleting, error: deleteError }] =
    useDeleteProductMutation();
  const [updateProduct, { error: visibilityError }] = useUpdateProductMutation();
  // Переключатель встаёт в новое положение сразу, не дожидаясь, пока список перезагрузится.
  const [visibilityPending, setVisibilityPending] = useState<Record<string, boolean>>({});

  const visibilityHandler = async (product: IProduct, isVisible: boolean) => {
    setVisibilityPending((prev) => ({ ...prev, [product._id]: isVisible }));
    try {
      await updateProduct({ id: product._id, body: { isVisible } }).unwrap();
      await revalidateShopData(product.slug);
    } catch {
      /* error from mutation state */
    } finally {
      setVisibilityPending(({ [product._id]: _done, ...rest }) => rest);
    }
  };

  const products = useMemo(() => {
    const list = [...(data?.data ?? [])];
    list.sort((a, b) => {
      const orderDiff = (a.order ?? 0) - (b.order ?? 0);
      if (orderDiff !== 0) return orderDiff;
      const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
      const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
      if (aTime !== bTime) return aTime - bTime;
      return (a.name ?? "").localeCompare(b.name ?? "", "ru");
    });
    return list;
  }, [data?.data]);
  const categoryMap = new Map(
    (categoriesData?.data ?? []).map((item) => [item._id, item.label])
  );

  const deleteHandler = async (product: IProduct) => {
    if (!window.confirm(`Удалить товар «${product.name}»? Это нельзя отменить.`)) return;
    try {
      await deleteProduct(product._id).unwrap();
      await revalidateShopData(product.slug);
    } catch {
      /* error from mutation state */
    }
  };

  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const downloadStock = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportError("");
    try {
      // Свежий список, а не кэш страницы: остатки могли поменяться, пока она открыта.
      const fresh = await refetch().unwrap();
      const now = new Date();
      const blob = new Blob([await stockWorkbook(fresh.data, now)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = stockFileName(now);
      document.body.append(link);
      link.click();
      link.remove();
      // Safari начинает загрузку blob-ссылки не сразу: отзываем её с задержкой.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setExportError("Не\u00a0удалось скачать остатки. Проверь соединение и\u00a0попробуй ещё раз.");
    } finally {
      setIsExporting(false);
    }
  };

  const create = <AdminButton href="/profile/products/new">Создать товар</AdminButton>;
  const stockActions = (
    <>
      <AdminButton variant="secondary" disabled={isExporting} onClick={downloadStock}>
        {isExporting ? "Готовим файл…" : "Скачать остатки"}
      </AdminButton>
      <AdminButton variant="secondary" href="/profile/products/stock">
        Загрузить остатки
      </AdminButton>
    </>
  );

  return (
    <>
      <AdminHead
        title="Товары"
        count={isLoading || error ? undefined : products.length}
        lead="Каталог магазина. Порядок задаёт выдачу: меньше число&nbsp;— раньше на&nbsp;сайте. Выключенный товар покупатели не&nbsp;видят, в&nbsp;админке он остаётся."
        actions={
          products.length > 0 ? (
            <>
              {stockActions}
              {create}
            </>
          ) : undefined
        }
      />

      {exportError && <AdminNotice tone="error">{exportError}</AdminNotice>}
      {deleteError && <AdminNotice tone="error">{getErrorMessage(deleteError)}</AdminNotice>}
      {visibilityError && <AdminNotice tone="error">{getErrorMessage(visibilityError)}</AdminNotice>}

      {isLoading ? (
        <AdminLoading label="Загружаем товары" />
      ) : error ? (
        <AdminError error={error} onRetry={refetch} />
      ) : products.length === 0 ? (
        <AdminEmpty
          title="Товаров пока нет"
          text="Создай первый: название, цену, размеры и&nbsp;категорию."
          action={create}
        />
      ) : (
        <AdminTable
          columns={["", "Название", "На сайте", "Порядок", "Тип", "Категория", "Цвет", "Артикул", "Цена", ""]}
        >
          {products.map((product) => (
            <ListItem
              key={product._id}
              product={product}
              categoryMap={categoryMap}
              isDeleting={isDeleting}
              deleteHandler={deleteHandler}
              visible={visibilityPending[product._id] ?? product.isVisible !== false}
              visibilityBusy={product._id in visibilityPending}
              visibilityHandler={visibilityHandler}
            />
          ))}
        </AdminTable>
      )}
    </>
  );
};

interface IListItemProps {
  product: IProduct;
  categoryMap: Map<string, string>;
  isDeleting: boolean;
  deleteHandler: (product: IProduct) => void;
  visible: boolean;
  visibilityBusy: boolean;
  visibilityHandler: (product: IProduct, isVisible: boolean) => void;
}

const ListItem: React.FC<IListItemProps> = ({
  product,
  categoryMap,
  isDeleting,
  deleteHandler,
  visible,
  visibilityBusy,
  visibilityHandler,
}) => {
  const photo = useMemo(() => productPhotoSources(product, 0), [product]);
  const href = `/profile/products/${product._id}`;
  return (
    <tr>
      <AdminCell kind="thumb">
        <ImageComponent src={photo} className={styles.listThumb} width={100} height={100} />
      </AdminCell>
      <AdminCell kind="main">
        <Link href={href}>{product.name}</Link>
      </AdminCell>
      <AdminCell label="На сайте">
        <SwitchField
          label={`Показывать «${product.name}» на сайте`}
          labelHidden
          checked={visible}
          disabled={visibilityBusy}
          onChange={(checked) => visibilityHandler(product, checked)}
        />
      </AdminCell>
      <AdminCell label="Порядок" kind="muted">
        {product.order ?? 0}
      </AdminCell>
      <AdminCell label="Тип">{product.type}</AdminCell>
      <AdminCell label="Категория">{categoryLabels(product.category, categoryMap)}</AdminCell>
      <AdminCell label="Цвет">{product.color}</AdminCell>
      <AdminCell label="Артикул" kind="muted">
        {product.internal_id ?? ""}
      </AdminCell>
      <AdminCell label="Цена">{product.price}&nbsp;₽</AdminCell>
      <AdminCell kind="actionsStacked">
        <AdminButton variant="secondary" href={href}>
          Изменить
        </AdminButton>
        <AdminButton variant="danger" disabled={isDeleting} onClick={() => deleteHandler(product)}>
          Удалить
        </AdminButton>
      </AdminCell>
    </tr>
  );
};

export default AdminProductsList;
