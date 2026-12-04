"use client";
import React, { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useCreatePromocodeMutation,
  useDeletePromocodeMutation,
  useUpdatePromocodeMutation,
} from "@/api/api";
import {
  IPromocode,
  TPromocodeInput,
  TPromocodeMechanic,
} from "@/app/utils/types";
import {
  endOfMoscowDay,
  percentToRatio,
  ratioToPercent,
  toMoscowDay,
} from "@/app/utils/promocode";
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
import {
  CheckField,
  SelectField,
  TextField,
} from "@/components/shared-components/admin-ui/fields";

type FormState = {
  name: string;
  mechanic: TPromocodeMechanic;
  percent: string;
  expiresDay: string;
  isActive: boolean;
  message: string;
};

const emptyForm = (): FormState => ({
  name: "",
  mechanic: "discount",
  percent: "10",
  expiresDay: "",
  isActive: true,
  message: "",
});

const promocodeToForm = (item: IPromocode): FormState => ({
  name: item.name,
  mechanic: item.mechanic,
  percent:
    item.mechanic === "discount" ? String(ratioToPercent(item.discount_ratio)) : "10",
  expiresDay: item.expiresAt ? toMoscowDay(item.expiresAt) : "",
  isActive: item.isActive,
  message: item.message ?? "",
});

const formToPayload = (form: FormState): TPromocodeInput => ({
  name: form.name,
  mechanic: form.mechanic,
  discount_ratio:
    form.mechanic === "discount" ? percentToRatio(Number(form.percent)) : 1,
  isActive: form.isActive,
  expiresAt: form.expiresDay ? endOfMoscowDay(form.expiresDay) : null,
  message: form.message.trim(),
});

const validate = (form: FormState): Partial<Record<"name" | "percent", string>> => {
  const errors: Partial<Record<"name" | "percent", string>> = {};
  if (!form.name) errors.name = "Код\u00A0обязателен";
  const percent = Number(form.percent);
  if (
    form.mechanic === "discount" &&
    !(Number.isInteger(percent) && percent >= 1 && percent <= 99)
  ) {
    errors.percent = "Целое число от\u00A01 до\u00A099";
  }
  return errors;
};

type AdminPromocodeFormProps = {
  mode: "create" | "edit";
  promocode?: IPromocode;
};

const AdminPromocodeForm: React.FC<AdminPromocodeFormProps> = ({
  mode,
  promocode,
}) => {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(
    promocode ? promocodeToForm(promocode) : emptyForm()
  );
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"name" | "percent", string>>
  >({});
  const [successMessage, setSuccessMessage] = useState("");

  const [createPromocode, { isLoading: isCreating, error: createError }] =
    useCreatePromocodeMutation();
  const [updatePromocode, { isLoading: isUpdating, error: updateError }] =
    useUpdatePromocodeMutation();
  const [deletePromocode, { isLoading: isDeleting, error: deleteError }] =
    useDeletePromocodeMutation();

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccessMessage("");
  };

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSuccessMessage("");

    const errors = validate(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const body = formToPayload(form);
    try {
      if (mode === "create") {
        const res = await createPromocode(body).unwrap();
        router.push(`/profile/promocodes/${res.data._id}`);
        return;
      }
      if (!promocode?._id) return;
      await updatePromocode({ id: promocode._id, body }).unwrap();
      setSuccessMessage("Сохранено.");
    } catch {
      /* error from mutation */
    }
  };

  const deleteHandler = async () => {
    if (!promocode?._id) return;
    if (
      !window.confirm(
        `Удалить промокод «${promocode.name}»? Это нельзя отменить. Чтобы только остановить действие, выключи\u00A0его.`
      )
    )
      return;
    try {
      await deletePromocode(promocode._id).unwrap();
      router.push("/profile/promocodes");
    } catch {
      /* error from mutation */
    }
  };

  const mutationError = createError || updateError || deleteError;
  const isSaving = isCreating || isUpdating;
  const isBusy = isSaving || isDeleting;

  return (
    <>
      <AdminHead
        back={{ href: "/profile/promocodes", label: "Промокоды" }}
        title={mode === "create" ? "Новый промокод" : promocode?.name ?? "Промокод"}
      />

      <AdminForm onSubmit={submitHandler} busy={isSaving}>
        <AdminSection title="Код и скидка">
          <AdminGrid>
            <TextField
              label="Код"
              required
              autoCapitalize="characters"
              spellCheck={false}
              value={form.name}
              error={fieldErrors.name}
              hint="Без пробелов, заглавными&nbsp;буквами"
              onChange={(value) => setField("name", value.replace(/\s+/g, "").toUpperCase())}
            />
            <SelectField
              label="Что даёт"
              value={form.mechanic}
              options={[
                { value: "discount", label: "Скидка в\u00A0процентах" },
                { value: "freeShipping", label: "Бесплатная доставка" },
              ]}
              onChange={(value) => setField("mechanic", value as TPromocodeMechanic)}
            />
            {form.mechanic === "discount" && (
              <TextField
                label="Размер скидки"
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={99}
                step={1}
                suffix="%"
                value={form.percent}
                error={fieldErrors.percent}
                hint="От&nbsp;1 до&nbsp;99"
                onChange={(value) => setField("percent", value)}
              />
            )}
            <TextField
              label="Сообщение покупателю"
              value={form.message}
              hint="Необязательно"
              onChange={(value) => setField("message", value)}
            />
          </AdminGrid>
        </AdminSection>

        <AdminSection title="Срок и&nbsp;статус">
          <AdminGrid>
            <TextField
              label="Действует до"
              type="date"
              value={form.expiresDay}
              hint="Включительно. Пусто&nbsp;— бессрочно"
              onChange={(value) => setField("expiresDay", value)}
            />
          </AdminGrid>
          <CheckField
            label="Включён"
            hint="Выключенный код в&nbsp;корзине не&nbsp;принимается"
            checked={form.isActive}
            onChange={(checked) => setField("isActive", checked)}
          />
        </AdminSection>

        {mutationError && <AdminNotice tone="error">{getErrorMessage(mutationError)}</AdminNotice>}
        {successMessage && <AdminNotice tone="success">{successMessage}</AdminNotice>}

        <AdminFormActions
          end={
            mode === "edit" && (
              <AdminButton variant="danger" disabled={isBusy} onClick={deleteHandler}>
                {isDeleting ? "Удаляем…" : "Удалить"}
              </AdminButton>
            )
          }
        >
          <AdminButton type="submit" disabled={isBusy}>
            {isSaving ? "Сохраняем…" : mode === "create" ? "Создать" : "Сохранить"}
          </AdminButton>
          <AdminButton variant="secondary" href="/profile/promocodes">
            К списку
          </AdminButton>
        </AdminFormActions>
      </AdminForm>
    </>
  );
};

export default AdminPromocodeForm;
