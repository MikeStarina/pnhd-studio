"use client";
import React, { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useCreateBannerMutation,
  useDeleteBannerMutation,
  useUpdateBannerMutation,
  useUploadBannerImageMutation,
} from "@/api/api";
import { IBanner, TBannerInput } from "@/app/utils/types";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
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

type FormState = {
  imageUrl: string;
  mobileImageUrl: string;
  link: string;
  order: string;
  isActive: boolean;
};

type ImageField = "imageUrl" | "mobileImageUrl";

const emptyForm = (): FormState => ({
  imageUrl: "",
  mobileImageUrl: "",
  link: "",
  order: "0",
  isActive: true,
});

const bannerToForm = (banner: IBanner): FormState => ({
  imageUrl: banner.imageUrl ?? "",
  mobileImageUrl: banner.mobileImageUrl ?? "",
  link: banner.link ?? "",
  order: String(banner.order ?? 0),
  isActive: banner.isActive !== false,
});

const formToPayload = (form: FormState): TBannerInput => ({
  imageUrl: form.imageUrl.trim(),
  mobileImageUrl: form.mobileImageUrl.trim(),
  link: form.link.trim(),
  order: Number(form.order) || 0,
  isActive: form.isActive,
});

type AdminBannerFormProps = {
  mode: "create" | "edit";
  banner?: IBanner;
};

const AdminBannerForm: React.FC<AdminBannerFormProps> = ({ mode, banner }) => {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(
    banner ? bannerToForm(banner) : emptyForm()
  );
  const [successMessage, setSuccessMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [uploadingField, setUploadingField] = useState<ImageField | null>(null);

  const [createBanner, { isLoading: isCreating, error: createError }] =
    useCreateBannerMutation();
  const [updateBanner, { isLoading: isUpdating, error: updateError }] =
    useUpdateBannerMutation();
  const [deleteBanner, { isLoading: isDeleting, error: deleteError }] =
    useDeleteBannerMutation();
  const [uploadBannerImage, { isLoading: isUploading, error: uploadError }] =
    useUploadBannerImageMutation();

  useEffect(() => {
    if (banner) setForm(bannerToForm(banner));
  }, [banner]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccessMessage("");
  };

  const onFiles = async (files: File[], field: ImageField) => {
    const file = files[0];
    if (!file) return;

    setFormError("");
    setUploadingField(field);
    const data = new FormData();
    data.append("files", file);
    try {
      const res = await uploadBannerImage(data).unwrap();
      const url = res.data?.url;
      if (url) setField(field, url);
      else setFormError("Сервер не\u00A0вернул адрес изображения");
    } catch {
      /* error from mutation */
    } finally {
      setUploadingField(null);
    }
  };

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSuccessMessage("");
    setFormError("");

    if (!form.imageUrl.trim()) {
      setFormError("Загрузи изображение для\u00A0компьютера");
      return;
    }
    if (!form.mobileImageUrl.trim()) {
      setFormError("Загрузи изображение для\u00A0телефона");
      return;
    }
    if (!form.link.trim()) {
      setFormError("Укажи ссылку");
      return;
    }
    if (!Number.isFinite(Number(form.order))) {
      setFormError("Порядок должен быть числом");
      return;
    }

    const body = formToPayload(form);
    try {
      if (mode === "create") {
        const res = await createBanner(body).unwrap();
        router.push(`/profile/banners/${res.data._id}`);
        return;
      }
      if (!banner?._id) return;
      await updateBanner({ id: banner._id, body }).unwrap();
      setSuccessMessage("Сохранено.");
    } catch {
      /* error from mutation */
    }
  };

  const deleteHandler = async () => {
    if (!banner?._id) return;
    if (!window.confirm("Удалить этот баннер? Это нельзя отменить.")) return;
    try {
      await deleteBanner(banner._id).unwrap();
      router.push("/profile/banners");
    } catch {
      /* error from mutation state */
    }
  };

  const mutationError = createError || updateError || uploadError || deleteError;
  const isSaving = isCreating || isUpdating;
  const isBusy = isSaving || isUploading;

  const renderImage = (
    title: string,
    field: ImageField,
    emptyLabel: string,
    mobile: boolean
  ) => (
    <AdminSection title={title}>
      <FileField
        title={uploadingField === field ? "Загружаем…" : "Выбрать изображение"}
        hint="JPG, PNG или&nbsp;WebP"
        accept="image/jpeg,image/png,image/webp"
        disabled={isBusy}
        onFiles={(files) => onFiles(files, field)}
      />
      <AdminPreview src={form[field]} alt={`Превью: ${title}`} empty={emptyLabel} narrow={mobile} />
    </AdminSection>
  );

  return (
    <>
      <AdminHead
        back={{ href: "/profile/banners", label: "Баннеры" }}
        title={mode === "create" ? "Новый баннер" : "Баннер"}
      />

      <AdminForm onSubmit={submitHandler} busy={isSaving}>
        {renderImage("Для компьютера", "imageUrl", "Изображение ещё не\u00A0загружено", false)}
        {renderImage("Для телефона", "mobileImageUrl", "Изображение ещё не\u00A0загружено", true)}

        <AdminSection title="Ссылка и порядок">
          <AdminGrid>
            <TextField
              label="Ссылка"
              required
              placeholder="/shop или https://…"
              value={form.link}
              onChange={(value) => setField("link", value)}
            />
            <TextField
              label="Порядок"
              type="number"
              required
              value={form.order}
              hint="Чем меньше, тем раньше в&nbsp;карусели"
              onChange={(value) => setField("order", value)}
            />
          </AdminGrid>
          <CheckField
            label="Включён"
            hint="Выключенный баннер на&nbsp;сайте не&nbsp;показывается"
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
          <AdminButton type="submit" disabled={isBusy || isDeleting}>
            {isSaving ? "Сохраняем…" : mode === "create" ? "Создать" : "Сохранить"}
          </AdminButton>
        </AdminFormActions>
      </AdminForm>
    </>
  );
};

export default AdminBannerForm;
