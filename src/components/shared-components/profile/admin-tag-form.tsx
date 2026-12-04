"use client";
import React, { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useCreateTagMutation,
  useDeleteTagMutation,
  useUpdateTagMutation,
} from "@/api/api";
import { ITag, TTagInput } from "@/app/utils/types";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import {
  AdminButton,
  AdminForm,
  AdminFormActions,
  AdminGrid,
  AdminHead,
  AdminNotice,
  AdminSection,
} from "@/components/shared-components/admin-ui/admin-ui";
import { TextField } from "@/components/shared-components/admin-ui/fields";

const slugify = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-+|-+$)/g, "");

type FormState = {
  label: string;
  slug: string;
  order: string;
};

type FieldErrors = Partial<Record<"label" | "slug", string>>;

const emptyForm = (): FormState => ({ label: "", slug: "", order: "0" });

const tagToForm = (tag: ITag): FormState => ({
  label: tag.label ?? "",
  slug: tag.slug ?? "",
  order: String(tag.order ?? 0),
});

const formToPayload = (form: FormState): TTagInput => ({
  label: form.label.trim(),
  slug: slugify(form.slug || form.label),
  order: Number(form.order) || 0,
});

type AdminTagFormProps = {
  mode: "create" | "edit";
  tag?: ITag;
};

const AdminTagForm: React.FC<AdminTagFormProps> = ({ mode, tag }) => {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(
    tag ? tagToForm(tag) : emptyForm()
  );
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [createTag, { isLoading: isCreating, error: createError }] =
    useCreateTagMutation();
  const [updateTag, { isLoading: isUpdating, error: updateError }] =
    useUpdateTagMutation();
  const [deleteTag, { isLoading: isDeleting, error: deleteError }] =
    useDeleteTagMutation();

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccessMessage("");
  };

  const labelHandler = (value: string) => {
    setForm((prev) => ({
      ...prev,
      label: value,
      slug: slugTouched ? prev.slug : slugify(value),
    }));
    setSuccessMessage("");
  };

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSuccessMessage("");

    const errors: FieldErrors = {};
    if (!form.label.trim()) errors.label = "Название обязательно";
    else if (!slugify(form.slug || form.label)) errors.slug = "Slug обязателен";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const body = formToPayload(form);
    try {
      if (mode === "create") {
        const res = await createTag(body).unwrap();
        router.push(`/profile/tags/${res.data._id}`);
        return;
      }
      if (!tag?._id) return;
      await updateTag({ id: tag._id, body }).unwrap();
      setSuccessMessage("Сохранено.");
    } catch {
      /* error from mutation */
    }
  };

  const deleteHandler = async () => {
    if (!tag?._id) return;
    if (!window.confirm(`Удалить тег «${tag.label}»? Он будет убран из\u00A0всех товаров.`)) return;
    try {
      await deleteTag(tag._id).unwrap();
      router.push("/profile/tags");
    } catch {
      /* error from mutation state */
    }
  };

  const mutationError = createError || updateError || deleteError;
  const isSaving = isCreating || isUpdating;

  return (
    <>
      <AdminHead
        back={{ href: "/profile/tags", label: "Теги" }}
        title={mode === "create" ? "Новый тег" : tag?.label ?? "Тег"}
      />

      <AdminForm onSubmit={submitHandler} busy={isSaving}>
        <AdminSection title="Основное">
          <AdminGrid columns={3}>
            <TextField
              label="Название"
              required
              value={form.label}
              error={fieldErrors.label}
              onChange={labelHandler}
            />
            <TextField
              label="Slug"
              required
              spellCheck={false}
              value={form.slug}
              error={fieldErrors.slug}
              hint="Для&nbsp;URL и&nbsp;фильтров, латиницей"
              onChange={(value) => {
                setSlugTouched(true);
                setField("slug", value);
              }}
            />
            <TextField
              label="Порядок"
              type="number"
              inputMode="numeric"
              value={form.order}
              hint="Меньше&nbsp;— раньше в&nbsp;списке"
              onChange={(value) => setField("order", value)}
            />
          </AdminGrid>
        </AdminSection>

        {mutationError && <AdminNotice tone="error">{getErrorMessage(mutationError)}</AdminNotice>}
        {successMessage && <AdminNotice tone="success">{successMessage}</AdminNotice>}

        <AdminFormActions
          onDelete={mode === "edit" ? deleteHandler : undefined}
          deleting={isDeleting}
          disabled={isSaving || isDeleting}
        >
          <AdminButton type="submit" disabled={isSaving || isDeleting}>
            {isSaving ? "Сохраняем…" : mode === "create" ? "Создать" : "Сохранить"}
          </AdminButton>
        </AdminFormActions>
      </AdminForm>
    </>
  );
};

export default AdminTagForm;
