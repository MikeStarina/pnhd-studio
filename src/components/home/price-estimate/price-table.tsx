"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Icon } from "@/features/constructor/ui/icons";
import BrandMark from "../../site/brand-mark/brand-mark";
import PriceStage, { type Fabric } from "./price-stage";
import CountUp from "./count-up";
import { DTF_METER } from "@/features/constructor/config/pricing";
import { priceMethods, tierLabel, type PriceFormat } from "./prices";
import styles from "./price-table.module.css";

const rub = (value: number) => `${value.toLocaleString("ru-RU")} ₽`;
const cm = (value: number) => value.toLocaleString("ru-RU");

const fabrics: { id: Fabric; name: string }[] = [
  { id: "white", name: "Белая" },
  { id: "colored", name: "Цветная" },
];

/** Формат, который показан на футболке, пока ничего не выбрано */
const DEFAULT_FORMAT = "A4";

/** Цены метра плёнки по длине заказа одной фразой: первая ступень «за метр до 20 м», дальше «— до 50 м», «— от 50 м» */
const meterSteps = DTF_METER.steps
  .map((step, i) =>
    i === 0
      ? `${rub(step.price)} за\u00a0метр до\u00a0${step.upTo}\u00a0м`
      : `${rub(step.price)}\u00a0— ${Number.isFinite(step.upTo) ? `до\u00a0${step.upTo}` : `от\u00a0${DTF_METER.steps[i - 1].upTo}`}\u00a0м`,
  )
  .join(", ");

/** initialSlug — slug метода, на вкладке которого открыть блок; без него или с чужим slug — первая вкладка */
const PriceTable: React.FC<{ initialSlug?: string }> = ({ initialSlug }) => {
  const [methodId, setMethodId] = useState(
    (priceMethods.find((item) => item.slug === initialSlug) ?? priceMethods[0])
      .id,
  );
  const [fabric, setFabric] = useState<Fabric>("white");
  const [picked, setPicked] = useState(DEFAULT_FORMAT);
  const [hovered, setHovered] = useState<string | null>(null);
  const [tierIndex, setTierIndex] = useState(0);
  const method =
    priceMethods.find((item) => item.id === methodId) ?? priceMethods[0];
  // У флекса ступеней меньше: выбранный тираж сжимается до последней ступени метода
  const tierOf = (tiers: number[]) => Math.min(tierIndex, tiers.length - 1);
  const tier = tierOf(method.tiers);
  const active =
    method.formats.find((format) => format.name === (hovered ?? picked)) ??
    method.formats.find((format) => format.name === DEFAULT_FORMAT) ??
    method.formats[0];
  // У DTG две цены — на белой и на цветной ткани; у остальных методов цвет ткани на цену не влияет
  const priceOf = (tiers: number[], format: PriceFormat) =>
    (fabric === "colored" ? format.colored : format.white)[tierOf(tiers)];

  const onTabKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const index = priceMethods.findIndex((item) => item.id === methodId);
    const next =
      priceMethods[
        (index + (event.key === "ArrowRight" ? 1 : priceMethods.length - 1)) %
          priceMethods.length
      ];
    setMethodId(next.id);
    document.getElementById(`price-tab-${next.id}`)?.focus();
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.bar}>
        <div
          className={styles.tabs}
          role="tablist"
          aria-label="Метод нанесения"
          onKeyDown={onTabKey}
        >
          {priceMethods.map((item) => (
            <button
              key={item.id}
              id={`price-tab-${item.id}`}
              type="button"
              role="tab"
              className={styles.tab}
              aria-selected={item.id === methodId}
              aria-controls={`price-tab-panel-${item.id}`}
              tabIndex={item.id === methodId ? 0 : -1}
              onClick={() => setMethodId(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div className={styles.fabrics} role="group" aria-label="Цвет ткани">
          {fabrics.map((item) => (
            <button
              key={item.id}
              type="button"
              className={styles.fabric}
              data-fabric={item.id}
              aria-pressed={item.id === fabric}
              onClick={() => setFabric(item.id)}
            >
              <span className={styles.swatch} aria-hidden />
              {item.name}
            </button>
          ))}
        </div>
      </div>

      {/* Одна ступень (вышивка) — выбирать нечего: тираж назван в заголовке колонки и в оговорке */}
      {method.tiers.length > 1 && (
        <fieldset className={styles.tiers}>
          <legend className={styles.tiersLegend}>Тираж</legend>
          {method.tiers.map((from, i) => (
            <label key={from} className={styles.tier}>
              <input
                type="radio"
                name="price-tier"
                className={styles.tierInput}
                checked={i === tier}
                onChange={() => setTierIndex(i)}
              />
              {tierLabel(method.tiers, i)}
            </label>
          ))}
        </fieldset>
      )}

      <div className={styles.body}>
        <figure className={styles.figure}>
          <PriceStage format={active} fabric={fabric} />
          <p className={styles.sticker}>
            <BrandMark name="star-8" size={14} />
            На&nbsp;твоей вещи&nbsp;— та&nbsp;же цена
          </p>
          <figcaption className={styles.figcaption}>
            <span>
              <span className={styles.figName}>{active.label}</span>
              <span className={styles.figSize}>
                {active.name === "Mini" ? "до\u00a0" : ""}
                {cm(active.w)}×{cm(active.h)}&nbsp;см
              </span>
            </span>
            <span className={styles.figPrice}>
              <CountUp value={priceOf(method.tiers, active)} format={rub} />
            </span>
          </figcaption>
        </figure>

        <div className={styles.panels}>
          {priceMethods.map((item) => (
            <div
              key={item.id}
              id={`price-tab-panel-${item.id}`}
              className={styles.panel}
              role="tabpanel"
              aria-labelledby={`price-tab-${item.id}`}
              hidden={item.id !== method.id}
            >
              <table
                className={styles.table}
                onMouseLeave={() => setHovered(null)}
              >
                <caption className={styles.caption}>
                  Цены {item.name} при тираже{" "}
                  {tierLabel(item.tiers, tierOf(item.tiers))}: за&nbsp;один
                  принт по&nbsp;формату
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={styles.th}>
                      Формат
                    </th>
                    <th scope="col" className={`${styles.th} ${styles.price}`}>
                      {item.byFabric
                        ? `${fabric === "white" ? "Белая" : "Цветная"} ткань, `
                        : ""}
                      {tierLabel(item.tiers, tierOf(item.tiers))}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {item.formats.map((format) => (
                    <tr
                      key={format.name}
                      className={styles.row}
                      data-active={
                        (item.id === method.id &&
                          format.name === active.name) ||
                        undefined
                      }
                      onMouseEnter={() => setHovered(format.name)}
                      onClick={() => setPicked(format.name)}
                    >
                      <th scope="row" className={styles.format}>
                        <span className={styles.pick}>
                          {format.label}
                          <span className={styles.size}>
                            {format.name === "Mini" ? "до " : ""}
                            {cm(format.w)}×{cm(format.h)}&nbsp;см
                          </span>
                          <button
                            type="button"
                            className={styles.dot}
                            aria-label={`Показать формат ${format.label} на футболке`}
                            aria-pressed={
                              item.id === method.id &&
                              format.name === active.name
                            }
                            onFocus={() => setHovered(format.name)}
                            onBlur={() => setHovered(null)}
                          />
                        </span>
                      </th>
                      <td className={styles.price}>
                        {rub(priceOf(item.tiers, format))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className={styles.foot}>
                <p className={styles.note}>
                  Цена&nbsp;— за&nbsp;один принт на&nbsp;одной стороне вещи.{" "}
                  {item.note ??
                    `Тираж считается по всему заказу, от ${item.tiers[item.tiers.length - 1]} шт — ещё −10 %.`}
                </p>
                {item.id === "dtf" && (
                  <p className={styles.note}>
                    Плёнкой в&nbsp;метрах, без переноса: {meterSteps}. От&nbsp;
                    {DTF_METER.bulkFrom}&nbsp;м&nbsp;— ещё −10&nbsp;%.
                  </p>
                )}
                <div className={styles.links}>
                  <Link href={`/methods/${item.slug}`} className={styles.more}>
                    О&nbsp;методе&nbsp;
                    <Icon name="arrowRight" size="1.25em" stroke={2} />
                  </Link>
                  <Link
                    href="/constructor"
                    className={`${styles.more} ${styles.build}`}
                  >
                    Собрать в&nbsp;конструкторе&nbsp;
                    <Icon name="arrowRight" size="1.25em" stroke={2} />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PriceTable;
