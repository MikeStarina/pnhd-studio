"use client";
import React, { useState } from "react";
import { useSetOrderTestFlagMutation } from "@/api/api";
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
import { IAdminOrder, IAdminOrderItem, IAdminOrderPrint } from "@/app/utils/types";
import {
  dpiLevel,
  formatDateTime,
  formatPhone,
  formatRub,
  orderedSizes,
  orderSum,
  parsePrintSize,
  phoneHref,
  printDpi,
  printPlace,
} from "@/app/utils/admin-orders";
import styles from "./admin-orders.module.css";

const back = { href: "/profile/orders", label: "Заявки" };

const QUALITY = {
  low: { tone: "error", label: "Низкое качество" },
  medium: { tone: "warn", label: "Среднее" },
} as const;

type TImageSize = { width: number; height: number };

/** Файл принта с превью и разрешением при печати: пиксели картинки на дюймы заявленной ширины. */
const PrintFile: React.FC<{ item: IAdminOrderItem; print: IAdminOrderPrint; index: number }> = ({
  item,
  print,
  index,
}) => {
  const [image, setImage] = useState<TImageSize | null>(null);
  const [broken, setBroken] = useState(false);
  const place = printPlace(item, print);
  const size = parsePrintSize(print.size);
  const dpi = image && size ? printDpi(image.width, size.widthCm) : null;
  const level = dpi === null ? null : dpiLevel(dpi);

  return (
    <li className={styles.print}>
      {/* eslint-disable-next-line @next/next/no-img-element -- файл клиента с API, размеры заранее неизвестны */}
      <img
        className={styles.printPreview}
        src={print.file}
        alt={`Превью файла ${print.name}`}
        onLoad={(event) =>
          setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
        }
        onError={() => setBroken(true)}
      />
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
              {level && level !== "ok" && (
                <AdminBadge tone={QUALITY[level].tone}>{QUALITY[level].label}</AdminBadge>
              )}
            </>
          ) : image ? (
            <span className={styles.printMeta}>
              {image.width}&times;{image.height}&nbsp;px, размер печати неизвестен
            </span>
          ) : (
            <span className={styles.printMeta}>Считаем разрешение…</span>
          )}
        </p>
        <AdminButton variant="secondary" small external href={print.file} download={print.name}>
          <Icon name="arrowDown" size={16} />
          Скачать файл
        </AdminButton>
      </div>
    </li>
  );
};

const OrderItem: React.FC<{ item: IAdminOrderItem }> = ({ item }) => {
  const sizes = orderedSizes(item);
  const prints = item.prints ?? [];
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
          {Boolean(item.printPrice) && (
            <p className={styles.itemMeta}>Печать: {formatRub(item.printPrice ?? 0)}</p>
          )}
        </div>
        {item.item_price !== undefined && <p className={styles.itemPrice}>{formatRub(item.item_price)}</p>}
      </div>
      {prints.length > 0 && (
        <ul className={styles.prints}>
          {prints.map((print, index) => (
            <PrintFile key={`${print.file}-${index}`} item={item} print={print} index={index} />
          ))}
        </ul>
      )}
    </li>
  );
};

const deliveryText = (order: IAdminOrder): string => {
  if (!order.isShipping) return "Самовывоз из студии";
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

  const toggleTest = async () => {
    try {
      await setTestFlag({ id: order._id, isTest: !order.isTest }).unwrap();
    } catch {
      /* ошибка — в состоянии запроса */
    }
  };

  const hasDiscount = order.discounted_price != null && order.discounted_price < order.total_price;

  return (
    <div className={styles.page}>
      <AdminHead
        back={back}
        title={`Заявка № ${order._id.slice(-6).toUpperCase()}`}
        lead={
          <>
            {formatDateTime(order.createdAt)}{" "}
            {order.isTest && <AdminBadge tone="off">Тестовая</AdminBadge>}
          </>
        }
        actions={
          <AdminButton variant="secondary" disabled={isLoading} onClick={toggleTest}>
            {isLoading ? "Сохраняем…" : order.isTest ? "Снять пометку" : "Пометить тестовой"}
          </AdminButton>
        }
      />

      {error && <AdminNotice tone="error">{getErrorMessage(error)}</AdminNotice>}

      <AdminSection title="Клиент">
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
            ...(order.comment ? [{ label: "Комментарий", value: order.comment }] : []),
          ]}
        />
      </AdminSection>

      <AdminSection title="Получение и оплата">
        <AdminFacts
          items={[
            { label: "Получение", value: deliveryText(order) },
            ...(order.isShipping ? [{ label: "Доставка", value: formatRub(order.shipping_price ?? 0) }] : []),
            { label: "Промокод", value: promocodeText(order) },
            { label: "Сумма без скидки", value: formatRub(order.total_price) },
            { label: hasDiscount ? "Сумма со скидкой" : "Сумма по расчёту сайта", value: formatRub(orderSum(order)) },
          ]}
        />
      </AdminSection>

      <AdminSection title="Позиции" note={`Всего позиций:\u00A0${order.order_details.length}`}>
        <ul className={styles.items}>
          {order.order_details.map((item, index) => (
            <OrderItem key={index} item={item} />
          ))}
        </ul>
      </AdminSection>
    </div>
  );
};

export default AdminOrderCard;
