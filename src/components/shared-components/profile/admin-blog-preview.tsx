"use client";
import React, { useEffect, useState } from "react";
import { IBlogPost } from "@/app/utils/types";
import { preparePostHtml } from "@/app/utils/post-html";
import { typograph } from "@/components/site/typograph";
import PostArticle from "@/components/pages-components/blog/post-article/post-article";
import {
  AdminNotice,
  AdminTextButton,
} from "@/components/shared-components/admin-ui/admin-ui";
import styles from "./admin-blog-preview.module.css";

/** Статья в том же виде, что на сайте: текст проходит ту же очистку и типографику. */
const AdminBlogPreview: React.FC<{ post: IBlogPost }> = ({ post }) => {
  const [html, setHtml] = useState<string | null>(null);
  const source = post.blog?.__html ?? "";

  useEffect(() => {
    let current = true;
    preparePostHtml(source).then((value) => {
      if (current) setHtml(value);
    });
    return () => {
      current = false;
    };
  }, [source]);

  return (
    <div className={styles.preview}>
      <div className={styles.bar}>
        <AdminNotice tone="info">
          {post.isActive === false
            ? "Предпросмотр, на сайте статья не видна."
            : "Предпросмотр, статья уже на сайте."}
        </AdminNotice>
        <AdminTextButton href={`/profile/blog/${post._id}`}>Вернуться к&nbsp;редактированию</AdminTextButton>
      </div>
      <div className={styles.page} data-inner-page>
        <PostArticle
          title={typograph(post.title ?? "")}
          subtitle={post.subtitle ? typograph(post.subtitle) : undefined}
          cover={post.cover}
          createdAt={post.createdAt}
          author={post.author}
          hashtags={post.hashtags}
          html={{ __html: html ?? "" }}
        />
      </div>
    </div>
  );
};

export default AdminBlogPreview;
