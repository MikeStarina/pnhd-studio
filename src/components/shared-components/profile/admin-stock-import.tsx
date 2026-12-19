"use client";
import React, { useRef, useState } from "react";
import { useGetAdminProductsQuery, useImportProductStockMutation, useUpdateProductMutation } from "@/api/api";
import { parseStockCsv } from "@/app/utils/stock-csv";
import {
  isOldExcel,
  isXlsx,
  parseStockXlsx,
  ProductInfoChange,
  ProductInfoError,
  StockFileResult,
} from "@/app/utils/stock-xlsx";
import { revalidateShopData } from "@/app/utils/server-actions";
import { IStockImportResult, IStockRow } from "@/app/utils/types";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import {
  AdminButton,
  AdminCell,
  AdminEmpty,
  AdminFormActions,
  AdminHead,
  AdminLoading,
  AdminNotice,
  AdminSection,
  AdminTable,
} from "@/components/shared-components/admin-ui/admin-ui";
import { FileField } from "@/components/shared-components/admin-ui/fields";

const plural = (count: number, forms: [string, string, string]) => {
  const rest = count % 100;
  const last = count % 10;
  if (rest > 10 && rest < 20) return forms[2];
  if (last === 1) return forms[0];
  return last >= 2 && last <= 4 ? forms[1] : forms[2];
};

type Step =
  | { name: "pick" }
  | { name: "checking" }
  | { name: "review"; result: IStockImportResult }
  | { name: "applying"; result: IStockImportResult }
  | { name: "done"; result: IStockImportResult };

const NO_STOCK: IStockImportResult = { applied: false, changes: [], unchanged: 0, errors: [] };

const AdminStockImport: React.FC = () => {
  const [importStock] = useImportProductStockMutation();
  const [updateProduct] = useUpdateProductMutation();
  const products = useGetAdminProductsQuery();
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<IStockRow[]>([]);
  const [where, setWhere] = useState<Map<number, string>>(new Map());
  const [info, setInfo] = useState<ProductInfoChange[]>([]);
  const [infoErrors, setInfoErrors] = useState<ProductInfoError[]>([]);
  const [message, setMessage] = useState("");
  const busy = useRef(false);

  const reset = () => {
    setStep({ name: "pick" });
    setRows([]);
    setWhere(new Map());
    setInfo([]);
    setInfoErrors([]);
    setFileName("");
    setMessage("");
  };

  /** Файл может менять только сведения о товарах: тогда остатки на сервер не отправляем. */
  const verify = async (nextRows: IStockRow[]) => {
    if (nextRows.length === 0) return setStep({ name: "review", result: NO_STOCK });
    const { data } = await importStock({ rows: nextRows, dryRun: true }).unwrap();
    setStep({ name: "review", result: data });
  };

  /** Одна проверка за раз: пока она идёт, поле выбора файла скрыто и второй файл не подменит строки. */
  const checking = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setMessage("");
    setStep({ name: "checking" });
    try {
      await work();
    } catch (error) {
      setMessage(getErrorMessage(error));
      setStep({ name: "pick" });
    } finally {
      busy.current = false;
    }
  };

  const check = (nextRows: IStockRow[]) => checking(() => verify(nextRows));

  const parseFile = async (buffer: ArrayBuffer): Promise<StockFileResult> => {
    if (isOldExcel(buffer)) {
      return {
        ok: false,
        message: "Это старый формат Excel (.xls). Сохрани файл как «Книга Excel (.xlsx)» и\u00a0загрузи снова.",
      };
    }
    return isXlsx(buffer)
      ? parseStockXlsx(buffer, (await products.refetch().unwrap()).data)
      : parseStockCsv(buffer);
  };

  const pickFile = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileName(file.name);
    return checking(async () => {
      const parsed = await parseFile(await file.arrayBuffer());
      if (!parsed.ok) {
        setRows([]);
        setWhere(new Map());
        setInfo([]);
        setInfoErrors([]);
        setMessage(parsed.message);
        setStep({ name: "pick" });
        return;
      }
      setRows(parsed.rows);
      setWhere(parsed.where ?? new Map());
      setInfo(parsed.info ?? []);
      setInfoErrors(parsed.infoErrors ?? []);
      await verify(parsed.rows);
    });
  };

  const apply = async (result: IStockImportResult) => {
    if (busy.current) return;
    busy.current = true;
    setMessage("");
    setStep({ name: "applying", result });
    try {
      const data = result.changes.length > 0 ? (await importStock({ rows, dryRun: false }).unwrap()).data : NO_STOCK;
      if (result.changes.length > 0 && !data.applied) {
        // Остатки изменились, пока файл проверяли: показываем новую сверку.
        setStep({ name: "review", result: data });
        return;
      }
      // По одному запросу на товар. Повторная загрузка того же файла безопасна: уже записанное не попадёт в сверку.
      const bodies = new Map<string, Record<string, string | number>>();
      info.forEach((change) => bodies.set(change.id, { ...bodies.get(change.id), [change.field]: change.value }));
      for (const [id, body] of bodies) await updateProduct({ id, body }).unwrap();
      setStep({ name: "done", result: data });
      // Всё уже записано: сбой сброса кэша страниц не должен выглядеть как сбой загрузки.
      const slugs = [...data.changes.map((change) => change.slug), ...info.map((change) => change.slug)];
      await revalidateShopData([...new Set(slugs)]).catch(() => undefined);
    } catch (error) {
      setMessage(getErrorMessage(error));
      setStep({ name: "review", result });
    } finally {
      busy.current = false;
    }
  };

  const head = (
    <AdminHead
      title="Загрузка остатков"
      back={{ href: "/profile/products", label: "Товары" }}
      lead="Скачай остатки на&nbsp;странице «Товары», впиши новые цифры в&nbsp;белые клетки и&nbsp;загрузи файл обратно. Тип, цвет, артикул и&nbsp;порядок тоже меняются через файл. Сначала покажем, что изменится, и&nbsp;только потом применим."
    />
  );

  if (step.name === "pick" || step.name === "checking") {
    return (
      <>
        {head}
        {message && <AdminNotice tone="error">{message}</AdminNotice>}
        {step.name === "checking" ? (
          <AdminLoading label={`Проверяем файл ${fileName}`} rows={3} />
        ) : (
          <AdminSection title="Файл с&nbsp;остатками">
            <FileField
              title="Выбрать файл Excel"
              hint="Файл, скачанный кнопкой «Скачать остатки», в&nbsp;формате .xlsx. Старый CSV тоже подойдёт."
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onFiles={pickFile}
            />
            {rows.length > 0 && (
              <AdminFormActions>
                <AdminButton onClick={() => check(rows)}>Повторить проверку</AdminButton>
              </AdminFormActions>
            )}
          </AdminSection>
        )}
      </>
    );
  }

  const { result } = step;
  const applying = step.name === "applying";
  const done = step.name === "done";
  const errorCount = result.errors.length + infoErrors.length;
  const hasErrors = errorCount > 0;
  const nothingToApply = result.changes.length === 0 && info.length === 0;
  const counted = [
    result.changes.length > 0 &&
      `${result.changes.length}\u00a0${plural(result.changes.length, ["размер", "размера", "размеров"])}`,
    info.length > 0 && `${info.length}\u00a0${plural(info.length, ["поле", "поля", "полей"])}`,
  ]
    .filter(Boolean)
    .join(" и\u00a0");

  return (
    <>
      {head}

      {message && <AdminNotice tone="error">{message}</AdminNotice>}
      {done && (
        <AdminNotice tone="success">
          Готово: обновлено {counted}. Сайт скоро покажет изменения.
        </AdminNotice>
      )}
      {!done && hasErrors && (
        <AdminNotice tone="error">
          В&nbsp;файле {errorCount} {plural(errorCount, ["ошибка", "ошибки", "ошибок"])}. Пока они есть, изменения не&nbsp;применятся: поправь файл и&nbsp;загрузи его заново.
        </AdminNotice>
      )}
      {!done && !hasErrors && !nothingToApply && (
        <AdminNotice tone="info">
          Файл {fileName}: изменится {counted}
          {result.unchanged > 0 && `, остатков без\u00a0изменений ${result.unchanged}`}. Проверь список и&nbsp;нажми
          «Применить».
        </AdminNotice>
      )}

      {hasErrors && !done && (
        <AdminSection title="Ошибки в&nbsp;файле">
          <AdminTable columns={["Где", "Товар", "Что не так"]}>
            {result.errors.map((error) => (
              <tr key={`${error.row}-${error.slug}-${error.size}`}>
                <AdminCell label="Где" kind="muted">
                  {where.get(error.row) ?? `строка ${error.row}, ${error.size}`}
                </AdminCell>
                <AdminCell label="Товар">
                  {products.data?.data.find((p) => p.slug === error.slug)?.name ?? error.slug}
                </AdminCell>
                <AdminCell label="Что не так">
                  {error.message.replace(/^Повтор строки (\d+)$/, (text, row) => {
                    const place = where.get(Number(row));
                    return place ? `Повтор: ${place}` : text;
                  })}
                </AdminCell>
              </tr>
            ))}
            {infoErrors.map((error) => (
              <tr key={error.where}>
                <AdminCell label="Где" kind="muted">
                  {error.where}
                </AdminCell>
                <AdminCell label="Товар">
                  {products.data?.data.find((p) => p.slug === error.slug)?.name ?? error.slug}
                </AdminCell>
                <AdminCell label="Что не так">{error.message}</AdminCell>
              </tr>
            ))}
          </AdminTable>
        </AdminSection>
      )}

      {info.length > 0 && (
        <AdminSection title="Сведения о&nbsp;товарах">
          <AdminTable columns={["Товар", "Что", "Было", "Станет"]}>
            {info.map((change) => (
              <tr key={`${change.id}-${change.field}`}>
                <AdminCell kind="main">{change.name}</AdminCell>
                <AdminCell label="Что">{change.label}</AdminCell>
                <AdminCell label="Было" kind="muted">
                  {change.from || "не задано"}
                </AdminCell>
                <AdminCell label="Станет">{change.to}</AdminCell>
              </tr>
            ))}
          </AdminTable>
        </AdminSection>
      )}

      {result.changes.length > 0 ? (
        <AdminSection title={done ? "Что изменилось" : "Что изменится"}>
          <AdminTable columns={["Товар", "Размер", "Было", "Станет"]}>
            {result.changes.map((change) => (
              <tr key={`${change.slug}-${change.size}`}>
                <AdminCell kind="main">{change.name || change.slug}</AdminCell>
                <AdminCell label="Размер">{change.size}</AdminCell>
                <AdminCell label="Было" kind="muted">
                  {change.from ?? "не задано"}
                </AdminCell>
                <AdminCell label="Станет">{change.to}</AdminCell>
              </tr>
            ))}
          </AdminTable>
        </AdminSection>
      ) : (
        !hasErrors &&
        nothingToApply && (
          <AdminEmpty
            title="Менять нечего"
            text="Остатки в&nbsp;файле совпадают с&nbsp;теми, что уже на&nbsp;сайте."
          />
        )
      )}

      <AdminFormActions>
        {done ? (
          <>
            <AdminButton href="/profile/products">К&nbsp;товарам</AdminButton>
            <AdminButton variant="secondary" onClick={reset}>
              Загрузить ещё файл
            </AdminButton>
          </>
        ) : (
          <>
            <AdminButton
              disabled={applying || hasErrors || nothingToApply}
              onClick={() => apply(result)}
            >
              {applying ? "Применяем…" : "Применить"}
            </AdminButton>
            <AdminButton variant="secondary" disabled={applying} onClick={reset}>
              Выбрать другой файл
            </AdminButton>
          </>
        )}
      </AdminFormActions>
    </>
  );
};

export default AdminStockImport;
