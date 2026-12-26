"use client";
import React, { useState } from "react";
import { useForgetOrderCustomerMutation, useSetOrderTestFlagMutation } from "@/api/api";
import { getErrorMessage } from "@/components/shared-components/auth/auth-utils";
import {
  AdminBadge,
  AdminButton,
  AdminFacts,
  AdminHead,
  AdminNotice,
  AdminSection,
} from "@/components/shared-components/admin-ui/admin-ui";
import { Icon } from "@/features/constructor/ui/icons";
import { IAdminOrder, IAdminOrderFile, IAdminOrderItem, IAdminOrderPrint } from "@/app/utils/types";
import {
  dpiLevel,
  fileUrl,
  formatBytes,
  formatDateTime,
  formatDay,
  formatPhone,
  formatRub,
  orderedSizes,
  orderSum,
  parsePrintSize,
  phoneHref,
  printDpi,
  printPlace,
  SOURCE_LABEL,
  sideLabel,
  TDpiLevel,
} from "@/app/utils/admin-orders";
import styles from "./admin-orders.module.css";

const back = { href: "/profile/orders", label: "Заявки" };

const QUALITY = {
  low: { tone: "error", label: "Низкое качество" },
  medium: { tone: "warn", label: "Среднее" },
} as const;

const QualityBadge: React.FC<{ level: TDpiLevel | null }> = ({ level }) =>
  level && level !== "ok" ? <AdminBadge tone={QUALITY[level].tone}>{QUALITY[level].label}</AdminBadge> : null;

type TImageSize = { width: number; height: number };

/** Файл принта из корзины каталога: превью по ссылке и разрешение при печати (пиксели картинки на дюймы ширины печати). */
const PrintFile: React.FC<{ item: IAdminOrderItem; print: IAdminOrderPrint; index: number }> = ({
  item,
  print,
  index,
}) => {
  const [image, setImage] = useState<TImageSize | null>(null);
  const url = fileUrl(print.file);
  const [broken, setBroken] = useState(!url);
  const place = printPlace(item, print);
  const size = parsePrintSize(print.size);
  const dpi = image && size ? printDpi(image.width, size.widthCm) : null;
  const level = dpi === null ? null : dpiLevel(dpi);

  return (
    <li className={styles.print}>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- файл клиента с API, размеры заранее неизвестны
        <img
          className={styles.printPreview}
          src={url}
          alt={`Превью файла ${print.name}`}
          onLoad={(event) =>
            setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
          }
          onError={() => setBroken(true)}
        />
      )}
      <div className={styles.printInfo}>
        <p className={styles.printTitle}>{place ?? `Принт ${index + 1}`}</p>
        <p className={styles.printMeta}>
          {[print.name, print.format, print.size].filter(Boolean).join(", ")}
        </p>
        <p className={styles.quality}>
          {broken ? (
            <AdminBadge tone="error">Файл не открылся</AdminBadge>
          ) : image && dpi !== null ? (
            <>
              <span className={styles.printMeta}>
                {dpi}&nbsp;dpi при&nbsp;печати, {image.width}&times;{image.height}&nbsp;px
              </span>
              <QualityBadge level={level} />
            </>
          ) : image ? (
            <span className={styles.printMeta}>
              {image.width}&times;{image.height}&nbsp;px, размер печати неизвестен
            </span>
          ) : (
            <span className={styles.printMeta}>Считаем разрешение…</span>
          )}
        </p>
        {url && (
          <AdminButton variant="secondary" small external href={url}>
            <Icon name="arrowDown" size={16} />
            Открыть файл
          </AdminButton>
        )}
      </div>
    </li>
  );
};

/** Сведения о файле заявки конструктора: самого файла в базе нет, только имя, размеры и разрешение. */
const StoredFile: React.FC<{ file: IAdminOrderFile }> = ({ file }) => {
  const level = file.dpi ? dpiLevel(file.dpi) : null;
  const pixels = file.widthPx && file.heightPx ? `${file.widthPx} × ${file.heightPx} px` : "";
  const centimeters = file.widthCm && file.heightCm ? `${file.widthCm} × ${file.heightCm} см` : "";
  return (
    <li className={styles.print}>
      <div className={styles.printInfo}>
        <p className={styles.printTitle}>{file.title || file.name}</p>
        <p className={styles.printMeta}>
          {[file.side ? sideLabel(file.side) : "", file.name, file.sizeBytes ? formatBytes(file.sizeBytes) : ""]
            .filter(Boolean)
            .join(", ")}
        </p>
        <p className={styles.quality}>
          <span className={styles.printMeta}>
            {[pixels, centimeters, file.dpi ? `картинка клиента при печати — ${file.dpi} dpi` : ""].filter(Boolean).join(", ") ||
              "размер неизвестен"}
          </span>
          <QualityBadge level={level} />
        </p>
      </div>
    </li>
  );
};

const FILES_NOTE = "Файлы — в сделке Битрикса.";

const OrderItem: React.FC<{ item: IAdminOrderItem; files: IAdminOrderFile[] }> = ({ item, files }) => {
  const sizes = orderedSizes(item);
  const prints = item.prints ?? [];
  const sides = (item.sides ?? [])
    .map((side) => [sideLabel(side.side), side.format, side.wCm && side.hCm ? `${side.wCm} × ${side.hCm} см` : ""].filter(Boolean).join(" "))
    .join(", ");
  return (
    <li className={styles.item}>
      <div className={styles.itemHead}>
        {item.image_url && (
          // eslint-disable-next-line @next/next/no-img-element -- фото изделия с API
          <img className={styles.itemThumb} src={item.image_url} alt="" loading="lazy" />
        )}
        <div className={styles.itemText}>
          <p className={styles.itemName}>{item.name}</p>
          <p className={styles.itemMeta}>
            {[item.color, sizes, item.qtyAll ? `${item.qtyAll} шт.` : ""].filter(Boolean).join(", ")}
          </p>
          {item.method && <p className={styles.itemMeta}>Метод: {item.method.toUpperCase()}</p>}
          {sides && <p className={styles.itemMeta}>Стороны: {sides}</p>}
          {Boolean(item.printPrice) && (
            <p className={styles.itemMeta}>Печать: {formatRub(item.printPrice ?? 0)}</p>
          )}
        </div>
        {item.item_price !== undefined && <p className={styles.itemPrice}>{formatRub(item.item_price)}</p>}
      </div>
      {(item.lines?.length ?? 0) > 1 && (
        <ul className={styles.prints}>
          {item.lines?.map((line, index) => (
            <li key={index} className={styles.printMeta}>
              {line.color}: {line.sizes.map((size) => `${size.name} × ${size.qty}`).join(", ")}
            </li>
          ))}
        </ul>
      )}
      {prints.length > 0 && (
        <ul className={styles.prints}>
          {prints.map((print, index) => (
            <PrintFile key={`${print.file}-${index}`} item={item} print={print} index={index} />
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul className={styles.prints}>
          {files.map((file, index) => (
            <StoredFile key={`${file.name}-${index}`} file={file} />
          ))}
        </ul>
      )}
    </li>
  );
};

const deliveryText = (order: IAdminOrder): string => {
  if (order.imported) return "не\u00a0сохранилось";
  if (!order.isShipping) return "Самовывоз из студии";
  if (order.anonymizedAt) return "Доставка";
  if (order.shipping_address) return `Доставка, ${order.shipping_address}`;
  const target = order.shipping_point?.location?.address_full || order.shipping_point?.name;
  return ["Доставка СДЭК", order.shipping_city?.city, target].filter(Boolean).join(", ");
};

const promocodeText = (order: IAdminOrder): string => {
  const name = order.promocode?.name;
  if (!name) return "нет";
  if (order.promocode?.mechanic === "freeShipping") return `${name}, бесплатная доставка`;
  const ratio = order.promocode?.discount_ratio;
  return ratio && ratio < 1 ? `${name}, −${Math.round((1 - ratio) * 100)} %` : name;
};

const AdminOrderCard: React.FC<{ order: IAdminOrder }> = ({ order }) => {
  const [setTestFlag, { isLoading, error }] = useSetOrderTestFlagMutation();
  const [forget, { isLoading: isForgetting, error: forgetError }] = useForgetOrderCustomerMutation();

  const toggleTest = async () => {
    try {
      await setTestFlag({ id: order._id, isTest: !order.isTest }).unwrap();
    } catch {
      /* ошибка — в состоянии запроса */
    }
  };

  const forgetHandler = async () => {
    if (
      !window.confirm(
        "Удалить данные клиента (имя, телефон, почту, адрес, комментарий) из заявки? Это нельзя отменить. Заявка, суммы и позиции останутся."
      )
    )
      return;
    try {
      await forget(order._id).unwrap();
    } catch {
      /* ошибка — в состоянии запроса */
    }
  };

  const hasDiscount = order.discounted_price != null && order.discounted_price < order.total_price;
  const isConstructor = order.source === "constructor";
  const files = order.print_files ?? [];
  const itemFiles = (index: number) => files.filter((file) => file.item === index);
  const commonFiles = files.filter((file) => file.item === undefined);

  return (
    <div className={styles.page}>
      <AdminHead
        back={back}
        title={order.order_number ? `Заявка ${order.order_number}` : `Заявка № ${order._id.slice(-6).toUpperCase()}`}
        lead={
          <>
            {formatDateTime(order.createdAt)} <AdminBadge tone="off">{SOURCE_LABEL[order.source ?? "cart"]}</AdminBadge>{" "}
            {order.isTest && <AdminBadge tone="off">Тестовая</AdminBadge>}
          </>
        }
        actions={
          <>
            <AdminButton variant="secondary" disabled={isLoading} onClick={toggleTest}>
              {isLoading ? "Сохраняем…" : order.isTest ? "Снять пометку" : "Пометить тестовой"}
            </AdminButton>
            {!order.anonymizedAt && !order.imported && (
              <AdminButton variant="danger" disabled={isForgetting} onClick={forgetHandler}>
                {isForgetting ? "Удаляем…" : "Удалить данные клиента"}
              </AdminButton>
            )}
          </>
        }
      />

      {error && <AdminNotice tone="error">{getErrorMessage(error)}</AdminNotice>}
      {forgetError && <AdminNotice tone="error">{getErrorMessage(forgetError)}</AdminNotice>}
      {order.imported && (
        <AdminNotice tone="info">
          Заявка перенесена из&nbsp;журнала сайта: здесь только номер, дата, изделие, количество и&nbsp;сумма. Контакты
          клиента, размеры и&nbsp;способ получения не&nbsp;сохранились: сайт хранит их&nbsp;только до&nbsp;передачи в&nbsp;Битрикс,
          а&nbsp;сделки с&nbsp;этим номером там уже нет.
        </AdminNotice>
      )}

      {!order.imported && <AdminSection title="Клиент">
        {order.anonymizedAt ? (
          <AdminNotice tone="info">Данные удалены {formatDay(order.anonymizedAt)}.</AdminNotice>
        ) : (
          <AdminFacts
            items={[
              { label: "Имя", value: order.owner_name || "не указано" },
              {
                label: "Телефон",
                value: order.owner_phone ? (
                  <a className={styles.link} href={phoneHref(order.owner_phone)}>
                    {formatPhone(order.owner_phone)}
                  </a>
                ) : (
                  "не указан"
                ),
              },
              {
                label: "Почта",
                value: order.owner_email ? (
                  <a className={styles.link} href={`mailto:${order.owner_email}`}>
                    {order.owner_email}
                  </a>
                ) : (
                  "не указана"
                ),
              },
              ...(order.owner_telegram ? [{ label: "Telegram", value: order.owner_telegram }] : []),
              ...(order.comment ? [{ label: "Комментарий", value: order.comment }] : []),
            ]}
          />
        )}
      </AdminSection>}

      <AdminSection title="Получение и оплата">
        <AdminFacts
          items={[
            { label: "Получение", value: deliveryText(order) },
            ...(order.isShipping && !isConstructor ? [{ label: "Доставка", value: order.shipping_price === null ? "СДЭК не\u00a0посчитал, рассчитать вручную" : formatRub(order.shipping_price ?? 0) }] : []),
            { label: "Промокод", value: promocodeText(order) },
            ...(order.imported ? [] : [{ label: "Сумма без скидки", value: formatRub(order.total_price) }]),
            { label: hasDiscount ? "Сумма со скидкой" : "Сумма по расчёту сайта", value: formatRub(orderSum(order)) },
          ]}
        />
      </AdminSection>

      <AdminSection
        title="Позиции"
        note={`Всего позиций: ${order.order_details.length}${isConstructor ? `. ${FILES_NOTE}` : ""}`}
      >
        <ul className={styles.items}>
          {order.order_details.map((item, index) => (
            <OrderItem key={index} item={item} files={itemFiles(index)} />
          ))}
        </ul>
      </AdminSection>

      {commonFiles.length > 0 && (
        <AdminSection title="Общие файлы" note={FILES_NOTE}>
          <ul className={styles.prints}>
            {commonFiles.map((file, index) => (
              <StoredFile key={`${file.name}-${index}`} file={file} />
            ))}
          </ul>
        </AdminSection>
      )}
    </div>
  );
};

export default AdminOrderCard;
