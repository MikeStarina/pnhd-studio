"use client";
import React, { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useCreateBlogMutation,
  useDeleteBlogMutation,
  useUpdateBlogMutation,
  useUploadBlogCoverMutation,
} from "@/api/api";
import { IBlogPost, TBlogPostInput } from "@/app/utils/types";
import { resolveMediaUrl } from "@/app/utils/product-photos";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import { revalidateBlogData } from "@/app/utils/server-actions";
import {
  AdminPreview,
  AdminButton,
  AdminForm,
  AdminFormActions,
  AdminGrid,
  AdminHead,
  AdminNotice,
  AdminSection,
} from "@/components/shared-components/admin-ui/admin-ui";
import {
  CheckField,
  FileField,
  TextField,
} from "@/components/shared-components/admin-ui/fields";
import AdminBlogEditor from "./admin-blog-editor";

type FormState = {
  title: string;
  subtitle: string;
  slug: string;
  cover: string;
  hashtags: string;
  author: string;
  html: string;
  isActive: boolean;
};

const emptyForm = (): FormState => ({
  title: "",
  subtitle: "",
  slug: "",
  cover: "",
  hashtags: "",
  author: "",
  html: "<p></p>",
  isActive: true,
});

const postToForm = (post: IBlogPost): FormState => ({
  title: post.title ?? "",
  subtitle: post.subtitle ?? "",
  slug: post.slug ?? "",
  cover: post.cover ?? "",
  hashtags: (post.hashtags ?? []).join(", "),
  author: post.author ?? "",
  html: post.blog?.__html ?? "<p></p>",
  isActive: post.isActive !== false,
});

const formToPayload = (form: FormState): TBlogPostInput => ({
  title: form.title.trim(),
  subtitle: form.subtitle.trim(),
  slug: form.slug.trim(),
  cover: form.cover.trim(),
  hashtags: form.hashtags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean),
  author: form.author.trim(),
  blog: { __html: form.html },
  isActive: form.isActive,
});

type AdminBlogFormProps = {
  mode: "create" | "edit";
  post?: IBlogPost;
};

const AdminBlogForm: React.FC<AdminBlogFormProps> = ({ mode, post }) => {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(
    post ? postToForm(post) : emptyForm()
  );
  const [successMessage, setSuccessMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);

  const [createBlog, { isLoading: isCreating, error: createError }] =
    useCreateBlogMutation();
  const [updateBlog, { isLoading: isUpdating, error: updateError }] =
    useUpdateBlogMutation();
  const [deleteBlog, { isLoading: isDeleting, error: deleteError }] =
    useDeleteBlogMutation();
  const [uploadBlogCover, { isLoading: isUploading, error: uploadError }] =
    useUploadBlogCoverMutation();

  useEffect(() => {
    if (post) setForm(postToForm(post));
  }, [post]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccessMessage("");
  };

  const onFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    setFormError("");
    const data = new FormData();
    data.append("files", file);
    try {
      const res = await uploadBlogCover(data).unwrap();
      const url = res.data?.url;
      if (url) setField("cover", url);
      else setFormError("Сервер не\u00A0вернул адрес обложки");
    } catch {
      /* error from mutation */
    }
  };

  const save = async (publish: boolean) => {
    setSuccessMessage("");
    setFormError("");

    if (!form.title.trim()) {
      setFormError("Укажи название");
      return;
    }
    if (!form.slug.trim()) {
      setFormError("Укажи адрес статьи");
      return;
    }
    // Черновик можно сохранить без обложки, на сайт без неё статья не выходит
    if ((publish || form.isActive) && !form.cover.trim()) {
      setFormError("Загрузи обложку");
      return;
    }
    const plain = form.html.replace(/<[^>]*>/g, "").trim();
    if (!plain) {
      setFormError("Добавь текст поста");
      return;
    }

    const body = formToPayload(publish ? { ...form, isActive: true } : form);
    setIsPublishing(publish);
    try {
      if (mode === "create") {
        const res = await createBlog(body).unwrap();
        await revalidateBlogData(body.slug);
        router.push(`/profile/blog/${res.data._id}`);
        return;
      }
      if (!post?._id) return;
      await updateBlog({ id: post._id, body }).unwrap();
      await revalidateBlogData(body.slug, post.slug);
      setSuccessMessage(publish ? "Опубликовано." : "Сохранено.");
    } catch {
      /* error from mutation */
    }
  };

  const submitHandler = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return save(false);
  };

  const deleteHandler = async () => {
    if (!post?._id) return;
    if (!window.confirm(`Удалить пост «${post.title}»? Это нельзя отменить.`)) return;
    try {
      await deleteBlog(post._id).unwrap();
    } catch {
      return; /* error from mutation state */
    }
    router.push("/profile/blog");
    // The post is gone either way: a failed cache refresh must not keep the admin on its page.
    await revalidateBlogData(post.slug).catch(() => undefined);
  };

  const mutationError = createError || updateError || uploadError || deleteError;
  const isSaving = isCreating || isUpdating;
  const isBusy = isSaving || isUploading;
  const canPublish = mode === "edit" && post?.isActive === false;

  return (
    <>
      <AdminHead
        back={{ href: "/profile/blog", label: "Блог" }}
        title={mode === "create" ? "Новый пост" : post?.title || "Пост"}
      />

      <AdminForm onSubmit={submitHandler} busy={isSaving}>
        <AdminSection title="Обложка">
          <FileField
            title={isUploading ? "Загружаем…" : "Выбрать обложку"}
            hint="JPG, PNG или&nbsp;WebP"
            accept="image/jpeg,image/png,image/webp"
            disabled={isBusy}
            onFiles={onFiles}
          />
          <AdminPreview
            src={form.cover ? resolveMediaUrl(form.cover) : undefined}
            alt="Обложка"
            empty="Обложка ещё не&nbsp;загружена"
          />
        </AdminSection>

        <AdminSection title="О статье">
          <AdminGrid>
            <TextField
              label="Название"
              required
              value={form.title}
              onChange={(value) => setField("title", value)}
            />
            <TextField
              label="Адрес статьи"
              required
              value={form.slug}
              hint="Ссылка: /blog/адрес"
              onChange={(value) => setField("slug", value)}
            />
          </AdminGrid>
          <TextField
            label="Подзаголовок"
            value={form.subtitle}
            onChange={(value) => setField("subtitle", value)}
          />
          <AdminGrid>
            <TextField
              label="Автор"
              value={form.author}
              onChange={(value) => setField("author", value)}
            />
            <TextField
              label="Хэштеги"
              value={form.hashtags}
              hint="Через запятую"
              onChange={(value) => setField("hashtags", value)}
            />
          </AdminGrid>
        </AdminSection>

        <AdminSection title="Текст">
          <AdminBlogEditor
            value={form.html}
            onChange={(html) => setField("html", html)}
            disabled={isSaving}
          />
          <CheckField
            label="Включён"
            hint="Выключенный пост читателям не&nbsp;виден"
            checked={form.isActive}
            onChange={(checked) => setField("isActive", checked)}
          />
        </AdminSection>

        {formError && <AdminNotice tone="error">{formError}</AdminNotice>}
        {mutationError && <AdminNotice tone="error">{getErrorMessage(mutationError)}</AdminNotice>}
        {successMessage && <AdminNotice tone="success">{successMessage}</AdminNotice>}

        <AdminFormActions
          onDelete={mode === "edit" ? deleteHandler : undefined}
          deleting={isDeleting}
          disabled={isBusy || isDeleting}
        >
          {canPublish && (
            <AdminButton disabled={isBusy || isDeleting} onClick={() => save(true)}>
              {isSaving && isPublishing ? "Публикуем…" : "Опубликовать"}
            </AdminButton>
          )}
          <AdminButton
            type="submit"
            variant={canPublish ? "secondary" : "primary"}
            disabled={isBusy || isDeleting}
          >
            {isSaving && !isPublishing ? "Сохраняем…" : mode === "create" ? "Создать" : "Сохранить"}
          </AdminButton>
          {mode === "edit" && post?._id && (
            <AdminButton variant="secondary" href={`/profile/blog/${post._id}/preview`}>
              Предпросмотр
            </AdminButton>
          )}
        </AdminFormActions>
      </AdminForm>
    </>
  );
};

export default AdminBlogForm;
