"use client";
import React, { FormEvent, useState } from "react";
import { useGetAdminPromoBarQuery, useUpdatePromoBarMutation } from "@/api/api";
import { COLLABS } from "@/components/collab/collabs";
import { SettingBar } from "@/components/site/promo-bar/promo-bar";
import {
  isoToMoscowInput,
  moscowInputToIso,
  PROMO_BAR_LIMITS,
  type PromoBarAdmin,
  type PromoBarKind,
} from "@/app/utils/promo-bar";
import { revalidatePromoBar } from "@/app/utils/server-actions";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import {
  AdminButton,
  AdminError,
  AdminForm,
  AdminFormActions,
  AdminGrid,
  AdminHead,
  AdminLoading,
  AdminNotice,
  AdminSection,
} from "@/components/shared-components/admin-ui/admin-ui";
import { CheckField, SelectField, TextField } from "@/components/shared-components/admin-ui/fields";
import styles from "./admin-promo-bar.module.css";

type FormState = {
  enabled: boolean;
  kind: PromoBarKind;
  collabSlug: string;
  showHomeCard: boolean;
  badge: string;
  textLong: string;
  textShort: string;
  link: string;
  /** Поля datetime-local, московское время */
  startsAt: string;
  endsAt: string;
};

type FieldName = "badge" | "textLong" | "textShort" | "link" | "endsAt";

const toForm = (data: PromoBarAdmin): FormState => ({
  enabled: data.enabled,
  kind: data.kind,
  collabSlug: data.collabSlug || COLLABS[0]?.slug || "",
  showHomeCard: data.showHomeCard,
  badge: data.badge,
  textLong: data.textLong,
  textShort: data.textShort,
  link: data.link,
  startsAt: isoToMoscowInput(data.startsAt),
  endsAt: isoToMoscowInput(data.endsAt),
});

const toPayload = (form: FormState): PromoBarAdmin => ({
  enabled: form.enabled,
  kind: form.kind,
  collabSlug: form.kind === "collab" ? form.collabSlug : "",
  showHomeCard: form.kind === "collab" && form.showHomeCard,
  badge: form.badge.trim(),
  textLong: form.textLong.trim(),
  textShort: form.textShort.trim(),
  link: form.link.trim(),
  startsAt: moscowInputToIso(form.startsAt),
  endsAt: moscowInputToIso(form.endsAt),
});

const validLink = (link: string) => (link.startsWith("/") && !link.startsWith("//")) || link.startsWith("https://");

const validate = (form: FormState): Partial<Record<FieldName, string>> => {
  const errors: Partial<Record<FieldName, string>> = {};
  if (form.kind === "text") {
    const { badge, textLong, textShort, link } = PROMO_BAR_LIMITS;
    if (!form.badge.trim()) errors.badge = "Метка обязательна";
    else if (form.badge.trim().length > badge) errors.badge = `Не длиннее ${badge} символов`;
    if (!form.textLong.trim()) errors.textLong = "Текст обязателен";
    else if (form.textLong.trim().length > textLong) errors.textLong = `Не длиннее ${textLong} символов`;
    if (!form.textShort.trim()) errors.textShort = "Текст обязателен";
    else if (form.textShort.trim().length > textShort) errors.textShort = `Не длиннее ${textShort} символов`;
    if (!form.link.trim()) errors.link = "Ссылка обязательна";
    else if (!validLink(form.link.trim()) || form.link.trim().length > link) {
      errors.link = `Начинается с «/» или «https://», до ${link} символов`;
    }
  }
  if (form.startsAt && form.endsAt && form.endsAt <= form.startsAt) {
    errors.endsAt = "«До» должно быть позже, чем «С»";
  }
  return errors;
};

const counter = (value: string, max: number) => `${value.trim().length} из ${max} символов`;

const AdminPromoBarEditor: React.FC<{ data: PromoBarAdmin }> = ({ data }) => {
  const [form, setForm] = useState<FormState>(() => toForm(data));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [success, setSuccess] = useState(false);
  const [updatePromoBar, { isLoading, error }] = useUpdatePromoBarMutation();

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccess(false);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) return;
    setSuccess(false);
    const errors = validate(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    try {
      await updatePromoBar(toPayload(form)).unwrap();
      await revalidatePromoBar();
      setSuccess(true);
    } catch {
      /* ошибка — в состоянии запроса, ввод остаётся */
    }
  };

  const preview = toPayload(form);

  return (
    <AdminForm onSubmit={submit} busy={isLoading}>
      <AdminSection title="Показ">
        <CheckField
          label="Показывать на сайте"
          hint="Выключено — полосы над шапкой и карточки на главной нет"
          checked={form.enabled}
          onChange={(checked) => setField("enabled", checked)}
        />
        <SelectField
          label="Что показывать"
          value={form.kind}
          options={[
            { value: "collab", label: "Коллаб" },
            { value: "text", label: "Своя полоса" },
          ]}
          onChange={(value) => setField("kind", value as PromoBarKind)}
        />
      </AdminSection>

      {form.kind === "collab" ? (
        <AdminSection title="Коллаб" note="Полоса ведёт на страницу коллаба. Акция со скидкой, когда идёт, показывается вместо неё.">
          <SelectField
            label="Коллаб"
            value={form.collabSlug}
            options={COLLABS.map((collab) => ({ value: collab.slug, label: collab.title }))}
            onChange={(value) => setField("collabSlug", value)}
          />
          <CheckField
            label="Карточка на главной"
            hint="Блок про коллаб между каталогом и способами печати"
            checked={form.showHomeCard}
            onChange={(checked) => setField("showHomeCard", checked)}
          />
        </AdminSection>
      ) : (
        <AdminSection title="Своя полоса" note="Вся полоса — ссылка. На телефоне показывается короткий текст.">
          <AdminGrid>
            <TextField
              label="Метка"
              required
              value={form.badge}
              error={fieldErrors.badge}
              hint={counter(form.badge, PROMO_BAR_LIMITS.badge)}
              onChange={(value) => setField("badge", value)}
            />
            <TextField
              label="Ссылка"
              required
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={form.link}
              error={fieldErrors.link}
              hint="Адрес на сайте («/shop») или полный («https://…»)"
              onChange={(value) => setField("link", value)}
            />
            <TextField
              label="Текст для компьютера"
              required
              value={form.textLong}
              error={fieldErrors.textLong}
              hint={counter(form.textLong, PROMO_BAR_LIMITS.textLong)}
              onChange={(value) => setField("textLong", value)}
            />
            <TextField
              label="Текст для телефона"
              required
              value={form.textShort}
              error={fieldErrors.textShort}
              hint={counter(form.textShort, PROMO_BAR_LIMITS.textShort)}
              onChange={(value) => setField("textShort", value)}
            />
          </AdminGrid>
        </AdminSection>
      )}

      <AdminSection title="Сроки" note="Необязательно. Время по Москве, где бы ты ни находился.">
        <AdminGrid>
          <TextField
            label="Показывать с (по Москве)"
            type="datetime-local"
            value={form.startsAt}
            hint="Пусто — сразу"
            onChange={(value) => setField("startsAt", value)}
          />
          <TextField
            label="Показывать до (по Москве)"
            type="datetime-local"
            value={form.endsAt}
            error={fieldErrors.endsAt}
            hint="Пусто — без конца"
            onChange={(value) => setField("endsAt", value)}
          />
        </AdminGrid>
      </AdminSection>

      <AdminSection title="Как это выглядит">
        <div className={styles.preview} aria-label="Предпросмотр полосы" role="group">
          <SettingBar setting={preview} preview />
        </div>
      </AdminSection>

      {error && <AdminNotice tone="error">{getErrorMessage(error)}</AdminNotice>}
      {success && <AdminNotice tone="success">Сохранено. На сайте обновится в течение минуты.</AdminNotice>}

      <AdminFormActions disabled={isLoading}>
        <AdminButton type="submit" disabled={isLoading}>
          {isLoading ? "Сохраняем…" : "Сохранить"}
        </AdminButton>
      </AdminFormActions>
    </AdminForm>
  );
};

const AdminPromoBarForm: React.FC = () => {
  const { data, isLoading, error, refetch } = useGetAdminPromoBarQuery();
  return (
    <>
      <AdminHead
        title="Полоса сайта"
        lead="Полоса над шапкой и карточка коллаба на главной. Включается и выключается здесь, без выкладки."
      />
      {isLoading ? (
        <AdminLoading label="Загружаем настройку" rows={3} />
      ) : error || !data ? (
        <AdminError error={error} onRetry={refetch} />
      ) : (
        <AdminPromoBarEditor data={data.data} />
      )}
    </>
  );
};

export default AdminPromoBarForm;
