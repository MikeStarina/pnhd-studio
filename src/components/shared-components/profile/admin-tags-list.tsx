"use client";
import React from "react";
import Link from "next/link";
import {
  useDeleteTagMutation,
  useGetTagsQuery,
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
import { ITag } from "@/app/utils/types";

const AdminTagsList: React.FC = () => {
  const { data, isLoading, error, refetch } = useGetTagsQuery();
  const [deleteTag, { isLoading: isDeleting, error: deleteError }] =
    useDeleteTagMutation();

  const items = data?.data ?? [];

  const deleteHandler = async (item: ITag) => {
    if (!window.confirm(`Удалить тег «${item.label}»? Он будет убран из\u00A0всех товаров.`)) return;
    try {
      await deleteTag(item._id).unwrap();
    } catch {
      /* error from mutation state */
    }
  };

  const create = <AdminButton href="/profile/tags/new">Создать тег</AdminButton>;

  return (
    <>
      <AdminHead
        title="Теги"
        count={isLoading || error ? undefined : items.length}
        lead="Метки товаров для фильтров и подборок. Порядок задаёт, какой тег идёт раньше."
        actions={items.length > 0 ? create : undefined}
      />

      {deleteError && <AdminNotice tone="error">{getErrorMessage(deleteError)}</AdminNotice>}

      {isLoading ? (
        <AdminLoading label="Загружаем теги" />
      ) : error ? (
        <AdminError error={error} onRetry={refetch} />
      ) : items.length === 0 ? (
        <AdminEmpty
          title="Тегов пока нет"
          text="Создай первый: название, slug и порядок в&nbsp;списке."
          action={create}
        />
      ) : (
        <AdminTable columns={["Название", "Slug", "Порядок", ""]}>
          {items.map((item) => (
            <tr key={item._id}>
              <AdminCell kind="main">
                <Link href={`/profile/tags/${item._id}`}>{item.label}</Link>
              </AdminCell>
              <AdminCell label="Slug" kind="muted">
                {item.slug}
              </AdminCell>
              <AdminCell label="Порядок">{item.order}</AdminCell>
              <AdminCell kind="actions">
                <AdminButton variant="secondary" href={`/profile/tags/${item._id}`}>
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

export default AdminTagsList;
