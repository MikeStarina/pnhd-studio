"use client";
import React, { useRef, useState } from "react";
import { useImportProductStockMutation } from "@/api/api";
import { parseStockCsv } from "@/app/utils/stock-csv";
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

const AdminStockImport: React.FC = () => {
  const [importStock] = useImportProductStockMutation();
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<IStockRow[]>([]);
  const [message, setMessage] = useState("");
  const busy = useRef(false);

  const reset = () => {
    setStep({ name: "pick" });
    setRows([]);
    setFileName("");
    setMessage("");
  };

  const check = async (nextRows: IStockRow[]) => {
    if (busy.current) return;
    busy.current = true;
    setMessage("");
    setStep({ name: "checking" });
    try {
      const { data } = await importStock({ rows: nextRows, dryRun: true }).unwrap();
      setStep({ name: "review", result: data });
    } catch (error) {
      setMessage(getErrorMessage(error));
      setStep({ name: "pick" });
    } finally {
      busy.current = false;
    }
  };

  const pickFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setMessage("");
    const parsed = parseStockCsv(await file.arrayBuffer());
    if (!parsed.ok) {
      setMessage(parsed.message);
      return;
    }
    setFileName(file.name);
    setRows(parsed.rows);
    await check(parsed.rows);
  };

  const apply = async (result: IStockImportResult) => {
    if (busy.current) return;
    busy.current = true;
    setMessage("");
    setStep({ name: "applying", result });
    try {
      const { data } = await importStock({ rows, dryRun: false }).unwrap();
      if (!data.applied) {
        // Остатки изменились, пока файл проверяли: показываем новую сверку.
        setStep({ name: "review", result: data });
        return;
      }
      setStep({ name: "done", result: data });
      // Остатки уже записаны: сбой сброса кэша страниц не должен выглядеть как сбой загрузки.
      await revalidateShopData(data.changes.map((change) => change.slug)).catch(() => undefined);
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
      lead="Скачай остатки, поправь столбец «Остаток» в&nbsp;Excel и&nbsp;загрузи файл обратно. Сначала покажем, что изменится, и&nbsp;только потом применим."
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
              title="Выбрать файл CSV"
              hint="Тот&nbsp;же формат, что при&nbsp;скачивании: столбцы slug, Размер, Остаток"
              accept=".csv,text/csv"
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
  const hasErrors = result.errors.length > 0;

  return (
    <>
      {head}

      {message && <AdminNotice tone="error">{message}</AdminNotice>}
      {done && (
        <AdminNotice tone="success">
          Готово: обновлено {result.changes.length}{" "}
          {plural(result.changes.length, ["размер", "размера", "размеров"])}. Сайт скоро покажет новые остатки.
        </AdminNotice>
      )}
      {!done && hasErrors && (
        <AdminNotice tone="error">
          В&nbsp;файле {result.errors.length}{" "}
          {plural(result.errors.length, ["ошибка", "ошибки", "ошибок"])}. Пока они есть, остатки не&nbsp;применятся: поправь файл и&nbsp;загрузи его заново.
        </AdminNotice>
      )}
      {!done && !hasErrors && result.changes.length > 0 && (
        <AdminNotice tone="info">
          Файл {fileName}: изменится {result.changes.length}{" "}
          {plural(result.changes.length, ["размер", "размера", "размеров"])}
          {result.unchanged > 0 && `, без\u00a0изменений ${result.unchanged}`}. Проверь список и&nbsp;нажми
          «Применить».
        </AdminNotice>
      )}

      {hasErrors && !done && (
        <AdminSection title="Ошибки в&nbsp;файле">
          <AdminTable columns={["Строка", "slug", "Размер", "Что не так"]}>
            {result.errors.map((error) => (
              <tr key={`${error.row}-${error.slug}-${error.size}`}>
                <AdminCell label="Строка" kind="muted">
                  {error.row}
                </AdminCell>
                <AdminCell label="slug">{error.slug}</AdminCell>
                <AdminCell label="Размер">{error.size}</AdminCell>
                <AdminCell label="Что не так">{error.message}</AdminCell>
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
        !hasErrors && (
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
              disabled={applying || hasErrors || result.changes.length === 0}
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
