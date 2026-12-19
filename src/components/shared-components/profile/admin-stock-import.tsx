"use client";
import React, { useRef, useState } from "react";
import { useGetAdminProductsQuery, useImportProductStockMutation } from "@/api/api";
import { parseStockCsv } from "@/app/utils/stock-csv";
import { isOldExcel, isXlsx, parseStockXlsx, StockFileResult } from "@/app/utils/stock-xlsx";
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
  const products = useGetAdminProductsQuery();
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<IStockRow[]>([]);
  const [where, setWhere] = useState<Map<number, string>>(new Map());
  const [message, setMessage] = useState("");
  const busy = useRef(false);

  const reset = () => {
    setStep({ name: "pick" });
    setRows([]);
    setWhere(new Map());
    setFileName("");
    setMessage("");
  };

  const verify = async (nextRows: IStockRow[]) => {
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
        setMessage(parsed.message);
        setStep({ name: "pick" });
        return;
      }
      setRows(parsed.rows);
      setWhere(parsed.where ?? new Map());
      await verify(parsed.rows);
    });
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
      lead="Скачай остатки на&nbsp;странице «Товары», впиши новые цифры в&nbsp;белые клетки и&nbsp;загрузи файл обратно. Сначала покажем, что изменится, и&nbsp;только потом применим."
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
