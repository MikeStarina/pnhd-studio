'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { EASE, EASE_OUT_SOFT, motionSeconds } from '@/styles/motion';
import { sizeChartFor } from '@/components/catalog/size-charts';
import { track } from '../analytics/events';
import { LEAD_TIME, type LeadTime } from '../config/lead-time';
import { METHOD_INFO } from '../config/pricing';
import { PROMO_TEXT } from '../config/promo';
import { STOCK_HINTS } from '../config/stock';
import type { calcPrice } from '../model/pricing';
import { selectGarment, selectSizes, useConstructor, variantQty } from '../model/store';
import { isSleeve, sideMethod, SIDE_LABEL, type GarmentVariant, type PrintMethod } from '../model/types';
import { Icon } from './icons';
import s from './constructor.module.css';
import o from './order.module.css';

type Price = ReturnType<typeof calcPrice>;
/** Взрослая буквенная шкала: у шоппера, кепки (ONE SIZE) и детских моделей таблицы размеров нет. */
const LETTER_SIZE = /^X*[SML]$/;
const rub = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;
const sizeList = (sizes: Array<[string, number]>) => sizes.map(([k, n]) => `${k}×${n}`).join(', ');
/** 1 цвет, 2 цвета, 5 цветов. */
const colorsWord = (n: number) => {
  const d = n % 10, h = n % 100;
  return `${n} ${d === 1 && h !== 11 ? 'цвет' : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'цвета' : 'цветов'}`;
};

/** 2 модели, 5 моделей. */
const modelsWord = (n: number) => {
  const d = n % 10, h = n % 100;
  return `${n}\u00a0${d === 1 && h !== 11 ? 'модель' : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'модели' : 'моделей'}`;
};

/** Мягкая подпись об остатке: нужно больше, чем есть (в том числе при нуле) — остальное под заказ. null — остаток известен и хватает. */
function stockHint(stock: number | undefined, want: number): string | null {
  if (!STOCK_HINTS || stock === undefined || want <= stock) return null;
  return stock <= 0 ? 'нет в\u00a0наличии\u00a0— под\u00a0заказ' : `в\u00a0наличии ${stock}\u00a0— остальное под\u00a0заказ`;
}

/** Появление и уход по высоте с прозрачностью — для блока «В заявке» и его строк. Токены движения сайта. */
const grow = {
  initial: { height: 0, opacity: 0 },
  animate: {
    height: 'auto', opacity: 1,
    transition: { height: { duration: motionSeconds('--duration-slow'), ease: EASE_OUT_SOFT }, opacity: { duration: motionSeconds('--duration'), ease: EASE } },
  },
  exit: {
    height: 0, opacity: 0,
    transition: { height: { duration: motionSeconds('--duration-exit'), ease: EASE }, opacity: { duration: motionSeconds('--duration') / 2, ease: EASE } },
  },
};

/** «DTG — прямая печать» → «DTG» и «прямая печать». */
const splitTitle = (t: string) => {
  const [a, ...b] = t.split(/\s+[—–-]\s+/);
  return [a, b.join(' — ')] as const;
};
/** «10-12 лет 128-134 см» → «10-12 лет» крупно и «128-134 см» мелко; обычные размеры остаются как есть. */
const splitSize = (size: string) => {
  const m = size.match(/^(\S+ (?:лет|года?))\s+(.+)$/);
  return m ? ([m[1], m[2]] as const) : ([size, ''] as const);
};

/** Набранное по цветам: строка на цвет (размеры, штуки, сумма), нажатие открывает цвет, крестик убирает. Строки въезжают по высоте. */
function CartLines({ variant, price }: { variant: GarmentVariant | null; price: Price | null }) {
  const { clearSizes, selectVariant } = useConstructor.getState();
  const lines = price?.lines ?? [];
  return (
    <>
      <AnimatePresence initial={false}>
        {lines.map((l) => (
          <motion.div key={l.productId} className={o.lineWrap} {...grow}>
            <div className={l.productId === variant?.productId ? o.lineActive : o.line}>
              <button type="button" className={o.lineMain} onClick={() => selectVariant(l.productId)}
                aria-label={`${l.color}: ${sizeList(l.sizes)}`}>
                <i style={{ background: l.hex }} />
                <span className={o.lineName}>{l.color}<small>{sizeList(l.sizes)}</small></span>
                <span className={o.lineSum}>{l.qty}&nbsp;шт<small>{rub(l.total)}</small></span>
              </button>
              <button type="button" className={o.lineDel} aria-label={`Убрать ${l.color} из\u00a0заявки`} title="Убрать из&nbsp;заявки"
                onClick={() => { clearSizes(l.productId); track('color_remove'); }}>
                <Icon name="close" size={14} />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {lines.length > 1 && (
          <motion.p key="total" className={o.total} {...grow}>Итого: <b>{price!.qty}&nbsp;шт</b></motion.p>
        )}
      </AnimatePresence>
    </>
  );
}

/** Выбор метода печати. На компьютере — в правой колонке над ценой, на телефоне — в шаге «Принт», где его видно сразу. */
export function MethodPicker() {
  const orderMethod = useConstructor((st) => st.method);
  const side = useConstructor((st) => st.side);
  const { setMethod } = useConstructor.getState();
  // Открыт рукав — показываем его метод: всегда DTF, DTG не нажать. Выбор заказа для переда и спины не трогаем.
  const onSleeve = isSleeve(side);
  const method = sideMethod(orderMethod, side);
  return (
    <>
      <h3 className={s.h}>Нанесение</h3>
      <div className={o.seg} role="radiogroup" aria-label="Метод печати">
        {(Object.keys(METHOD_INFO) as PrintMethod[]).map((m) => {
          const [name, sub] = splitTitle(METHOD_INFO[m].title);
          const off = onSleeve && m !== 'dtf';
          return (
            <button
              key={m} type="button" role="radio" aria-checked={method === m} disabled={off}
              className={method === m ? o.segBtnActive : o.segBtn} onClick={() => setMethod(m)}
            >
              {name}
              {off ? <small>пока недоступно на&nbsp;рукавах</small> : sub && <small>{sub}</small>}
            </button>
          );
        })}
      </div>
      <div className={o.card}><p>{METHOD_INFO[method].hint}</p></div>
    </>
  );
}

/**
 * Размеры с количеством и набранное по цветам. На компьютере — в левой колонке под изделием (всё про вещь — в одном месте),
 * на телефоне — в окне заказа.
 */
export function SizesPanel({ variant, price, onSizeChart, card, need = 0 }: {
  variant: GarmentVariant | null;
  price: Price | null;
  onSizeChart: () => void;
  /** Компьютер: размеры — раздел карточки вещи. Подпись — как у строк карточки, набранное по цветам — сразу под сеткой. */
  card?: boolean;
  /** Звали к размерам, а их нет: подсказка и подсвеченные «+». Новое значение заново проигрывает подсказку. */
  need?: number;
}) {
  const sizes = useConstructor(selectSizes);
  const quantities = useConstructor((st) => st.quantities);
  const garments = useConstructor((st) => st.garments);
  const garment = useConstructor(selectGarment);
  const { incSize, setSizeQty, copySizes, selectGarment: openGarment } = useConstructor.getState();

  const lines = price?.lines ?? [];
  const curQty = price?.current?.qty ?? 0;
  // Цвет пока пустой, а другие набраны — предлагаем взять их размеры (только те, что есть у этого цвета).
  const copyFrom = curQty ? [] : lines.filter((l) => l.productId !== variant?.productId && l.sizes.some(([k]) => variant?.sizes.includes(k)));
  // Набранное у других моделей «В корзину» кладёт вместе с открытой — каждую модель своей позицией.
  const elsewhere = garments
    .filter((g) => g.id !== garment?.id)
    .map((g) => ({ g, qty: g.variants.reduce((n, v) => n + variantQty(quantities, v), 0) }))
    .filter((x) => x.qty > 0);

  return (
    <>
      <div className={o.subRow}>
        <h2 className={card ? o.cardLabel : s.h} style={{ margin: 0 }}>Размеры</h2>
        {garment && variant?.sizes.some((size) => LETTER_SIZE.test(size)) && (
          sizeChartFor(garment) ? (
            <button type="button" className={o.chartLink} aria-haspopup="dialog" onClick={onSizeChart}>
              <Icon name="ruler" size={16} />Подобрать размер
            </button>
          ) : (
            // Своей таблицы у модели нет — как в карточке товара, ведём на общую страницу размеров
            <Link href="/size_chart" className={o.chartLink} target="_blank">
              <Icon name="ruler" size={16} />Подобрать размер
              <span className="visually-hidden"> (откроется в&nbsp;новой вкладке)</span>
            </Link>
          )
        )}
      </div>
      {variant && garment && garment.variants.length > 1 && (
        <p className={o.forColor}><i style={{ background: variant.hex }} />Для&nbsp;цвета «{variant.colorName}»</p>
      )}
      {need > 0 && !curQty && <p key={need} className={o.need} role="status">Выбери размер: нажми&nbsp;«+»</p>}
      {copyFrom.length > 0 && (
        <div className={o.copy}>
          <span className={o.note}>Те&nbsp;же размеры, что&nbsp;у:</span>
          {copyFrom.slice(0, 3).map((l) => (
            <button key={l.productId} type="button" className={o.copyBtn} title={sizeList(l.sizes)}
              onClick={() => { copySizes(l.productId); track('sizes_copy'); }}>
              <i style={{ background: l.hex }} />{l.color}<small>{sizeList(l.sizes)}</small>
            </button>
          ))}
        </div>
      )}
      {/* Детские размеры с ростом («10-12 лет 128-134 см») длинные: в узкой колонке — по одному в ряд */}
      <div
        className={o.sizes} data-long={variant?.sizes.some((z) => splitSize(z)[1]) ? '' : undefined}
        data-need={need > 0 && !curQty ? '' : undefined}
      >
        {variant?.sizes.map((size) => {
          const q = sizes[size] ?? 0;
          const [main, sub] = splitSize(size);
          const hint = stockHint(variant.stock?.[size], q);
          return (
            <div key={size} className={q ? o.sizeActive : o.size}>
              <span className={o.sizeName}>{main}{sub && <small>{sub}</small>}{hint && <small className={o.stockHint}>{hint}</small>}</span>
              <div className={o.step}>
                <button type="button" aria-label={`Меньше ${size}`} onClick={() => incSize(size, -1)} disabled={!q}><Icon name="minus" size={16} /></button>
                <input
                  type="number" min={0} inputMode="numeric" value={q} aria-label={`Количество ${size}`}
                  onChange={(e) => { setSizeQty(size, Number(e.target.value) || 0); track('size_set'); }}
                />
                <button type="button" aria-label={`Больше ${size}`} onClick={() => { incSize(size, 1); track('size_set'); }}><Icon name="plus" size={16} /></button>
              </div>
            </div>
          );
        })}
      </div>
      {card ? <div><CartLines variant={variant} price={price} /></div> : (
        <AnimatePresence initial={false}>
          {lines.length > 0 && (
            <motion.div key="cart" className={o.cartWrap} {...grow}>
              <div className={o.cart}>
                <p className={o.cartHead}>В&nbsp;заявке{lines.length > 1 && `: ${colorsWord(lines.length)}`}</p>
                <CartLines variant={variant} price={price} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
      {/* Набранное у других моделей: «В корзину» кладёт их вместе с открытой, каждую своей позицией */}
      <AnimatePresence initial={false}>
        {elsewhere.length > 0 && (
          <motion.div key="elsewhere" className={o.cartWrap} {...grow}>
            <div className={o.cart}>
              <p className={card ? o.cardLabel : o.cartHead}>Ещё в&nbsp;заявке</p>
              <AnimatePresence initial={false}>
                {elsewhere.map(({ g, qty }) => (
                  <motion.div key={g.id} className={o.lineWrap} {...grow}>
                    <div className={o.line}>
                      <button type="button" className={o.lineMain} onClick={() => openGarment(g.id)} aria-label={`Открыть ${g.name}: ${qty}\u00a0шт`}>
                        <span className={o.lineName}>{g.name}<small>тоже уйдёт в&nbsp;корзину</small></span>
                        <span className={o.lineSum}>{qty}&nbsp;шт</span>
                        <Icon name="chevronRight" size={16} />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** Разбивка цены за штуку: изделие, печать по сторонам, скидка за тираж. */
export function PriceCard({ price }: { price: Price | null }) {
  const lines = price?.lines ?? [];
  const mixed = new Set(price?.current?.sides.map((x) => x.method)).size > 1;
  // У разных сторон тираж бывает разным: принт на груди есть и у других вещей, а спина — своя.
  const tiers = [...new Set(price?.current?.sides.map((x) => x.tierFrom))];
  return (
    <>
      {price?.current && price.current.sides.length > 0 && (
        <div className={o.card}>
          {lines.length > 1 && <div className={`${o.row} ${o.plain}`}><span className={o.note}>Цена за&nbsp;шт, {price.current.color}</span></div>}
          <div className={o.row}>
            <span>Изделие{price.current.garment < price.current.garmentFull && <span className={o.promo}>{PROMO_TEXT.badge}</span>}</span>
            <span>
              {price.current.garment < price.current.garmentFull && <s className={o.old}>{rub(price.current.garmentFull)}</s>}
              {rub(price.current.garment)}
            </span>
          </div>
          {price.current.sides.map((x) => (
            <div key={x.side} className={o.row}>
              <span>
                Печать: {SIDE_LABEL[x.side].toLowerCase()}, {x.format}{mixed && `, ${x.method.toUpperCase()}`}
                {x.oversize && <span className={o.note}> (крупнее формата&nbsp;— уточнит менеджер)</span>}
                {tiers.length > 1 && x.tierFrom > 1 && <span className={o.note}>, тираж от&nbsp;{x.tierFrom}&nbsp;шт</span>}
              </span>
              <span>{rub(x.price)}</span>
            </div>
          ))}
          {tiers.length === 1 && tiers[0] > 1 && <div className={`${o.row} ${o.plain}`}><span className={o.note}>Цена печати за&nbsp;тираж от {tiers[0]}&nbsp;шт</span></div>}
          {price.next && (
            <div className={o.badge}>
              <Icon name="discount" size={16} />От {price.next.qty}&nbsp;шт&nbsp;дешевле&nbsp;— {rub(price.next.perItem)} за&nbsp;шт
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** Плавный пересчёт числа (~0,4 с, ease-out); при reduced-motion — сразу. */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const cur = useRef(value);
  useEffect(() => {
    const from = cur.current;
    if (from === value) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cur.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 400);
      const v = Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3)));
      cur.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{rub(shown)}</>;
}

/** Срок изготовления над итогом: виден без прокрутки, меняется вместе с количеством. */
export function LeadTimeNote({ value }: { value: LeadTime }) {
  const { title, note } = LEAD_TIME[value];
  return (
    <div className={o.lead} role="status">
      <Icon name="clock" size={18} />
      <p><b>{title}</b><span>{note}</span></p>
    </div>
  );
}

export function OrderFooter({ price, more, hasDesign, blocked = false, onAddToCart, adding = false, addLabel = 'В\u00a0корзину', stepLabel }: {
  price: Price | null;
  /** Набранное у других моделей: уходит в корзину вместе с открытой, итог — общий. */
  more?: { models: number; qty: number; total: number };
  hasDesign: boolean;
  /** Принт выходит за зону печати (zone) или больше самого крупного листа (size): кнопка ведёт к проблеме. */
  blocked?: false | 'zone' | 'size';
  /** Главная кнопка кладёт изделие в корзину; заявку оформляют уже в корзине. */
  onAddToCart: () => void;
  /** Холст снимает превью для корзины. */
  adding?: boolean;
  addLabel?: string;
  /** Кнопка ведёт на шаг, а не к заявке (телефон: «Изделие» → «Принт»). */
  stepLabel?: string;
}) {
  const one = price?.lines.length === 1 ? price.lines[0] : null;
  const label = stepLabel ?? (!hasDesign ? 'Добавить принт' : blocked === 'zone' ? 'Принт вне зоны' : blocked === 'size' ? 'Принт слишком большой' : !price?.qty ? 'Выбрать размеры'
    : adding ? 'Сохраняем…' : addLabel);
  return (
    <footer className={`${s.footer} ${o.footer}`}>
      <div className={o.footerPrice}>
        <div className={o.sum} data-testid="constructor-total">{price ? <CountUp value={price.qty ? price.total + (more?.total ?? 0) : price.current?.perItem ?? 0} /> : '—'}</div>
        {price?.qty && more ? (
          <p className={o.sub2}>{price.qty + more.qty}&nbsp;шт, {modelsWord(more.models + 1)}</p>
        ) : price?.qty ? (
          <p className={o.sub2}>{one ? `${one.qty}\u00a0шт по\u00a0${rub(one.perItem)}` : `${price.qty}\u00a0шт, ${colorsWord(price.lines.length)}`}</p>
        ) : price?.current ? (
          <p className={o.sub2}>за&nbsp;1&nbsp;шт</p>
        ) : null}
      </div>
      {/* Кнопка всегда активна: до заявки она ведёт к следующему шагу (на телефоне это единственный путь вперёд) */}
      {/* Фокус — на кнопку и при нажатии мышью: Safari сам его не ставит, а окну «Добавлено» нужно, куда его вернуть */}
      <button type="button" className={o.button} onClick={(e) => { e.currentTarget.focus(); onAddToCart(); }} aria-busy={adding || undefined}>
        {label}
      </button>
    </footer>
  );
}
