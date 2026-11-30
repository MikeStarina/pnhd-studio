'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/features/constructor/ui/icons';
import BrandMark from '../../site/brand-mark/brand-mark';
import PriceStage, { type Fabric } from './price-stage';
import CountUp from './count-up';
import { priceMethods, type PriceMethod } from './prices';
import styles from './price-table.module.css';

const rub = (value: number) => `${value.toLocaleString('ru-RU')} ₽`;
const cm = (value: number) => value.toLocaleString('ru-RU');

const fabrics: { id: Fabric; name: string }[] = [
  { id: 'white', name: 'Белая' },
  { id: 'colored', name: 'Цветная' },
];

/** Формат, который показан на футболке, пока ничего не выбрано */
const DEFAULT_FORMAT = 'А4';

/** initialSlug — slug метода, на вкладке которого открыть блок; без него или с чужим slug — первая вкладка */
const PriceTable: React.FC<{ initialSlug?: string }> = ({ initialSlug }) => {
  const [methodId, setMethodId] = useState((priceMethods.find((item) => item.slug === initialSlug) ?? priceMethods[0]).id);
  const [fabric, setFabric] = useState<Fabric>('white');
  const [picked, setPicked] = useState(DEFAULT_FORMAT);
  const [hovered, setHovered] = useState<string | null>(null);
  const method = priceMethods.find((item) => item.id === methodId) ?? priceMethods[0];
  const active =
    method.formats.find((format) => format.name === (hovered ?? picked)) ??
    method.formats.find((format) => format.name === DEFAULT_FORMAT) ??
    method.formats[0];
  // У DTG две цены — на белой и на цветной ткани; у остальных методов цвет ткани на цену не влияет
  const priceOf = (item: PriceMethod, prices: number[]) =>
    prices[Math.min(item.columns.length > 1 && fabric === 'colored' ? 1 : 0, prices.length - 1)];

  const onTabKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const index = priceMethods.findIndex((item) => item.id === methodId);
    const next = priceMethods[(index + (event.key === 'ArrowRight' ? 1 : priceMethods.length - 1)) % priceMethods.length];
    setMethodId(next.id);
    document.getElementById(`price-tab-${next.id}`)?.focus();
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.bar}>
        <div className={styles.tabs} role="tablist" aria-label="Метод нанесения" onKeyDown={onTabKey}>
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

      <div className={styles.body}>
        <figure className={styles.figure}>
          <PriceStage format={active} fabric={fabric} />
          <p className={styles.sticker}>
            <BrandMark name="star-8" size={14} />
            На&nbsp;твоей вещи&nbsp;— та&nbsp;же цена
          </p>
          <figcaption className={styles.figcaption}>
            <span>
              <span className={styles.figName}>{active.name}</span>
              <span className={styles.figSize}>
                {active.name === 'Мини' ? 'до\u00a0' : ''}
                {cm(active.w)}×{cm(active.h)}&nbsp;см
              </span>
            </span>
            <span className={styles.figPrice}>
              <CountUp value={priceOf(method, active.prices)} format={rub} />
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
              <table className={styles.table} onMouseLeave={() => setHovered(null)}>
                <caption className={styles.caption}>Цены {item.name}: за&nbsp;один принт по&nbsp;формату</caption>
                <thead>
                  <tr>
                    <th scope="col" className={styles.th}>Формат</th>
                    <th scope="col" className={`${styles.th} ${styles.price}`}>
                      {item.columns.length > 1 ? `На\u00a0${fabric === 'white' ? 'белой' : 'цветной'} ткани` : 'Цена'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {item.formats.map((format) => (
                    <tr
                      key={format.name}
                      className={styles.row}
                      data-active={(item.id === method.id && format.name === active.name) || undefined}
                      onMouseEnter={() => setHovered(format.name)}
                      onClick={() => setPicked(format.name)}
                    >
                      <th scope="row" className={styles.format}>
                        <span className={styles.pick}>
                          {format.name}
                          <span className={styles.size}>
                            {format.name === 'Мини' ? 'до ' : ''}
                            {cm(format.w)}×{cm(format.h)}&nbsp;см
                          </span>
                          <button
                            type="button"
                            className={styles.dot}
                            aria-label={`Показать формат ${format.name} на футболке`}
                            aria-pressed={item.id === method.id && format.name === active.name}
                            onFocus={() => setHovered(format.name)}
                            onBlur={() => setHovered(null)}
                          />
                        </span>
                      </th>
                      <td className={styles.price}>{rub(priceOf(item, format.prices))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className={styles.foot}>
                <p className={styles.note}>
                  Цена&nbsp;— за&nbsp;один принт на&nbsp;одной стороне вещи.{' '}
                  {item.note ?? 'Скидки на\u00a0тираж от\u00a010\u00a0штук\u00a0— у\u00a0менеджера'}
                </p>
                <div className={styles.links}>
                  <Link href={`/methods/${item.slug}`} className={styles.more}>
                    О&nbsp;методе&nbsp;<Icon name="arrowRight" size="1.25em" stroke={2} />
                  </Link>
                  <Link href="/constructor" className={`${styles.more} ${styles.build}`}>
                    Собрать в&nbsp;конструкторе&nbsp;<Icon name="arrowRight" size="1.25em" stroke={2} />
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
