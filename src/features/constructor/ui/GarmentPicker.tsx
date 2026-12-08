'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { EASE, EASE_OUT_SOFT, motionSeconds } from '@/styles/motion';
import { track } from '../analytics/events';
import type { Garment, GarmentType } from '../model/types';
import { SHAPES } from '../config/garment-shapes';
import { promoPrice } from '../config/promo';
import { Icon } from './icons';
import c from './garment.module.css';

const TYPE_LABEL: Record<GarmentType, string> = {
  tshirt: 'Футболки', longsleeve: 'Лонгсливы', sweatshirt: 'Свитшоты', hoodie: 'Худи', totebag: 'Шопперы', cap: 'Кепки',
};

export const GarmentIcon = ({ type, size = 28 }: { type: GarmentType; size?: number }) => <Icon name={type} size={size} />;

/** «Футболка OVERSIZE» → «OVERSIZE»: тип уже выбран выше, повторять его в каждой строке незачем. */
const modelLabel = (g: Garment) => g.name.split(/\s+/).slice(1).join(' ') || g.name;
/** Цена в выборе изделия: на время акции — со скидкой, рядом зачёркнутая цена без неё */
function PriceTag({ type, price, from }: { type: GarmentType; price: number; from: boolean }) {
  const now = promoPrice(price, type);
  return (
    <span className={c.price}>
      {from && 'от '}
      {now < price && <s className={c.old}>{rub(price)}</s>}
      {rub(now)}
    </span>
  );
}

/**
 * Перелёт выбора в карточку: у пункта списка и у значения в строке карточки — общий layoutId. Список сворачивается,
 * а выбранный пункт перелетает в свою строку; раскрыли строку — значение возвращается в список.
 */
const fly = { layout: { duration: motionSeconds('--duration-slow'), ease: EASE_OUT_SOFT } };

/** Миниатюра типа: мокап первой модели; без мокапа (кепка) — линейная иконка. */
function TypeThumb({ garment, flyId }: { garment: Garment; flyId?: string }) {
  const src = garment.shapeId ? SHAPES[garment.shapeId].images.front : null;
  return (
    <motion.span className={c.thumb} layoutId={flyId} transition={fly}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" draggable={false} />
      ) : (
        <GarmentIcon type={garment.type} />
      )}
    </motion.span>
  );
}

const rub = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;

/**
 * Ступень выбора: строка-сводка («Изделие · Худи») и список под ней. Выбор любого пункта, в том числе уже отмеченного,
 * сворачивает список в строку; нажатие на строку раскрывает его снова. Список уезжает по высоте и гаснет — колонка
 * не прыгает, и видно, куда делся выбор.
 */
function Step({ id, label, changeLabel, value, valueId, meta, thumb, open, locked, onToggle, children }: {
  id: string;
  label: string;
  /** layoutId значения: им оно перелетает из списка в строку. */
  valueId?: string;
  /** Имя строки для экранного диктора: «Изменить модель: FREEFIT». */
  changeLabel: string;
  value: string;
  meta?: ReactNode;
  thumb?: ReactNode;
  open: boolean;
  /** Список не сворачивается (модели на телефоне): строка — просто подпись, не кнопка. */
  locked?: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const head = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // Нажатый пункт уходит вместе со списком: фокус переходит на строку, а не теряется.
  useEffect(() => {
    if (!open && body.current?.contains(document.activeElement)) head.current?.focus();
  }, [open]);
  return (
    <div className={c.step} data-open={open ? '' : undefined}>
      {locked ? (
        <div className={c.stepHead} aria-hidden><span className={c.stepText}><span className={c.stepLabel}>{label}</span></span></div>
      ) : (
        <button
          ref={head} type="button" className={c.stepHead} aria-expanded={open} aria-controls={id} aria-label={`${changeLabel}: ${value}`}
          onClick={onToggle}
        >
          {!open && thumb}
          <span className={c.stepText}>
            <span className={c.stepLabel}>{label}</span>
            {/* Раскрыто — выбор ещё не сделан: строка подсказывает, а отмеченный пункт виден в списке */}
            {open
              ? <span className={c.stepHint}>выбери ниже</span>
              : <motion.span className={c.stepValue} layoutId={valueId} layout="position" transition={fly}>{value}</motion.span>}
          </span>
          {!open && meta}
          <span className={c.stepChevron}><Icon name="chevronDown" size={18} /></span>
        </button>
      )}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            ref={body} id={id} key="body" className={c.stepBody}
            initial={{ height: 0, opacity: 0 }}
            animate={{
              height: 'auto', opacity: 1,
              transition: {
                height: { duration: motionSeconds('--duration-slow'), ease: EASE_OUT_SOFT },
                opacity: { duration: motionSeconds('--duration'), ease: EASE, delay: motionSeconds('--duration') / 4 },
              },
            }}
            exit={{
              height: 0, opacity: 0,
              transition: {
                height: { duration: motionSeconds('--duration-exit'), ease: EASE },
                opacity: { duration: motionSeconds('--duration') / 2, ease: EASE },
              },
            }}
          >
            <div className={c.stepInner}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Левая колонка «Вещь». Компьютер: одна карточка, которая собирается на ходу — строка «Изделие», строка «Модель»
 * (выбор перелетает в них из списка) и раздел «Размеры» с сеткой и набранным по цветам.
 * Телефон: типы — лента карточек, модели — короткая лента без сворачивания, набранное — в шаге «Размеры».
 */
export function GarmentPicker({ garments, garmentId, onSelect, linked, narrow, children }: {
  garments: Garment[];
  garmentId: string | null;
  onSelect: (id: string) => void;
  /** Изделие выбрано по ссылке со страницы товара: обе ступени сразу свёрнуты. */
  linked?: boolean;
  narrow: boolean;
  /** Последний раздел карточки — размеры (только компьютер). */
  children?: ReactNode;
}) {
  // Пока посетитель не выбрал сам, списки раскрыты: видно, из чего выбирать.
  const [typesOpen, setTypesOpen] = useState(true);
  const [modelsOpen, setModelsOpen] = useState(true);
  // Перелёт — только на выбор посетителя: общие layoutId появляются с первого касания или фокуса, до щелчка.
  // Если включить их сразу, сворачивание по ссылке на товар в первом кадре оставляет список в DOM: Motion ждёт перелёта,
  // которого нет.
  const [flying, setFlying] = useState(false);
  useEffect(() => {
    if (!linked) return;
    setTypesOpen(false);
    setModelsOpen(false);
  }, [linked]);
  const current = garments.find((g) => g.id === garmentId);
  const types = [...new Set(garments.map((g) => g.type))];
  const models = garments.filter((g) => g.type === current?.type);
  const pick = (id: string) => { onSelect(id); track('garment_select', { id }); };
  const pickType = (t: GarmentType, firstId: string) => {
    // Новый тип — новые модели: их список раскрывается, пока модель не выбрали.
    if (t !== current?.type) { pick(firstId); setModelsOpen(true); }
    setTypesOpen(false);
  };
  const pickModel = (id: string) => {
    if (id !== garmentId) pick(id);
    setModelsOpen(false);
  };

  if (!garments.length || !current) return null;
  const range = (g: Garment) => Math.max(...g.variants.map((v) => v.price)) > g.basePrice;
  const flyId = (id: string) => (flying && !narrow ? id : undefined);

  return (
    <div className={c.card} onPointerDownCapture={() => setFlying(true)} onFocusCapture={() => setFlying(true)}>
      <Step
        id="garment-types" label="Изделие" changeLabel="Изменить тип изделия" value={TYPE_LABEL[current.type]} valueId={flyId(`type-name-${current.type}`)}
        thumb={<TypeThumb garment={garments.find((g) => g.type === current.type) ?? current} flyId={flyId(`type-thumb-${current.type}`)} />}
        open={typesOpen} onToggle={() => setTypesOpen((o) => !o)}
      >
        <div className={c.types} role="radiogroup" aria-label="Тип изделия">
          {types.map((t) => {
            const ofType = garments.filter((g) => g.type === t);
            const active = t === current.type;
            return (
              <button key={t} type="button" role="radio" aria-checked={active} className={active ? c.typeActive : c.type} onClick={() => pickType(t, ofType[0].id)}>
                <TypeThumb garment={ofType[0]} flyId={flyId(`type-thumb-${t}`)} />
                <span className={c.typeText}>
                  <motion.span className={c.typeName} layoutId={flyId(`type-name-${t}`)} layout="position" transition={fly}>{TYPE_LABEL[t]}</motion.span>
                  <PriceTag type={t} price={Math.min(...ofType.map((g) => g.basePrice))} from />
                </span>
              </button>
            );
          })}
        </div>
      </Step>

      {models.length > 0 && (
        <Step
          id="garment-models" label="Модель" changeLabel="Изменить модель" value={modelLabel(current)} valueId={flyId(`model-name-${current.id}`)}
          meta={<PriceTag type={current.type} price={current.basePrice} from={range(current)} />}
          open={narrow || modelsOpen} locked={narrow} onToggle={() => setModelsOpen((o) => !o)}
        >
          <div className={c.models} role="radiogroup" aria-label="Модель">
            {models.map((g) => {
              const active = g.id === garmentId;
              return (
                <button key={g.id} type="button" role="radio" aria-checked={active} className={active ? c.modelActive : c.model} title={g.name} onClick={() => pickModel(g.id)}>
                  <motion.span className={c.modelName} layoutId={flyId(`model-name-${g.id}`)} layout="position" transition={fly}>{modelLabel(g)}</motion.span>
                  <PriceTag type={g.type} price={g.basePrice} from={range(g)} />
                </button>
              );
            })}
          </div>
        </Step>
      )}

      {children}
    </div>
  );
}
