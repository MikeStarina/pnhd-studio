"use client";
import React, { ChangeEvent, FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import TextField from "@mui/material/TextField";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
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
import {
  getErrorMessage,
  textFieldSx,
} from "@/components/shared-components/auth/auth-utils";
import styles from "@/app/profile/profile.module.css";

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
        `Удалить промокод «${promocode.name}»? Это нельзя отменить. Чтобы только остановить действие, выключите\u00A0его.`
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
    <div>
      <div className={styles.admin_header}>
        <h1 className={styles.admin_title}>
          {mode === "create" ? "Новый промокод" : "Редактирование промокода"}
        </h1>
        <Link
          href="/profile/promocodes"
          className={styles.admin_buttonSecondary}
        >
          К списку
        </Link>
      </div>

      <form className={styles.admin_form} onSubmit={submitHandler} noValidate>
        <div className={styles.admin_formGrid}>
          <TextField
            label="Код"
            required
            fullWidth
            size="small"
            sx={textFieldSx}
            value={form.name}
            error={Boolean(fieldErrors.name)}
            helperText={fieldErrors.name ?? "Без пробелов, заглавными\u00A0буквами"}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setField("name", e.target.value.replace(/\s+/g, "").toUpperCase())
            }
          />
          <TextField
            select
            label="Тип"
            fullWidth
            size="small"
            sx={textFieldSx}
            SelectProps={{ native: true }}
            value={form.mechanic}
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setField("mechanic", e.target.value as TPromocodeMechanic)
            }
          >
            <option value="discount">Скидка в процентах</option>
            <option value="freeShipping">Бесплатная доставка</option>
          </TextField>
          {form.mechanic === "discount" && (
            <TextField
              label="Размер скидки, %"
              type="number"
              required
              fullWidth
              size="small"
              sx={textFieldSx}
              inputProps={{ min: 1, max: 99, step: 1 }}
              value={form.percent}
              error={Boolean(fieldErrors.percent)}
              helperText={fieldErrors.percent ?? "От\u00A01 до\u00A099"}
              onChange={(e: ChangeEvent<HTMLInputElement>) =>
                setField("percent", e.target.value)
              }
            />
          )}
          <TextField
            label="Действует до"
            type="date"
            fullWidth
            size="small"
            sx={textFieldSx}
            InputLabelProps={{ shrink: true }}
            value={form.expiresDay}
            helperText="Включительно. Пусто\u00A0— бессрочно"
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setField("expiresDay", e.target.value)
            }
          />
          <TextField
            label="Сообщение"
            fullWidth
            size="small"
            sx={textFieldSx}
            value={form.message}
            helperText="Необязательно"
            onChange={(e: ChangeEvent<HTMLInputElement>) =>
              setField("message", e.target.value)
            }
          />
          <div className={styles.admin_checks}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={form.isActive}
                  onChange={(e) => setField("isActive", e.target.checked)}
                />
              }
              label="Включён"
            />
          </div>
        </div>

        {mutationError && (
          <p className={styles.admin_error} role="alert">
            {getErrorMessage(mutationError)}
          </p>
        )}
        {successMessage && (
          <p className={styles.admin_status} role="status">
            {successMessage}
          </p>
        )}

        <div className={styles.admin_formActions}>
          <button
            type="submit"
            className={styles.admin_button}
            disabled={isBusy}
          >
            {isSaving
              ? "Сохраняем..."
              : mode === "create"
                ? "Создать"
                : "Сохранить"}
          </button>
          <Link
            href="/profile/promocodes"
            className={styles.admin_buttonSecondary}
          >
            Отмена
          </Link>
          {mode === "edit" && (
            <button
              type="button"
              className={styles.admin_buttonDanger}
              disabled={isBusy}
              onClick={deleteHandler}
            >
              {isDeleting ? "Удаляем..." : "Удалить"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

export default AdminPromocodeForm;
