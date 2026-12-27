'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { typograph } from '@/components/site/typograph';
import { track } from '../analytics/events';
import { isLight } from '../canvas/tint';
import { TEMPLATE_PHOTOS, type TemplatePhoto } from '../config/template-photos';
import { TEMPLATE_CATEGORIES, TEMPLATES, type PrintTemplate, type TemplateCategory } from '../config/templates';
import { selectGarment, useConstructor } from '../model/store';
import { placeTemplate, templateSide } from '../model/placeTemplate';
import { Icon } from './icons';
import { TemplatePreview } from './TemplatePreview';
import t from './templates.module.css';
import { useDismiss } from './useDismiss';
import { useFocusTrap } from './useFocusTrap';

/**
 * Карусель «как это выглядит вживую»: первым слайдом — превью принта (нажатие применяет шаблон), дальше фото.
 * Листается свайпом, стрелками и точками; на scroll-snap, без библиотек.
 */
function LiveCarousel({ title, photos, onPick, children }: { title: string; photos: TemplatePhoto[]; onPick: () => void; children: React.ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const count = photos.length + 1;
  const id = useId();

  const go = (i: number) => {
    const el = trackRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(count - 1, i));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: next * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    go(index + (e.key === 'ArrowRight' ? 1 : -1));
  };

  return (
    <div className={t.live} role="group" aria-roledescription="карусель" aria-label={`${title}: как\u00a0это выглядит вживую`} onKeyDown={onKey}>
      <div
        ref={trackRef} className={t.track} id={id} tabIndex={0} aria-label="Слайды"
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        <button type="button" className={t.slide} aria-label={`${title}: применить`} aria-roledescription="слайд" onClick={onPick}>{children}</button>
        {photos.map((p, i) => (
          <div key={p.src} className={t.slide} role="group" aria-roledescription="слайд" aria-label={`Фото ${i + 1} из\u00a0${photos.length}`}>
            <img className={t.photo} src={p.src} alt={p.alt} width={p.width} height={p.height} loading="lazy" decoding="async" draggable={false} />
          </div>
        ))}
      </div>
      <button type="button" className={t.arrow} data-dir="prev" aria-label="Предыдущий слайд" aria-controls={id} disabled={index === 0} onClick={() => go(index - 1)}>
        <Icon name="chevronLeft" size={20} />
      </button>
      <button type="button" className={t.arrow} data-dir="next" aria-label="Следующий слайд" aria-controls={id} disabled={index === count - 1} onClick={() => go(index + 1)}>
        <Icon name="chevronRight" size={20} />
      </button>
      <div className={t.dots}>
        {Array.from({ length: count }, (_, i) => (
          <button key={i} type="button" className={t.dot} data-on={i === index || undefined} aria-label={`Слайд ${i + 1} из\u00a0${count}`} aria-current={i === index || undefined} onClick={() => go(i)} />
        ))}
      </div>
    </div>
  );
}

/** Карточка принта: без фото вживую — одна кнопка с превью, с фото — карусель и отдельная кнопка с названием. */
function PrintCard({ tpl, onPick, children }: { tpl: PrintTemplate; onPick: () => void; children: React.ReactNode }) {
  const photos = TEMPLATE_PHOTOS[tpl.id] ?? [];
  if (!photos.length) {
    return (
      <button type="button" className={t.card} onClick={onPick}>
        {children}
        <span className={t.name}>{typograph(tpl.title)}</span>
      </button>
    );
  }
  return (
    <div className={t.card}>
      <LiveCarousel title={tpl.title} photos={photos} onPick={onPick}>{children}</LiveCarousel>
      <button type="button" className={t.nameBtn} onClick={onPick}>{typograph(tpl.title)}</button>
    </div>
  );
}

/**
 * Готовые принты: лист снизу на телефоне, окно по центру на десктопе.
 * hex — цвет ткани: на нём рисуются превью и по нему выбирается цвет надписей.
 */
export function TemplatePicker({ hex, onClose }: { hex: string; onClose: () => void }) {
  const { leaving, dismiss } = useDismiss();
  const close = () => dismiss(onClose);
  const [category, setCategory] = useState<TemplateCategory | 'Все'>('Все');
  const [pending, setPending] = useState<PrintTemplate | null>(null);
  const garment = useConstructor(selectGarment);
  const side = useConstructor((s) => s.side);
  const layers = useConstructor((s) => s.layers);
  const light = isLight(hex);
  // Подтверждение — первым: при закрытии всего листа последним возвращает фокус лист, на кнопку под ним.
  const confirm = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useFocusTrap(confirm, !!pending, cancel);
  const sheet = useRef<HTMLDivElement>(null);
  useFocusTrap(sheet, true);

  // Esc: закрывает подтверждение, а если его нет — весь лист.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pending) setPending(null); else dismiss(onClose);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pending, dismiss, onClose]);

  const apply = (tpl: PrintTemplate) => {
    if (!garment) return;
    placeTemplate(tpl, garment, light).then((placed) => {
      if (placed) track('template_apply', { id: tpl.id });
    });
    onClose();
  };
  const pick = (tpl: PrintTemplate) => {
    if (!garment) return;
    const target = templateSide(tpl, garment, side);
    if (layers.some((l) => l.side === target)) setPending(tpl); else apply(tpl);
  };

  const list = category === 'Все' ? TEMPLATES : TEMPLATES.filter((x) => x.categories.includes(category));

  return (
    <div className={t.backdrop} data-leaving={leaving || undefined} onClick={close}>
      <div ref={sheet} className={t.sheet} role="dialog" aria-modal="true" aria-label="Готовые принты" onClick={(e) => e.stopPropagation()}>
        <div className={t.head}>
          <h3 className={t.title}>Готовые принты</h3>
          <button type="button" className={t.close} aria-label="Закрыть" onClick={close}>
            <Icon name="close" size={22} />
          </button>
        </div>
        <div className={t.chips} role="tablist" aria-label="Категории">
          {(['Все', ...TEMPLATE_CATEGORIES] as const).map((name) => (
            <button
              key={name} type="button" role="tab" aria-selected={category === name}
              className={t.chip} data-on={category === name || undefined} onClick={() => setCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className={t.scroll}>
          <div className={t.grid}>
            {list.map((tpl) => (
              <PrintCard key={tpl.id} tpl={tpl} onPick={() => pick(tpl)}>
                <TemplatePreview tpl={tpl} hex={hex} light={light} />
              </PrintCard>
            ))}
          </div>
        </div>
        {pending && (
          <div ref={confirm} className={t.confirm} role="alertdialog" aria-modal="true" aria-label="Подтверждение замены">
            <p className={t.confirmText}>{pending.side === 'back' && side !== 'back' ? <>Заменить принт на&nbsp;спине?</> : <>Заменить текущий принт на&nbsp;этой стороне?</>}</p>
            <div className={t.confirmBtns}>
              <button ref={cancel} type="button" className={t.btnGhost} onClick={() => setPending(null)}>Отмена</button>
              <button type="button" className={t.btnMain} onClick={() => apply(pending)}>Заменить</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
