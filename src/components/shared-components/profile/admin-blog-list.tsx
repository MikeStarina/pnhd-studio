"use client";
import React from "react";
import Link from "next/link";
import {
  useDeleteBlogMutation,
  useGetAdminBlogsQuery,
} from "@/api/api";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import {
  AdminBadge,
  AdminBadges,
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
import { IBlogPost } from "@/app/utils/types";
import { resolveMediaUrl } from "@/app/utils/product-photos";
import { revalidateBlogData } from "@/app/utils/server-actions";

const AdminBlogList: React.FC = () => {
  const { data, isLoading, error, refetch } = useGetAdminBlogsQuery();
  const [deleteBlog, { isLoading: isDeleting, error: deleteError }] =
    useDeleteBlogMutation();

  // Черновики сверху; внутри групп порядок остаётся таким, как отдал сервер
  const posts = [...(data?.data ?? [])].sort(
    (a, b) => Number(a.isActive !== false) - Number(b.isActive !== false)
  );

  const deleteHandler = async (post: IBlogPost) => {
    if (!window.confirm(`Удалить пост «${post.title}»? Это нельзя отменить.`)) return;
    try {
      await deleteBlog(post._id).unwrap();
      await revalidateBlogData(post.slug);
    } catch {
      /* error from mutation state */
    }
  };

  const create = <AdminButton href="/profile/blog/new">Создать пост</AdminButton>;

  return (
    <>
      <AdminHead
        title="Блог"
        count={isLoading || error ? undefined : posts.length}
        lead="Статьи на&nbsp;сайте. Выключенный пост читателям не&nbsp;виден."
        actions={posts.length > 0 ? create : undefined}
      />

      {deleteError && <AdminNotice tone="error">{getErrorMessage(deleteError)}</AdminNotice>}

      {isLoading ? (
        <AdminLoading label="Загружаем посты" />
      ) : error ? (
        <AdminError error={error} onRetry={refetch} />
      ) : posts.length === 0 ? (
        <AdminEmpty
          title="Постов пока нет"
          text="Создай первый: обложка, название и&nbsp;текст."
          action={create}
        />
      ) : (
        <AdminTable columns={["Обложка", "Название", "Адрес", "Дата", "Статус", ""]}>
          {posts.map((post) => (
            <tr key={post._id}>
              <AdminCell kind="thumb">
                <AdminThumb src={resolveMediaUrl(post.cover)} />
              </AdminCell>
              <AdminCell kind="main">
                <Link href={`/profile/blog/${post._id}`}>{post.title}</Link>
              </AdminCell>
              <AdminCell label="Адрес" kind="muted">
                {post.slug}
              </AdminCell>
              <AdminCell label="Дата" kind="muted">
                {post.createdAt}
              </AdminCell>
              <AdminCell label="Статус">
                <AdminBadges>
                  <AdminBadge tone={post.isActive !== false ? "on" : "off"}>
                    {post.isActive !== false ? "Включён" : "Черновик"}
                  </AdminBadge>
                  {post.source === "import" && <AdminBadge tone="off">Автостатья</AdminBadge>}
                </AdminBadges>
              </AdminCell>
              <AdminCell kind="actions">
                <AdminButton variant="secondary" href={`/profile/blog/${post._id}`}>
                  Изменить
                </AdminButton>
                <AdminButton
                  variant="danger"
                  disabled={isDeleting}
                  onClick={() => deleteHandler(post)}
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

export default AdminBlogList;
