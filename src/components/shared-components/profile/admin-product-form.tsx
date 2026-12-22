"use client";
import React, { FormEvent, useEffect, useState } from "react";
import { Icon } from "@/features/constructor/ui/icons";
import { useRouter } from "next/navigation";
import {
  useCreateProductMutation,
  useDeleteProductMutation,
  useDeleteProductPhotoMutation,
  useGetCategoriesQuery,
  useGetTagsQuery,
  useUpdateProductMutation,
  useUploadProductPhotoMutation,
} from "@/api/api";
import { IProduct, TProductInput } from "@/app/utils/types";
import { toCategoryArray } from "@/app/utils/product-categories";
import { toTagArray } from "@/app/utils/product-tags";
import { normalizeColorKey, resolveColorHex } from "@/app/utils/product-colors";
import { compareSizeKeys, normalizeSizeKey } from "@/app/utils/product-sizes";
import {
  PRODUCT_TYPE_LABELS,
  STANDARD_COLORS,
  STANDARD_SIZES,
  buildProductName,
  checkProductName,
  isStandardColor,
  parseProductName,
} from "@/app/utils/product-standard";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import { revalidateShopData } from "@/app/utils/server-actions";
import { slugify } from "@/app/utils/slug";
import { collabOf } from "@/components/collab/collabs";
import {
  AdminButton,
  AdminForm,
  AdminFormActions,
  AdminGrid,
  AdminHead,
  AdminNotice,
  AdminSection,
  AdminTextButton,
} from "@/components/shared-components/admin-ui/admin-ui";
import {
  CheckField,
  ChipsField,
  FileField,
  SelectField,
  TextField,
} from "@/components/shared-components/admin-ui/fields";
import styles from "./admin-product-form.module.css";

const PRODUCT_TYPES = Object.entries(PRODUCT_TYPE_LABELS).map(([value, label]) => ({ label, value }));

const COLOR_OPTIONS = STANDARD_COLORS.map((color) => ({ value: color, label: color }));
const SIZE_OPTIONS = STANDARD_SIZES.map((size) => ({ value: size, label: size }));
const CUSTOM_SIZE = "__custom";

type SizeRow = { name: string; qty: string; custom: boolean };

/** Размерный ряд — от меньшего к большему, как на карточке товара; пустые строки остаются внизу. */
const sortSizeRows = (rows: SizeRow[]): SizeRow[] => [
  ...rows.filter((row) => row.name.trim()).sort((a, b) => compareSizeKeys(normalizeSizeKey(a.name), normalizeSizeKey(b.name))),
  ...rows.filter((row) => !row.name.trim()),
];

type FormState = {
  slug: string;
  name: string;
  model: string;
  composition: string;
  oneCCode: string;
  internal_id: string;
  description: string;
  links: string[];
  type: string;
  price: string;
  order: string;
  shippingParams: {
    weight: string;
    width: string;
    length: string;
    depth: string;
  };
  stock: string;
  color: string;
  category: string[];
  tags: string[];
  isForPrinting: boolean;
  isVisible: boolean;
  image_url: string;
  galleryPhotos: string[];
  photos: string[];
  editor_front_view: string;
  editor_back_view: string;
  editor_lsleeve_view: string;
  editor_rsleeve_view: string;
  sizes: SizeRow[];
  friends: string;
};

const EDITOR_VIEWS = [
  ["editor_front_view", "Перед"],
  ["editor_back_view", "Спина"],
  ["editor_lsleeve_view", "Левый рукав"],
  ["editor_rsleeve_view", "Правый рукав"],
] as const;

const emptyForm = (): FormState => ({
  slug: "",
  name: "",
  model: "",
  composition: "",
  oneCCode: "",
  internal_id: "",
  description: "",
  links: [],
  type: "tshirt",
  price: "",
  order: "0",
  shippingParams: { weight: "", width: "", length: "", depth: "" },
  stock: "studio",
  color: "",
  category: [],
  tags: [],
  isForPrinting: true,
  isVisible: true,
  image_url: "",
  galleryPhotos: [],
  photos: [],
  editor_front_view: "",
  editor_back_view: "",
  editor_lsleeve_view: "",
  editor_rsleeve_view: "",
  sizes: [{ name: "", qty: "0", custom: false }],
  friends: "",
});

const toSizeRow = (name: string, qty: string): SizeRow => {
  const normalized = normalizeSizeKey(name);
  return { name: normalized, qty, custom: Boolean(normalized) && !STANDARD_SIZES.includes(normalized) };
};

const productToForm = (product: IProduct): FormState => ({
  slug: product.slug ?? "",
  name: product.name ?? "",
  ...parseProductName(product.name ?? "", product.type ?? "tshirt"),
  oneCCode: product.oneCCode ?? "",
  internal_id: product.internal_id ?? "",
  description: product.description ?? "",
  links: product.links?.length ? [...product.links] : [],
  type: product.type ?? "tshirt",
  price: String(product.price ?? ""),
  order: String(product.order ?? 0),
  shippingParams: {
    weight: String(product.shippingParams?.weight ?? ""),
    width: String(product.shippingParams?.width ?? ""),
    length: String(product.shippingParams?.length ?? ""),
    depth: String(product.shippingParams?.depth ?? ""),
  },
  stock: product.stock ?? "studio",
  color: product.color ?? "",
  category: toCategoryArray(product.category),
  tags: toTagArray(product.tags),
  isForPrinting: product.isForPrinting !== false,
  isVisible: product.isVisible !== false,
  image_url: product.image_url ?? "",
  galleryPhotos: product.galleryPhotos?.length
    ? [...product.galleryPhotos]
    : [],
  photos: product.photos?.length ? [...product.photos] : [],
  editor_front_view: product.editor_front_view ?? "",
  editor_back_view: product.editor_back_view ?? "",
  editor_lsleeve_view: product.editor_lsleeve_view ?? "",
  editor_rsleeve_view: product.editor_rsleeve_view ?? "",
  sizes: product.sizes?.length
    ? sortSizeRows(product.sizes.map((s) => toSizeRow(s.name ?? "", String(s.qty ?? 0))))
    : [{ name: "", qty: "0", custom: false }],
  friends: product.friends ?? "",
});

type RequiredField = "name" | "slug" | "color" | "description" | "price";

const validateRequired = (form: FormState): Partial<Record<RequiredField, string>> => {
  const price = Number(form.price);
  return {
    ...(form.name.trim() ? {} : { name: "Укажи название" }),
    ...(form.slug.trim() ? {} : { slug: "Укажи slug" }),
    ...(form.color.trim() ? {} : { color: "Укажи цвет" }),
    ...(form.description.trim() ? {} : { description: "Добавь описание" }),
    ...(form.price.trim() && Number.isFinite(price) && price > 0
      ? {}
      : { price: "Цена\u00A0— число больше нуля" }),
  };
};

const formToPayload = (form: FormState): TProductInput => {
  const toNum = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  return {
    slug: form.slug.trim(),
    name: form.name.trim(),
    oneCCode: form.oneCCode.trim() || undefined,
    internal_id: form.internal_id.trim() || undefined,
    description: form.description.trim(),
    links: form.links.map((l) => l.trim()).filter(Boolean),
    type: form.type,
    price: toNum(form.price),
    order: Number(form.order) || 0,
    shippingParams: {
      weight: toNum(form.shippingParams.weight),
      width: toNum(form.shippingParams.width),
      length: toNum(form.shippingParams.length),
      depth: toNum(form.shippingParams.depth),
    },
    stock: form.stock.trim() || "studio",
    color: isStandardColor(form.color) ? normalizeColorKey(form.color) : form.color.trim(),
    category: form.category,
    tags: form.tags,
    isForPrinting: form.isForPrinting,
    isVisible: form.isVisible,
    image_url: form.image_url.trim(),
    galleryPhotos: form.galleryPhotos.map((p) => p.trim()).filter(Boolean),
    photos: form.photos.map((p) => p.trim()).filter(Boolean),
    editor_front_view: form.editor_front_view.trim(),
    editor_back_view: form.editor_back_view.trim(),
    editor_lsleeve_view: form.editor_lsleeve_view.trim(),
    editor_rsleeve_view: form.editor_rsleeve_view.trim(),
    sizes: sortSizeRows(form.sizes)
      .filter((s) => s.name.trim())
      .map((s) => ({ name: normalizeSizeKey(s.name), qty: toNum(s.qty) })),
    friends: form.friends.trim(),
  };
};

type AdminProductFormProps = {
  mode: "create" | "edit";
  product?: IProduct;
};

const AdminProductForm: React.FC<AdminProductFormProps> = ({
  mode,
  product,
}) => {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(
    product ? productToForm(product) : emptyForm()
  );
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<RequiredField, string>>>({});
  const [formError, setFormError] = useState("");
  const [uploadField, setUploadField] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [sizeErrors, setSizeErrors] = useState<Record<number, string>>({});
  // Название собирается само, пока его не поправили руками. У готового названия по стандарту автосборка включена.
  // Slug нового товара идёт за названием, пока его не поправили руками. У готового товара не меняется: это адрес страницы.
  const [slugAuto, setSlugAuto] = useState(!product);
  const [nameAuto, setNameAuto] = useState(() => {
    if (!product) return true;
    const start = productToForm(product);
    return start.name === buildProductName(start);
  });

  const [createProduct, { isLoading: isCreating, error: createError }] =
    useCreateProductMutation();
  const [updateProduct, { isLoading: isUpdating, error: updateError }] =
    useUpdateProductMutation();
  const [deleteProduct, { isLoading: isDeleting, error: deleteError }] =
    useDeleteProductMutation();
  const [uploadProductPhoto, { isLoading: isUploading }] =
    useUploadProductPhotoMutation();
  const [deleteProductPhoto, { isLoading: isDeletingPhoto }] =
    useDeleteProductPhotoMutation();
  const { data: categoriesData, isLoading: isCategoriesLoading } =
    useGetCategoriesQuery();
  const categories = categoriesData?.data ?? [];
  const { data: tagsData, isLoading: isTagsLoading } = useGetTagsQuery();
  const tags = tagsData?.data ?? [];

  // Keyed by id only: photo actions refetch the product, and re-syncing on
  // every refetch would wipe unsaved edits in the rest of the form.
  useEffect(() => {
    if (product) {
      const next = productToForm(product);
      setForm(next);
      setNameAuto(next.name === buildProductName(next));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?._id]);

  const NAME_PARTS: Array<keyof FormState> = ["type", "color", "model", "composition"];

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      const named = nameAuto && NAME_PARTS.includes(key) && next.model.trim() ? { ...next, name: buildProductName(next) } : next;
      if (!slugAuto || key === "slug") return named;
      // Состав («92/8») в адрес не идёт. Вещь капсулы коллаба получает его приставку: по типу, модели и цвету
      // она называется так же, как обычная вещь, а slug у товаров один на всех.
      const base = slugify(named.name.replace(/\d+\/\d+/g, ""));
      const collab = collabOf(named, categories);
      return { ...named, slug: collab && base && !base.split("-").includes(collab.slug) ? `${collab.slug}-${base}` : base };
    });
    if (key === "slug") setSlugAuto(false);
    setFieldErrors((prev) => (key in prev ? { ...prev, [key]: undefined } : prev));
    setSuccessMessage("");
    setFormError("");
  };

  const uploadToCdn = async (file: File): Promise<string | null> => {
    if (!product?._id) return null;
    const data = new FormData();
    data.append("files", file);
    const res = await uploadProductPhoto({
      id: product._id,
      body: data,
    }).unwrap();
    return res.data?.url ?? null;
  };

  // Photo operations hit the database right away: the CDN object already
  // exists at that point, so leaving the form unsaved would orphan it.
  const persistPhotos = async (photos: string[]) => {
    if (!product?._id) return;
    setField("photos", photos);
    await updateProduct({ id: product._id, body: { photos } }).unwrap();
    await revalidateShopData(product.slug);
  };

  const addPhotosHandler = async (files: File[]) => {
    setPhotoError("");
    setUploadField("photos");
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const url = await uploadToCdn(file);
        if (url) uploaded.push(url);
      }
      if (uploaded.length) {
        await persistPhotos([...form.photos, ...uploaded]);
      }
    } catch (err) {
      setPhotoError(getErrorMessage(err));
    } finally {
      setUploadField(null);
    }
  };

  const removePhotoHandler = async (url: string) => {
    if (!product?._id) return;
    setPhotoError("");
    try {
      await deleteProductPhoto({ id: product._id, url }).unwrap();
      setField(
        "photos",
        form.photos.filter((item) => item !== url)
      );
      await revalidateShopData(product.slug);
    } catch (err) {
      setPhotoError(getErrorMessage(err));
    }
  };

  const movePhotoHandler = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= form.photos.length) return;
    const next = [...form.photos];
    [next[index], next[target]] = [next[target], next[index]];
    setPhotoError("");
    try {
      await persistPhotos(next);
    } catch (err) {
      setPhotoError(getErrorMessage(err));
    }
  };

  const uploadEditorViewHandler = async (
    file: File,
    key: (typeof EDITOR_VIEWS)[number][0]
  ) => {
    setPhotoError("");
    setUploadField(key);
    try {
      const url = await uploadToCdn(file);
      if (url) setField(key, url);
    } catch (err) {
      setPhotoError(getErrorMessage(err));
    } finally {
      setUploadField(null);
    }
  };

  const submitHandler = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSuccessMessage("");
    setFormError("");

    // The form has noValidate: every required field is checked here, the browser does not block the submit.
    const errors = validateRequired(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError("Заполни отмеченные поля");
      return;
    }
    const seenSizes = new Set<string>();
    const duplicates: Record<number, string> = {};
    form.sizes.forEach((size, index) => {
      const key = normalizeSizeKey(size.name);
      if (!key) return;
      if (seenSizes.has(key)) duplicates[index] = "Такой размер уже\u00A0есть";
      seenSizes.add(key);
    });
    setSizeErrors(duplicates);
    if (Object.keys(duplicates).length > 0) {
      setFormError("Размеры не\u00A0должны повторяться");
      return;
    }
    const namedSizes = form.sizes.filter((s) => s.name.trim());
    if (namedSizes.length < 1) {
      setFormError("Добавь хотя бы один\u00A0размер");
      return;
    }
    if (form.category.length < 1) {
      setFormError("Выбери хотя бы одну\u00A0категорию");
      return;
    }

    const body = formToPayload(form);
    try {
      if (mode === "create") {
        const res = await createProduct(body).unwrap();
        await revalidateShopData(body.slug);
        router.push(`/profile/products/${res.data._id}`);
        return;
      }
      if (!product?._id) return;
      await updateProduct({ id: product._id, body }).unwrap();
      await revalidateShopData(body.slug, product.slug);
      setForm((prev) => ({ ...prev, sizes: sortSizeRows(prev.sizes) }));
      setSuccessMessage("Сохранено.");
    } catch {
      /* error from mutation */
    }
  };

  const deleteHandler = async () => {
    if (!product?._id) return;
    if (!window.confirm(`Удалить товар «${product.name}»? Это нельзя отменить.`)) return;
    try {
      await deleteProduct(product._id).unwrap();
    } catch {
      return; /* error from mutation state */
    }
    router.push("/profile/products");
    // The product is gone either way: a failed cache refresh must not keep the admin on its page.
    await revalidateShopData(product.slug).catch(() => undefined);
  };

  const mutationError = createError || updateError || deleteError;
  const isSaving = isCreating || isUpdating;
  const isPhotoBusy = isUploading || isDeletingPhoto || isUpdating;

  const updateSize = (index: number, patch: Partial<SizeRow>) => {
    setField(
      "sizes",
      form.sizes.map((size, i) => (i === index ? { ...size, ...patch } : size))
    );
    setSizeErrors({});
  };

  const colorIsStandard = isStandardColor(form.color);
  const colorSelectValue = colorIsStandard ? normalizeColorKey(form.color) : form.color.trim();
  const colorOptions =
    form.color.trim() && !colorIsStandard
      ? [{ value: colorSelectValue, label: colorSelectValue }, ...COLOR_OPTIONS]
      : COLOR_OPTIONS;
  const colorHex = form.color.trim() ? resolveColorHex(form.color) : null;
  const nameWarning = checkProductName(form.name, form.type, form.color);

  const assembleName = () => {
    setNameAuto(true);
    setField("name", buildProductName(form));
  };

  return (
    <>
      <AdminHead
        back={{ href: "/profile/products", label: "Товары" }}
        title={mode === "create" ? "Новый товар" : product?.name || "Товар"}
        actions={
          <>
            <AdminButton variant="secondary" href="/profile/categories">
              Категории
            </AdminButton>
            <AdminButton variant="secondary" href="/profile/tags">
              Теги
            </AdminButton>
          </>
        }
      />

      <AdminForm onSubmit={submitHandler} busy={isSaving}>
        <AdminSection title="Основное">
          <AdminGrid>
            <SelectField
              label="Тип"
              required
              value={form.type}
              options={PRODUCT_TYPES}
              onChange={(value) => setField("type", value)}
            />
            <SelectField
              label="Цвет"
              error={fieldErrors.color}
              required
              placeholder="Выбери цвет"
              value={colorSelectValue}
              options={colorOptions}
              hint={
                form.color.trim() ? (
                  <span className={styles.colorHint}>
                    {colorHex && <span className={styles.swatch} style={{ background: colorHex }} aria-hidden />}
                    {colorIsStandard ? "Цвет из\u00A0справочника" : "Цвет не\u00A0из\u00A0справочника"}
                  </span>
                ) : undefined
              }
              onChange={(value) => setField("color", value)}
            />
            <TextField
              label="Модель"
              value={form.model}
              placeholder="REGULAR"
              hint="Заглавными: REGULAR, OVERSIZE, FREEFIT"
              onChange={(value) => setField("model", value.toUpperCase())}
            />
            <TextField
              label="Состав"
              value={form.composition}
              placeholder="92/8"
              hint="Необязательно, например 92/8"
              onChange={(value) => setField("composition", value)}
            />
          </AdminGrid>
          <TextField
            label="Название"
            error={fieldErrors.name}
            required
            value={form.name}
            hint="Вид: тип, модель, цвет, состав"
            onChange={(value) => {
              setNameAuto(false);
              setField("name", value);
            }}
          />
          <div className={styles.nameActions}>
            <AdminButton variant="secondary" small onClick={assembleName} disabled={!form.model.trim()}>
              Собрать название
            </AdminButton>
          </div>
          {nameWarning && <AdminNotice tone="info">{nameWarning}</AdminNotice>}
          <AdminGrid>
            <TextField
              label="Slug"
              error={fieldErrors.slug}
              required
              spellCheck={false}
              value={form.slug}
              hint={slugAuto ? "Заполняется сам из\u00A0названия" : "Уникальный идентификатор в\u00A0адресе страницы"}
              onChange={(value) => setField("slug", value)}
            />
          </AdminGrid>
          <TextField
            label="Описание"
            error={fieldErrors.description}
            required
            multiline
            value={form.description}
            onChange={(value) => setField("description", value)}
          />
          <AdminGrid>
            <TextField
              label="Код 1С"
              value={form.oneCCode}
              onChange={(value) => setField("oneCCode", value)}
            />
            <TextField
              label="Внутренний артикул"
              value={form.internal_id}
              hint="Общий ключ для&nbsp;группировки товаров, например по&nbsp;цвету"
              onChange={(value) => setField("internal_id", value)}
            />
            <TextField
              label="Склад"
              value={form.stock}
              onChange={(value) => setField("stock", value)}
            />
          </AdminGrid>
        </AdminSection>

        <AdminSection title="Цена и&nbsp;порядок">
          <AdminGrid>
            <TextField
              label="Цена"
              error={fieldErrors.price}
              type="number"
              inputMode="decimal"
              required
              suffix="₽"
              value={form.price}
              onChange={(value) => setField("price", value)}
            />
            <TextField
              label="Порядок"
              type="number"
              inputMode="numeric"
              value={form.order}
              hint="Меньше&nbsp;— раньше в&nbsp;выдаче магазина"
              onChange={(value) => setField("order", value)}
            />
          </AdminGrid>
        </AdminSection>

        <AdminSection title="Размеры и&nbsp;остатки">
          <div className={styles.rows}>
            {form.sizes.map((size, index) => (
              <div key={`size-${index}`} className={styles.row}>
                {size.custom ? (
                  <TextField
                    label="Размер"
                    required={index === 0}
                    error={sizeErrors[index]}
                    value={size.name}
                    placeholder="3-4 года 92-98 см"
                    hint={
                      <AdminTextButton onClick={() => updateSize(index, { name: "", custom: false })}>
                        Выбрать из&nbsp;шкалы
                      </AdminTextButton>
                    }
                    onChange={(value) => updateSize(index, { name: value })}
                  />
                ) : (
                  <SelectField
                    label="Размер"
                    required={index === 0}
                    error={sizeErrors[index]}
                    placeholder="Выбери размер"
                    value={size.name}
                    options={[...SIZE_OPTIONS, { value: CUSTOM_SIZE, label: "Детский (ввести текстом)" }]}
                    onChange={(value) =>
                      value === CUSTOM_SIZE
                        ? updateSize(index, { name: "", custom: true })
                        : updateSize(index, { name: value })
                    }
                  />
                )}
                <TextField
                  label="Количество"
                  type="number"
                  inputMode="numeric"
                  suffix="шт."
                  value={size.qty}
                  onChange={(value) => updateSize(index, { qty: value })}
                />
                <AdminButton
                  variant="secondary"
                  disabled={form.sizes.length <= 1}
                  onClick={() =>
                    setField(
                      "sizes",
                      form.sizes.filter((_, i) => i !== index)
                    )
                  }
                >
                  Убрать
                </AdminButton>
              </div>
            ))}
          </div>
          <div>
            <AdminButton
              variant="secondary"
              onClick={() => setField("sizes", [...form.sizes, { name: "", qty: "0", custom: false }])}
            >
              Добавить размер
            </AdminButton>
          </div>
        </AdminSection>

        <AdminSection title="Габариты доставки">
          <AdminGrid columns={3}>
            {(
              [
                ["weight", "Вес"],
                ["width", "Ширина"],
                ["length", "Длина"],
                ["depth", "Глубина"],
              ] as const
            ).map(([key, label]) => (
              <TextField
                key={key}
                label={label}
                type="number"
                inputMode="decimal"
                value={form.shippingParams[key]}
                onChange={(value) =>
                  setField("shippingParams", { ...form.shippingParams, [key]: value })
                }
              />
            ))}
          </AdminGrid>
        </AdminSection>

        <AdminSection title="Категории и&nbsp;теги">
          <ChipsField
            label="Категории"
            required
            options={categories.map((item) => ({ value: item._id, label: item.label }))}
            value={form.category}
            disabled={isCategoriesLoading}
            hint={
              categories.length === 0 && !isCategoriesLoading ? (
                <>
                  Категорий пока нет&nbsp;—{" "}
                  <AdminTextButton href="/profile/categories">создай их</AdminTextButton>
                </>
              ) : undefined
            }
            onChange={(value) => setField("category", value)}
          />
          <ChipsField
            label="Теги"
            options={tags.map((item) => ({ value: item._id, label: item.label }))}
            value={form.tags}
            disabled={isTagsLoading}
            hint={
              tags.length === 0 && !isTagsLoading ? (
                <>
                  Тегов пока нет&nbsp;—{" "}
                  <AdminTextButton href="/profile/tags">создай их</AdminTextButton>
                </>
              ) : undefined
            }
            onChange={(value) => setField("tags", value)}
          />
        </AdminSection>

        <AdminSection
          title="Фото товара"
          note={
            mode === "create"
              ? "Сохрани товар, затем добавь фото."
              : "Фото сразу попадают на CDN и становятся источником изображений в каталоге. Первое — главное."
          }
        >
          {photoError && <AdminNotice tone="error">{photoError}</AdminNotice>}
          {mode === "edit" && (
            <>
              {form.photos.length > 0 && (
                <ul className={styles.photoGrid}>
                  {form.photos.map((photo, index) => (
                    <li key={photo} className={styles.photoCard}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- адреса с CDN, размеры заранее неизвестны */}
                      <img className={styles.photoImg} src={photo} alt="" loading="lazy" />
                      {index === 0 && <span className={styles.photoBadge}>Главное фото</span>}
                      <div className={styles.photoActions}>
                        <AdminButton
                          variant="secondary"
                          disabled={index === 0 || isPhotoBusy}
                          onClick={() => void movePhotoHandler(index, -1)}
                          aria-label="Сдвинуть влево"
                          small
                        >
                          <Icon name="chevronLeft" size={18} />
                        </AdminButton>
                        <AdminButton
                          variant="secondary"
                          disabled={index === form.photos.length - 1 || isPhotoBusy}
                          onClick={() => void movePhotoHandler(index, 1)}
                          aria-label="Сдвинуть вправо"
                          small
                        >
                          <Icon name="chevronRight" size={18} />
                        </AdminButton>
                        <AdminButton
                          variant="danger"
                          small
                          disabled={isPhotoBusy}
                          onClick={() => void removePhotoHandler(photo)}
                        >
                          Убрать
                        </AdminButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <FileField
                title={isUploading && uploadField === "photos" ? "Загружаем…" : "Добавить фото"}
                hint="Можно выбрать несколько файлов"
                accept="image/*"
                multiple
                disabled={isPhotoBusy}
                onFiles={(files) => files.length > 0 && void addPhotosHandler(files)}
              />
            </>
          )}
        </AdminSection>

        <AdminSection title="Видимость">
          <CheckField
            label="Показывать на&nbsp;сайте"
            hint="Выключенный товар не&nbsp;виден в&nbsp;каталоге, поиске и&nbsp;по&nbsp;прямой ссылке. В&nbsp;админке он остаётся"
            checked={form.isVisible}
            onChange={(checked) => setField("isVisible", checked)}
          />
          <CheckField
            label="Для печати"
            hint="Товар можно выбрать в&nbsp;конструкторе принтов"
            checked={form.isForPrinting}
            onChange={(checked) => setField("isForPrinting", checked)}
          />
        </AdminSection>

        {formError && <AdminNotice tone="error">{formError}</AdminNotice>}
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

export default AdminProductForm;
