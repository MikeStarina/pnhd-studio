"use client";
import React, { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useCreateCategoryMutation,
  useDeleteCategoryMutation,
  useUpdateCategoryMutation,
} from "@/api/api";
import { ICategory, TCategoryInput } from "@/app/utils/types";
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
import { slugify } from "@/app/utils/slug";
import { deleteCategoryQuestion } from "@/components/collab/collabs";
import { revalidateCategoryData } from "@/app/utils/server-actions";


type FormState = {
  label: string;
  slug: string;
  order: string;
};

type FieldErrors = Partial<Record<"label" | "slug", string>>;

const emptyForm = (): FormState => ({ label: "", slug: "", order: "0" });

const categoryToForm = (category: ICategory): FormState => ({
  label: category.label ?? "",
  slug: category.slug ?? "",
  order: String(category.order ?? 0),
});

const formToPayload = (form: FormState): TCategoryInput => ({
  label: form.label.trim(),
  slug: slugify(form.slug || form.label),
  order: Number(form.order) || 0,
});

type AdminCategoryFormProps = {
  mode: "create" | "edit";
  category?: ICategory;
};

const AdminCategoryForm: React.FC<AdminCategoryFormProps> = ({ mode, category }) => {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(
    category ? categoryToForm(category) : emptyForm()
  );
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [createCategory, { isLoading: isCreating, error: createError }] =
    useCreateCategoryMutation();
  const [updateCategory, { isLoading: isUpdating, error: updateError }] =
    useUpdateCategoryMutation();
  const [deleteCategory, { isLoading: isDeleting, error: deleteError }] =
    useDeleteCategoryMutation();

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
        const res = await createCategory(body).unwrap();
        // Сбой сброса кэша не отменяет сохранение: кэш категорий сам истекает за час
        await revalidateCategoryData().catch(() => undefined);
        router.push(`/profile/categories/${res.data._id}`);
        return;
      }
      if (!category?._id) return;
      await updateCategory({ id: category._id, body }).unwrap();
      // Сбой сброса кэша не отменяет сохранение: кэш категорий сам истекает за час
      await revalidateCategoryData().catch(() => undefined);
      setSuccessMessage("Сохранено.");
    } catch {
      /* error from mutation */
    }
  };

  const deleteHandler = async () => {
    if (!category?._id) return;
    if (!window.confirm(deleteCategoryQuestion(category))) return;
    try {
      await deleteCategory(category._id).unwrap();
      // Сбой сброса кэша не отменяет сохранение: кэш категорий сам истекает за час
      await revalidateCategoryData().catch(() => undefined);
      router.push("/profile/categories");
    } catch {
      /* error from mutation state */
    }
  };

  const mutationError = createError || updateError || deleteError;
  const isSaving = isCreating || isUpdating;

  return (
    <>
      <AdminHead
        back={{ href: "/profile/categories", label: "Категории" }}
        title={mode === "create" ? "Новая категория" : category?.label ?? "Категория"}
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

export default AdminCategoryForm;
