"use client";
import React from "react";
import Link from "next/link";
import {
  useDeleteCategoryMutation,
  useGetCategoriesQuery,
} from "@/api/api";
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
import { ICategory } from "@/app/utils/types";
import { revalidateCategoryData } from "@/app/utils/server-actions";
import { deleteCategoryQuestion } from "@/components/collab/collabs";

const AdminCategoriesList: React.FC = () => {
  const { data, isLoading, error, refetch } = useGetCategoriesQuery();
  const [deleteCategory, { isLoading: isDeleting, error: deleteError }] =
    useDeleteCategoryMutation();

  const items = data?.data ?? [];

  const deleteHandler = async (item: ICategory) => {
    if (!window.confirm(deleteCategoryQuestion(item))) return;
    try {
      await deleteCategory(item._id).unwrap();
      // Сбой сброса кэша не отменяет сохранение: кэш категорий сам истекает за час
      await revalidateCategoryData().catch(() => undefined);
    } catch {
      /* error from mutation state */
    }
  };

  const create = <AdminButton href="/profile/categories/new">Создать категорию</AdminButton>;

  return (
    <>
      <AdminHead
        title="Категории"
        count={isLoading || error ? undefined : items.length}
        lead="Разделы каталога. Порядок задаёт, какая категория идёт раньше."
        actions={items.length > 0 ? create : undefined}
      />

      {deleteError && <AdminNotice tone="error">{getErrorMessage(deleteError)}</AdminNotice>}

      {isLoading ? (
        <AdminLoading label="Загружаем категории" />
      ) : error ? (
        <AdminError error={error} onRetry={refetch} />
      ) : items.length === 0 ? (
        <AdminEmpty
          title="Категорий пока нет"
          text="Создай первую: название, slug и порядок в&nbsp;списке."
          action={create}
        />
      ) : (
        <AdminTable columns={["Название", "Slug", "Порядок", ""]}>
          {items.map((item) => (
            <tr key={item._id}>
              <AdminCell kind="main">
                <Link href={`/profile/categories/${item._id}`}>{item.label}</Link>
              </AdminCell>
              <AdminCell label="Slug" kind="muted">
                {item.slug}
              </AdminCell>
              <AdminCell label="Порядок">{item.order}</AdminCell>
              <AdminCell kind="actions">
                <AdminButton variant="secondary" href={`/profile/categories/${item._id}`}>
                  Изменить
                </AdminButton>
                <AdminButton
                  variant="danger"
                  disabled={isDeleting}
                  onClick={() => deleteHandler(item)}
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

export default AdminCategoriesList;
