'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FONT_GROUPS, FONTS, fontDef, TEXT_COLORS } from '../config/fonts';
import { ensureFont, onFontLoaded } from '../model/fonts';
import { areaAspect } from '../model/crop';
import { stackRows } from '../model/stackRows';
import { measureText } from '../model/trim';
import { selectGarment, useConstructor } from '../model/store';
import type { TextLayer } from '../model/types';
import { Icon, type IconName } from './icons';
import d from './design.module.css';

const ALIGNS: Array<[TextLayer['align'], string, IconName]> = [
  ['left', 'По\u00a0левому краю', 'alignLeft'], ['center', 'По\u00a0центру', 'alignCenter'], ['right', 'По\u00a0правому краю', 'alignRight'],
];

/** Группы настроек: на телефоне показывается одна, на десктопе — все подряд лентой. */

const fontStyle = (family: string) => ({ fontFamily: `"${family}", Arial, sans-serif` });

interface RangeProps {
  label: string; value: number; shown: string; min: number; max: number; step: number; ariaLabel?: string;
  onChange: (v: number) => void;
}
/** Ползунок: подпись слева, значение справа. */
function Range({ label, value, shown, min, max, step, ariaLabel, onChange }: RangeProps) {
  return (
    <label className={d.range}>
      <span className={d.rangeHead}><span>{label}</span><span className={d.rangeVal}>{shown}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

/** Все настройки выбранного текста: сам текст, шрифт (раскрывающийся список), стиль, форма. */
/** Обводка слоя до включения «Только контур» — по id слоя, на время сессии. */
const outlineBefore = new Map<string, number>();

export function TextPanel({ layer }: { layer: TextLayer }) {
  const { updateLayer, startTyping } = useConstructor.getState();
  const [, tick] = useState(0);
  const [fontsOpen, setFontsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const def = fontDef(layer.fontFamily);
  const stripRef = useRef<HTMLDivElement>(null);

  // Лента шрифтов на телефоне: выбранный шрифт сразу в поле зрения.
  useEffect(() => {
    const strip = stripRef.current;
    const active = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (strip && active) strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (patch: Partial<TextLayer>, mode: 'commit' | 'merge' = 'commit') => updateLayer(layer.id, patch, mode);

  // Превью строк — текст слоя нужным шрифтом, поэтому грузим все шрифты списка (только нужные буквы).
  const sample = layer.text.split('\n')[0].trim().slice(0, 18) || 'Аа Bb';
  useEffect(() => {
    const t = setTimeout(() => FONTS.forEach((f) => ensureFont(f.family, false, false, sample).catch(() => {})), 250);
    return () => clearTimeout(t);
  }, [sample]);
  useEffect(() => onFontLoaded(() => tick((n) => n + 1)), []);

  const fontTicket = useRef(0);
  const pickFont = (family: string) => {
    const fd = fontDef(family);
    // У нового шрифта может не быть жирного/курсива — сбрасываем, чтобы файл печати совпал с выбором.
    const style = { fontFamily: family, bold: layer.bold && !!fd?.bold, italic: layer.italic && !!fd?.italic };
    setFontsOpen(false);
    if (!layer.link) return set(style);
    const link = layer.link;
    const garment = selectGarment(useConstructor.getState());
    if (!garment) return set(style);
    const aspect = areaAspect(garment, layer);
    // Шрифт грузится не сразу: применяем только последний выбранный, иначе медленный прежний перебьёт новый.
    const ticket = ++fontTicket.current;
    // Мерить можно только загруженный шрифт.
    ensureFont(family, style.bold, style.italic, layer.text).catch(() => {}).then(() => {
      if (ticket !== fontTicket.current) return;
      // Строки — уже после загрузки: за это время их могли поправить или откатить.
      const rows = useConstructor.getState().layers.filter((l): l is TextLayer => l.kind === 'text' && l.link === link);
      const patches = restack(rows, style, aspect);
      useConstructor.getState().updateLayers(patches ?? Object.fromEntries(rows.map((l) => [l.id, style])));
    });
  };

  // Поиск шрифта по названию без учёта регистра; один запрос на ленту телефона и список десктопа.
  const q = query.trim().toLowerCase();
  const shownFonts = q ? FONTS.filter((f) => f.family.toLowerCase().includes(q)) : FONTS;
  const search = (cls: string) => (
    <label className={`${d.fontSearch} ${cls}`}>
      <Icon name="search" size={18} />
      <input
        type="search" className={d.fontSearchInput} value={query} placeholder="Найти шрифт" aria-label="Найти шрифт"
        autoComplete="off" enterKeyHint="search" onChange={(e) => setQuery(e.target.value)}
      />
    </label>
  );

  return (
    // Телефон: блоки — части панели надписи (data-part), открытая часть выбирается в строке инструментов
    <div className={d.textBlocks}>
      <div className={`${d.block} ${d.blockFirst}`} data-part="style">
        <div className={d.sub}>Текст</div>
        {/* Сам текст набирают на макете (canvas/TextEditor); здесь — вход в набор с клавиатуры и напоминание. */}
        <button type="button" className={d.textEdit} onClick={() => startTyping(layer.id)}>
          <span className={d.textEditValue}>{layer.text.trim() ? layer.text : 'Введи текст'}</span>
          <span className={d.textEditHint}><Icon name="text" size={18} />Править на&nbsp;макете</span>
        </button>
        <div className={d.seg} role="group" aria-label="Начертание и&nbsp;выравнивание">
          <button
            type="button" className={`${d.segBtn} ${d.compact}`} aria-pressed={layer.bold} disabled={!def?.bold && !layer.bold}
            title={def && !def.bold ? 'У\u00a0этого шрифта нет жирного начертания' : 'Жирный'} aria-label="Жирный"
            onClick={() => set({ bold: !layer.bold })}
          ><Icon name="bold" size={20} /></button>
          <button
            type="button" className={`${d.segBtn} ${d.compact}`} aria-pressed={layer.italic} disabled={!def?.italic && !layer.italic}
            title={def && !def.italic ? 'У\u00a0этого шрифта нет курсива' : 'Курсив'} aria-label="Курсив"
            onClick={() => set({ italic: !layer.italic })}
          ><Icon name="italic" size={20} /></button>
          {ALIGNS.map(([a, label, icon]) => (
            <button
              key={a} type="button" className={`${d.segBtn} ${d.compact}`} aria-pressed={layer.align === a}
              title={label} aria-label={label} onClick={() => set({ align: a })}
            ><Icon name={icon} size={20} /></button>
          ))}
        </div>
      </div>

      <div className={d.block} data-part="font">
        <div className={d.sub}>Шрифт</div>
        {/* Телефон: поле поиска и горизонтальная лента карточек */}
        {search(d.fontSearchMobile)}
        {!shownFonts.length && <p className={`${d.fontNone} ${d.fontNoneMobile}`}>Ничего не&nbsp;найдено</p>}
        <div className={d.fontStrip} ref={stripRef} role="group" aria-label="Шрифт" hidden={!shownFonts.length}>
          {shownFonts.map((f) => (
            <button
              key={f.family} type="button" aria-pressed={f.family === layer.fontFamily}
              className={f.family === layer.fontFamily ? d.fontCardActive : d.fontCard}
              onClick={() => pickFont(f.family)} title={f.family} aria-label={f.family}
            >
              <span className={d.fontCardPreview} style={fontStyle(f.family)}>{sample}</span>
              <span className={d.fontCardName}>{f.family}</span>
              <span className={d.fontCardAa} style={fontStyle(f.family)} aria-hidden>Аа</span>
            </button>
          ))}
        </div>
        <button
          type="button" className={`${d.desktopFont} ${fontsOpen ? `${d.fontSel} ${d.fontSelOpen}` : d.fontSel}`}
          aria-expanded={fontsOpen} onClick={() => setFontsOpen((o) => !o)} title="Выбрать шрифт"
        >
          <span className={d.fontPreview} style={fontStyle(layer.fontFamily)}>{sample}</span>
          <span className={d.fontName}>{layer.fontFamily}</span>
          <Icon name="chevronDown" size={18} />
        </button>
        {fontsOpen && search(d.desktopFont)}
        {fontsOpen && (
          <div className={`${d.desktopFont} ${d.fontList}`}>
            {!shownFonts.length && <p className={d.fontNone}>Ничего не&nbsp;найдено</p>}
            {FONT_GROUPS.map(([grp, title]) => shownFonts.some((f) => f.group === grp) && (
              <div key={grp} style={{ display: 'contents' }}>
                <div className={d.fontGroup}>{title}</div>
                {shownFonts.filter((f) => f.group === grp).map((f) => (
                  <button
                    key={f.family} type="button" aria-pressed={f.family === layer.fontFamily}
                    className={f.family === layer.fontFamily ? d.fontOptActive : d.fontOpt}
                    onClick={() => pickFont(f.family)} title={f.family}
                  >
                    <span className={d.fontPreview} style={fontStyle(f.family)}>{sample}</span>
                    <span className={d.fontName}>{f.family}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={d.block} data-part="fill">
        <div className={d.sub}>Цвет</div>
        <div className={d.palette} role="group" aria-label="Цвет текста">
          {TEXT_COLORS.map((c) => (
            <button
              key={c} type="button" className={c === layer.fill.toLowerCase() ? d.dotActive : d.dot}
              style={{ '--c': c } as CSSProperties} aria-label={c} aria-pressed={c === layer.fill.toLowerCase()}
              onClick={() => set({ fill: c }, 'merge')}
            />
          ))}
          <label className={d.customColor} title="Свой цвет">
            <input type="color" className={d.colorInput} value={layer.fill} aria-label="Свой цвет"
              onChange={(e) => set({ fill: e.target.value }, 'merge')} />
            Свой
          </label>
        </div>
      </div>

      <div className={d.block} data-part="style">
        <div className={d.sub}>Форма</div>
        <Range label="Межстрочный интервал" value={layer.lineHeight} shown={layer.lineHeight.toFixed(2)}
          min={0.8} max={2} step={0.05} onChange={(v) => set({ lineHeight: v }, 'merge')} />
        <Range label="Дуга" value={layer.arc} shown={String(layer.arc)} min={-100} max={100} step={1}
          ariaLabel="Изгиб текста дугой" onChange={(v) => set({ arc: v }, 'merge')} />
        <label className={d.switch}>
          <span>Только контур</span>
          <input type="checkbox" checked={!!layer.hollow}
            onChange={(e) => {
              // Контур и обводка делят толщину: прежнюю обводку запоминаем и возвращаем, когда контур выключают.
              if (e.target.checked) outlineBefore.set(layer.id, layer.strokeWidth);
              set({ hollow: e.target.checked, strokeWidth: e.target.checked ? Math.max(layer.strokeWidth, 0.03) : outlineBefore.get(layer.id) ?? 0 });
            }} />
          <span className={d.track} aria-hidden />
        </label>
        {layer.hollow ? (
          <Range label="Толщина контура" value={layer.strokeWidth} shown={layer.strokeWidth.toFixed(2)}
            min={0.01} max={0.1} step={0.005} onChange={(v) => set({ strokeWidth: v }, 'merge')} />
        ) : (
          <label className={d.switch}>
            <span>Обводка</span>
            <input type="checkbox" checked={layer.strokeWidth > 0} onChange={(e) => set({ strokeWidth: e.target.checked ? 0.06 : 0 })} />
            <span className={d.track} aria-hidden />
          </label>
        )}
        {!layer.hollow && layer.strokeWidth > 0 && (
          <div className={d.strokeRow}>
            <input type="color" className={d.colorInput} value={layer.strokeColor} aria-label="Цвет обводки"
              onChange={(e) => set({ strokeColor: e.target.value }, 'merge')} />
            <Range label="Толщина" value={layer.strokeWidth} shown={layer.strokeWidth.toFixed(2)}
              min={0.01} max={0.2} step={0.01} onChange={(v) => set({ strokeWidth: v }, 'merge')} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Связанные строки (отчество в несколько рядов) стоят столбиком: в новом шрифте они заново складываются
 * в ту же рамку, иначе широкий шрифт вылезет за фото, а высокий наедет на соседнюю строку.
 * Столбик идёт вдоль оси принта: если его повернули, строки встают по повёрнутой оси, а не по вертикали.
 * Всё — в долях ширины зоны печати, как кегль. null — мерить нечего (пустой текст).
 */
function restack(rows: TextLayer[], style: Pick<TextLayer, 'fontFamily' | 'bold' | 'italic'>, aspect: number) {
  if (!rows.length) return null;
  const rad = (rows[0].rotation * Math.PI) / 180;
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
  // t — место вдоль оси столбика (вниз по принту), u — поперёк; u у каждой строки остаётся своим.
  const placed = rows.map((l) => {
    const X = l.x;
    const Y = l.y * aspect;
    const m = measureText(l.text, l, 100);
    return { l, t: -X * sin + Y * cos, u: X * cos + Y * sin, w: (m.width / 100) * l.fontSize, h: (m.height / 100) * l.fontSize };
  }).sort((a, b) => a.t - b.t);
  const top = Math.min(...placed.map((p) => p.t - p.h / 2));
  const bottom = Math.max(...placed.map((p) => p.t + p.h / 2));
  // Размер рамки — сохранённый в строках (иначе от шрифта к шрифту она сжималась бы), у старых строк — по буквам сейчас.
  const { fontSize, frame: saved } = placed[0].l;
  const w = saved ? saved.w * fontSize : Math.max(...placed.map((p) => p.w));
  const h = saved ? saved.h * fontSize : bottom - top;
  const mid = (top + bottom) / 2;
  const stack = stackRows(placed.map((p) => ({ ...p.l, ...style })), { top: mid - h / 2, bottom: mid + h / 2, width: w });
  if (!stack) return null;
  const frame = { w: w / stack.size, h: h / stack.size };
  return Object.fromEntries(placed.map((p, i) => {
    const t = stack.centers[i];
    return [p.l.id, { ...style, fontSize: stack.size, x: p.u * cos - t * sin, y: (p.u * sin + t * cos) / aspect, frame }];
  }));
}
