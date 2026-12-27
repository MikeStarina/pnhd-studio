'use client';
import { useState } from 'react';
import Modal from '@/components/catalog/modal/modal';
import MoreLink from '@/components/home/more-link/more-link';
import { Icon } from '@/features/constructor/ui/icons';
import { TemplateOnGarment, TemplatePreview } from '@/features/constructor/ui/TemplatePreview';
import { TEMPLATE_CATEGORIES, TEMPLATES, type PrintTemplate } from '@/features/constructor/config/templates';
import { TEMPLATES as LEGACY } from '@/features/constructor/config/templates-legacy';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

const ALL = 'Все';
const WHITE = '#ffffff';
/** Ткани в окне шаблона: принт перекрашивается под светлую и тёмную. */
const FABRICS = [{ name: 'Белая', hex: WHITE, light: true }, { name: 'Чёрная', hex: '#1d1d1d', light: false }] as const;
/** Только новые шаблоны: переработки прежних (те же id, что в окне конструктора) здесь не показываем. */
const legacyIds = new Set(LEGACY.map((tpl) => tpl.id));
const SHOWN = TEMPLATES.filter((tpl) => !legacyIds.has(tpl.id));
const CATEGORIES = TEMPLATE_CATEGORIES.filter((c) => SHOWN.some((tpl) => (tpl.categories as string[]).includes(c)));

/** Карточки витрины: шаблоны одной группы — одна карточка с вариантами, остальные — по карточке на шаблон. */
const CARDS = SHOWN.reduce<PrintTemplate[][]>((cards, tpl) => {
  const same = tpl.group && cards.find((c) => c[0]!.group?.id === tpl.group!.id);
  if (same) same.push(tpl);
  else cards.push([tpl]);
  return cards;
}, []);
const cardOf = (id: string) => CARDS.find((c) => c.some((tpl) => tpl.id === id))!;
const titleOf = (variants: PrintTemplate[]) => variants[0]!.group?.title ?? variants[0]!.title;
const keyOf = (variants: PrintTemplate[]) => (variants[0]!.group ? `group:${variants[0]!.group.id}` : `template:${variants[0]!.id}`);
const placeOf = (tpl: PrintTemplate) => (tpl.side === 'back' ? 'На\u00a0спину' : 'На\u00a0грудь');
const plural = new Intl.PluralRules('ru');
const VARIANT_WORD: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'вариант', few: 'варианта' };
const variantsLabel = (n: number) => `${n}\u00a0${VARIANT_WORD[plural.select(n)] ?? 'вариантов'}`;
/** Что человек заменит в конструкторе: у шаблонов без места под фото про фото не говорим. */
const hintOf = (tpl: PrintTemplate) => (tpl.items.some((it) => it.kind === 'photo' || it.kind === 'letters')
  ? 'Фото и\u00a0текст поменяешь в\u00a0конструкторе.' : 'Текст поменяешь в\u00a0конструкторе.');

const DIALOG_TITLE = 'template-dialog-title';

export default function TemplatesGrid() {
  const [category, setCategory] = useState<string>(ALL);
  // Окно держит последний открытый шаблон и после закрытия: уход окна — анимация.
  // opening — номер открытия: каждое открытие начинает окно заново (вариант, ткань, прокрутка).
  const [dialog, setDialog] = useState<{ variants: PrintTemplate[]; index: number; opening: number } | null>(null);
  const [open, setOpen] = useState(false);
  const show = (variants: PrintTemplate[], index = 0) => {
    setDialog((d) => ({ variants, index, opening: (d?.opening ?? 0) + 1 }));
    setOpen(true);
  };
  // В категории у карточки остаются только подходящие варианты.
  const list = category === ALL ? CARDS
    : CARDS.map((c) => c.filter((tpl) => (tpl.categories as string[]).includes(category))).filter((c) => c.length > 0);

  return (
    <>
      <Season
        onOpen={(id) => {
          const card = cardOf(id);
          show(card, card.findIndex((tpl) => tpl.id === id));
        }}
      />
      <div className={styles.chips} role="group" aria-label="Категории шаблонов">
        {[ALL, ...CATEGORIES].map((name) => (
          <button key={name} type="button" className={styles.chip} aria-pressed={category === name} onClick={() => setCategory(name)}>
            {name}
          </button>
        ))}
      </div>
      <ul className={styles.grid}>
        {list.map((variants) => (
          <li key={keyOf(variants)}>
            <button type="button" className={styles.card} onClick={() => show(variants)} aria-haspopup="dialog">
              <span className={styles.stage}>
                <TemplateOnGarment tpl={variants[0]!} hex={WHITE} light close />
              </span>
              <span className={styles.name}>{typograph(titleOf(variants))}</span>
              <span className={styles.meta}>{variants.length > 1 ? variantsLabel(variants.length) : placeOf(variants[0]!)}</span>
            </button>
          </li>
        ))}
      </ul>
      <Modal open={open} onClose={() => setOpen(false)} labelledBy={DIALOG_TITLE}>
        {dialog && <TemplateDialog key={dialog.opening} variants={dialog.variants} index={dialog.index} onClose={() => setOpen(false)} />}
      </Modal>
    </>
  );
}

/** Сезонный блок: семейный новогодний набор — рисунок с именем на грудь и общая надпись на спину. */
function Season({ onOpen }: { onOpen: (id: string) => void }) {
  const badge = SHOWN.find((tpl) => tpl.id === 'ny-deer');
  const back = SHOWN.find((tpl) => tpl.id === 'ny-family-back');
  if (!badge || !back) return null;
  return (
    <section className={styles.season} aria-labelledby="season-title">
      <div className={styles.seasonText}>
        <p className={styles.seasonLabel}>Новый год</p>
        <h2 id="season-title" className={styles.seasonTitle}>{typograph('Набор на всю семью')}</h2>
        <p className={styles.seasonLead}>
          {typograph('Каждому — рисунок с именем на грудь, всем — общая надпись на спину. Все футболки — в одной заявке.')}
        </p>
        <div className={styles.seasonActions}>
          <button type="button" className={styles.seasonButton} onClick={() => onOpen(badge.id)} aria-haspopup="dialog">Рисунок с именем</button>
          <button type="button" className={styles.seasonButton} onClick={() => onOpen(back.id)} aria-haspopup="dialog">Надпись на спину</button>
        </div>
      </div>
      <div className={styles.seasonShirts} aria-hidden="true">
        <TemplateOnGarment tpl={badge} hex={WHITE} light onDark />
        <TemplateOnGarment tpl={back} hex={WHITE} light onDark />
      </div>
    </section>
  );
}

/** Окно шаблона: крупно на футболке, ткань, варианты и переход в конструктор с выбранным вариантом. */
function TemplateDialog({ variants, index: startIndex, onClose }: { variants: PrintTemplate[]; index: number; onClose: () => void }) {
  const [index, setIndex] = useState(startIndex);
  const [fabric, setFabric] = useState<(typeof FABRICS)[number]>(FABRICS[0]);
  const tpl = variants[index]!;
  const title = titleOf(variants);
  return (
    <div className={styles.dialog}>
      <button type="button" className={styles.close} onClick={onClose} aria-label="Закрыть">
        <Icon name="close" size={20} stroke={2} />
      </button>
      <div className={styles.dialogBody}>
        <div className={styles.dialogStage}>
          <TemplateOnGarment close tpl={tpl} hex={fabric.hex} light={fabric.light} label={`${tpl.title} на футболке, ткань ${fabric.name.toLowerCase()}`} />
          <div className={styles.fabrics} role="group" aria-label="Цвет ткани">
            {FABRICS.map((f) => (
              <button
                key={f.name}
                type="button"
                className={styles.fabric}
                style={{ background: f.hex }}
                aria-pressed={f.name === fabric.name}
                aria-label={`Ткань ${f.name.toLowerCase()}`}
                onClick={() => setFabric(f)}
              />
            ))}
          </div>
        </div>
        <div className={styles.dialogInfo}>
          <h2 id={DIALOG_TITLE} className={styles.dialogTitle}>{typograph(title)}</h2>
          <p className={styles.dialogHint}>{placeOf(tpl)}. {hintOf(tpl)}</p>
          {variants.length > 1 && (
            <div className={styles.thumbs} role="group" aria-label="Варианты">
              {variants.map((v, i) => (
                <button key={v.id} type="button" className={styles.thumb} aria-pressed={i === index} onClick={() => setIndex(i)}>
                  <TemplatePreview tpl={v} hex={WHITE} light selected={i === index} />
                  <span className={styles.thumbName}>{typograph(v.group!.variant)}</span>
                </button>
              ))}
            </div>
          )}
          <div className={styles.dialogAction}>
            <MoreLink href={`/constructor?template=${encodeURIComponent(tpl.id)}`} stretch>Открыть в&nbsp;конструкторе</MoreLink>
          </div>
        </div>
      </div>
    </div>
  );
}
