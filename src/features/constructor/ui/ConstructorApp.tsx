'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { fetchCatalog, findBySlug, photosOf } from '../api/catalog';
import { track } from '../analytics/events';
import { readEntry, rememberEntry } from '@/components/site/analytics';
import { printAreaFor, sidesFor } from '../config/print-areas';
import { FRAME } from '../config/garment-shapes';
import { isLight } from '../canvas/tint';
import { designBounds } from '../model/bounds';
import { clearDraft, hasContent, loadDraft, restoreImages, saveDraft, type Draft, type DraftState, type SaveResult } from '../model/draft';
import { ensureFont, layerFonts, onFontLoaded } from '../model/fonts';
import { leadTimeFor } from '../model/leadTime';
import { calcPrice, MAX_PRINT_CM, priceVariants, type PriceBreakdown } from '../model/pricing';
import { validateFile, ACCEPT_ATTR, convertHeic, isHeic, MIN_DPI, qualityMessage, qualityOf, weakestImage } from '../model/quality';
import { overflowingLayers, oversizedSides } from '../model/overflow';
import { sideHasLayers, visibleLayers } from '../model/visibility';
import { canRedo, canUndo, selectGarment, selectVariant, useConstructor, variantQty } from '../model/store';
import { PHOTO_SHAPE } from '../config/photo-shapes';
import { maskOverlay } from '../canvas/masked';
import { applyCrop, applyShape, areaAspect } from '../model/crop';
import { coverCrop, isLetterSlot, letterBoxes, maskAspect, refitSlot, sideSlots } from '../model/slot';
import { contentBox } from '../model/trim';
import { START_MAX_CM } from '../model/placement';
import { methodsLabel, SIDE_LABEL, SIDE_TAB, type Garment, type GarmentVariant, type ImageLayer, type PhotoShape, type Side } from '../model/types';
import type { DesignStageHandle } from '../canvas/DesignStage';
import type { CartDesign } from '../cart/types';
import { useLayersPrintKeys } from '../cart/printKeys';
import { designQty } from '../cart/useDesignPrice';
import { printRuns } from '../model/printRun';
import { draftDesign } from '../cart/draftDesign';
import { MAX_USER_ZOOM, ZOOM_STEP } from '../canvas/zoom';
import { GarmentPicker } from './GarmentPicker';
import { Icon, type IconName } from './icons';
import { useFocusTrap } from './useFocusTrap';
import { CropEditor } from './CropEditor';
import { DesignPanel } from './DesignPanel';
import { DraftPrompt } from './DraftPrompt';
import { LayersPanel } from './LayersPanel';
import { ModelInfo } from './ModelInfo';
import { LeadTimeNote, MethodPicker, OrderFooter, PriceCard, SizesPanel } from './OrderPanel';
import { StepGuide, type GuideStep } from './StepGuide';
import { TemplatePicker } from './TemplatePicker';
import { templateLayers } from '../model/templateLayers';
import { letterSlots, TEMPLATES } from '../config/templates';
import s from './constructor.module.css';
import o from './order.module.css';
import SizeChartModal from '@/components/catalog/size-chart/size-chart-modal';
import { sizeChartFor } from '@/components/catalog/size-charts';

type StageComponent = typeof import('../canvas/DesignStage').DesignStage;
let stageLoading: Promise<StageComponent> | null = null;
/** Уже загруженный холст: при повторном входе в конструктор он рисуется сразу, без заглушки. */
let stageLoaded: StageComponent | null = null;
/** Неудачные попытки загрузки, которые видел конструктор: одна попытка — один счёт, сколько бы раз её ни ждали. */
const stageFailures = new Set<Promise<StageComponent>>();
/**
 * Холст (Konva) — отдельный файл: работает только в браузере. Неудачную попытку не запоминаем — следующий вызов грузит заново.
 * Не next/dynamic: тот прячет холст за Suspense, а React держит его заглушку не меньше 300 мс, даже если файл уже пришёл,
 * и сбой загрузки роняет всю страницу.
 */
const loadStage = () => (stageLoading ??= import('../canvas/DesignStage').then((m) => (stageLoaded = m.DesignStage), (e) => {
  stageLoading = null;
  throw e;
}));
// Загрузка начинается вместе с кодом страницы, не дожидаясь первого рендера.
if (typeof window !== 'undefined') loadStage().catch(() => {});

/** Свёрнутый раздел правой колонки в режиме редактирования слоя. */
const SumRow = ({ title, meta, onClick }: { title: string; meta: string; onClick: () => void }) => (
  <button type="button" className={s.sumRow} onClick={onClick}>
    <span className={s.sumTitle}>{title}</span>
    <span className={s.sumMeta}>{meta}</span>
    <Icon name="chevronRight" size={18} />
  </button>
);

/**
 * Телефон: открытая панель инструмента под изделием (вариант А, 09.12). Без выбора на макете — инструменты изделия и принта;
 * выбран слой — его настройки по частям: шрифт, цвет, стиль, место, форма, слово; выбран готовый принт целиком — group.
 */
type Tool = 'garment' | 'color' | 'layers' | 'font' | 'fill' | 'style' | 'place' | 'shape' | 'word' | 'group';
/** Кнопка строки инструментов на телефоне: открывает свою панель (tool) или сразу выполняет действие (run). */
type ToolItem = { key: string; label: string; icon?: IconName; swatch?: string; tool?: Tool; run?: () => void; danger?: boolean };
const NO_PRINT_HINT = 'Сначала добавь принт: картинку, текст или\u00a0готовый принт.';
/** Размер картинки в пикселях; у SVG без размеров — условный. null — файл не открылся. */
const imageSize = (url: string) => new Promise<{ w: number; h: number } | null>((done) => {
  const img = new window.Image();
  img.onload = () => done({ w: img.naturalWidth || 1000, h: img.naturalHeight || 1000 });
  img.onerror = () => done(null);
  img.src = url;
});
const imageFailedHint = (fileName: string) => `Картинка «${fileName}» не\u00a0загрузилась. Загрузи её заново или\u00a0удали слой.`;
/** Подсказка, когда «В корзину» нажали, а холст не загрузился: кнопка — на месте холста. */
const STAGE_FAILED_HINT = 'Редактор не\u00a0загрузился. Нажми кнопку на\u00a0его месте, чтобы загрузить заново.';
/** Сколько отложенное «В корзину» ждёт холст (мс): запрос может зависнуть без ошибки, браузер сдаётся только через минуты. */
const SAVE_FAILED_HINT = 'Не\u00a0получилось сохранить принт. Попробуй ещё раз.';
const QUEUE_WAIT_MS = 20_000;
/** Сколько отложенное «В корзину» ждёт мокап и картинки только что появившегося холста (мс): они ещё не начали грузиться. */
const FIRST_FRAME_MS = 30_000;
/** Сколько «В корзину» ждёт ответа картинки слоя (мс). Не успела — не задерживаем: её проверит фоновая сборка файлов. */
const IMAGE_CHECK_MS = 3000;

/** Грузится ли картинка слоя так, как её грузит холст. */
const imageLoads = (src: string) => new Promise<boolean>((resolve) => {
  const img = new window.Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => resolve(true);
  img.onerror = () => resolve(false);
  setTimeout(() => resolve(true), IMAGE_CHECK_MS);
  img.src = src;
});
/** После стольких неудач подряд дело не в сети: файла холста может уже не быть (вышла новая версия сайта) — нужна свежая страница. */
const RELOAD_AFTER_FAILS = 2;
/** Сколько ждать после ухода фокуса из поля, пока экранная клавиатура закроется (мс). */
const KEYBOARD_CLOSE_MS = 400;

/**
 * Стартовое состояние режима: `start` собирает его (картинки читаются из хранилища — только когда оно нужно),
 * `base` — отпечаток того, с чего режим начат (количество позиции в корзине): изменился — черновик режима устарел.
 */
export interface InitialState { start?: () => Promise<DraftState>; base?: string; notice?: string }

const NO_DESIGNS: CartDesign[] = [];

export function ConstructorApp({ onAddToCart, initial, draftScope, addLabel, cartCount = 0, cartDesigns = NO_DESIGNS, children }: {
  /**
   * Состояние, с которого открыть конструктор вместо черновика: правка позиции из корзины, принт на товар из корзины.
   * Вызывается один раз, когда каталог загружен; null — обычное открытие.
   */
  initial?: (garments: Garment[]) => Promise<InitialState>;
  /**
   * Отдельный черновик для режима из `initial` (например, `edit:<id>`): незаконченная работа переживает перезагрузку.
   * Годится, пока `base` из `initial` тот же, что при его сохранении.
   */
  draftScope?: string;
  /** Подпись главной кнопки вместо «В корзину» (например, при правке позиции). */
  addLabel?: string;
  /** Сколько позиций в корзине сайта: значок у корзины в шапке конструктора на телефоне. */
  cartCount?: number;
  /** Изделия со своим принтом, которые уже в корзине (без той, что правят): с таким же принтом у них общий тираж. */
  cartDesigns?: CartDesign[];
  /** Окна сайта поверх конструктора (например, «Добавлено в корзину»): внутри корня, чтобы работали стили модуля. */
  children?: React.ReactNode;
  /** Изделие с принтом сохранено — положить в корзину сайта (adr/0001): заявку оформляют в корзине. */
  onAddToCart: (design: CartDesign) => void;
}) {
  const st = useConstructor();
  const garment = useConstructor(selectGarment);
  const variant = useConstructor(selectVariant);
  const sizeChartOf = garment ? sizeChartFor(garment) : null;
  const stageRef = useRef<DesignStageHandle>(null);
  const [DesignStage, setDesignStage] = useState<StageComponent | null>(null);
  const [stageFailed, setStageFailed] = useState(false);
  const [stageFails, setStageFails] = useState(0);
  const mountStage = () => {
    setStageFailed(false);
    const attempt = loadStage();
    attempt.then((Stage) => setDesignStage(() => Stage), () => {
      setStageFailed(true);
      setStageFails(stageFailures.add(attempt).size);
    });
  };
  // До первой отрисовки: уже загруженный холст встаёт без заглушки.
  useLayoutEffect(() => {
    if (stageLoaded) setDesignStage(() => stageLoaded);
    else mountStage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const fileRef = useRef<HTMLInputElement>(null);
  // Масштаб холста — кнопки в панели под холстом; DesignStage сбрасывает его при смене стороны и модели.
  const [zoom, setZoom] = useState(1);
  /** Каталог: грузится, не загрузился (или пришёл пустым) либо готов; `catalogTry` растёт с каждой новой попыткой. */
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [catalogTry, setCatalogTry] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  /** Фото с iPhone (HEIC) перерисовывается в JPEG: до конца новый файл не принимаем — иначе встанут два слоя. */
  const [converting, setConverting] = useState(false);
  /** Макет сохраняется в корзину: правки на это время закрыты. */
  const [adding, setAdding] = useState(false);
  // «В корзину» нажали раньше, чем появился холст: нажатие ждёт его и выполняется один раз.
  const [queued, setQueued] = useState(false);
  // Ошибка файла относится к последней попытке загрузки: выбрали слой или другую сторону — она больше не к месту.
  useEffect(() => { setFileError(null); }, [st.selectedLayerId, st.side]);
  const [layersOpen, setLayersOpen] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  // Телефон: при первом входе открыт выбор вещи — с него начинают.
  const [tool, setTool] = useState<Tool | null>('garment');
  // Телефон: размеры, нанесение и итог — в окне снизу, по кнопке «В корзину».
  const [orderOpen, setOrderOpen] = useState(false);
  /** Сколько раз звали к размерам, пока они не выбраны: >0 — у размеров подсказка, новое значение повторяет её. */
  const [needSizes, setNeedSizes] = useState(0);
  const orderDialog = useRef<HTMLDivElement>(null);
  useFocusTrap(orderDialog, orderOpen);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const photosBtn = useRef<HTMLButtonElement>(null);
  /** Слой-картинка, который сейчас кадрируют. */
  const [cropId, setCropId] = useState<string | null>(null);
  const undoable = useConstructor(canUndo);
  const redoable = useConstructor(canRedo);
  const sides = sidesFor(garment);

  // Страница товара открывает конструктор с ?product=<slug>&sizes=M:2,L:1: запоминаем и убираем из адреса, остальные параметры остаются.
  const linkSlug = useRef<string | null>(null);
  const linkSizes = useRef<Array<[string, number]>>([]);
  // Страница «Шаблоны принтов» открывает конструктор с ?template=<id>: применяем, когда изделие выбрано.
  const linkTemplate = useRef<string | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    const slug = url.searchParams.get('product');
    const tplId = url.searchParams.get('template');
    if (tplId) {
      linkTemplate.current = tplId;
      url.searchParams.delete('template');
      window.history.replaceState(null, '', url);
    }
    // Повторный запуск эффекта (StrictMode) параметра уже не видит — прежнее значение не затираем.
    if (slug === null) return;
    linkSlug.current = slug;
    linkSizes.current = (url.searchParams.get('sizes') ?? '').split(',').flatMap((pair) => {
      const [name, qty] = pair.split(':');
      const n = Number(qty);
      return name && Number.isInteger(n) && n > 0 ? [[name, n] as [string, number]] : [];
    });
    if (slug) rememberEntry({ ...readEntry(), product: slug });
    url.searchParams.delete('product');
    url.searchParams.delete('sizes');
    // null, а не history.state: со служебным состоянием Next вызов не замечает и может вернуть ?product в адрес
    window.history.replaceState(null, '', url);
  }, []);

  useEffect(() => {
    track('constructor_open');
  }, []);
  useEffect(() => {
    const ac = new AbortController();
    setCatalogFailed(false);
    fetchCatalog(ac.signal).then(
      // Пустой каталог — тоже сбой: выбирать не из чего, а «Загружаем…» висело бы без конца.
      (garments) => (garments.length ? st.setCatalog(garments) : setCatalogFailed(true)),
      () => !ac.signal.aborted && setCatalogFailed(true),
    );
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogTry]);

  // Телефон: выбор на макете открывает его настройки — у текста шрифт, у картинки место, у готового принта всё сразу;
  // выбор сняли — панель закрывается.
  const selKey = st.selectedLayerId ?? st.selectedGroup;
  const prevSel = useRef(selKey);
  useEffect(() => {
    if (prevSel.current === selKey) return;
    prevSel.current = selKey;
    const cur = useConstructor.getState();
    const kind = cur.layers.find((l) => l.id === cur.selectedLayerId)?.kind;
    setTool(kind === 'text' ? 'font' : kind === 'image' ? 'place' : cur.selectedGroup ? 'group' : null);
  }, [selKey]);

  // Панели прокручиваются сами — при смене инструмента или слоя показываем панель с начала.
  const appRef = useRef<HTMLDivElement>(null);
  // Телефон: док заходит на низ поля изделия (--dock-overlap) — под ним поле не занимаем. Телефон повернули
  // или раскрыли — раскладка другая, и нахлёст тоже.
  const [dockOverlap, setDockOverlap] = useState(0);
  useLayoutEffect(() => {
    const read = () => setDockOverlap(parseFloat(getComputedStyle(appRef.current!).getPropertyValue('--dock-overlap')) || 0);
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  useEffect(() => {
    appRef.current?.querySelectorAll<HTMLElement>('[data-section]').forEach((el) => { el.scrollTop = 0; });
  }, [tool, st.selectedLayerId, st.selectedGroup]);

  // Телефонная раскладка: при редактировании слоя холст приближается к зоне печати.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Пока макет снимается для корзины, изделие, принт и размеры закрыты: в корзину ушла бы цена прошлого состояния,
  // а размеры, набранные за это время, обнулились бы вместе с отправленными. Кнопка «В корзину» остаётся — на неё вернётся фокус.
  useEffect(() => {
    appRef.current?.querySelectorAll<HTMLElement>('[data-lock]').forEach((el) => { el.inert = adding; });
  }, [adding, narrow, orderOpen, tool]);

  // Встроенный браузер Telegram (iOS) кладёт свою панель поверх низа страницы и не сообщает её высоту в safe-area:
  // узнаём его по мосту, который Telegram добавляет в страницу, и оставляем снизу место (--safe-bottom в CSS).
  useEffect(() => {
    if ('TelegramWebviewProxy' in window || 'TelegramWebview' in window) appRef.current?.setAttribute('data-in-app-bar', '');
  }, []);

  // Экранная клавиатура: видимая область — в --vvh (высота) и --vvt (сдвиг сверху), пока клавиатура открыта — data-kb.
  // Раскладка закрепляется в видимой области над клавиатурой, чтобы изделие с текстом оставалось на виду во время набора.
  const [kb, setKb] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      // Видимую область уменьшает не только клавиатура поля, но и зум, и клавиатура самого браузера (адресная строка):
      // без фокуса в поле конструктора экран застревал в раскладке набора — без шапки, цветов и итога.
      // vv.height приходит в увеличенных пикселях: без умножения на масштаб зум выглядит как клавиатура.
      const open = typingIn(appRef.current) && window.innerHeight - vv.height * vv.scale > 120 && window.matchMedia('(max-width: 900px)').matches;
      appRef.current?.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
      appRef.current?.style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`);
      setKb(open);
      if (!open) return;
      // iOS сдвигает страницу к полю ввода; у нас прокручивается панель, а страница должна стоять на месте.
      window.scrollTo(0, 0);
      // После перестройки раскладки поле ввода — в видимой части своей панели.
      requestAnimationFrame(() => {
        // Поле набора на макете не прокручиваем: оно лежит на холсте, и прокрутка сдвинула бы сам холст.
        const field = document.activeElement as HTMLElement | null;
        if (!field?.closest('[data-canvas-text]')) field?.scrollIntoView?.({ block: 'nearest' });
        window.scrollTo(0, 0);
      });
    };
    // iOS сдвигает видимую область к полю ввода, не меняя её размер, — тогда приходит только scroll.
    const onScroll = () => appRef.current?.style.setProperty('--vvt', `${Math.round(vv.offsetTop)}px`);
    // Закрытие клавиатуры не каждый браузер сопровождает resize, поэтому перепроверяем и при смене фокуса.
    // После ухода фокуса ждём, пока клавиатура уедет: обычно resize приходит раньше и выключает раскладку сам.
    const onFocusOut = () => setTimeout(update, KEYBOARD_CLOSE_MS);
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', onScroll);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', onScroll);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  // Cmd/Ctrl+Z — отмена, Cmd/Ctrl+Shift+Z и Ctrl+Y — повтор, Delete — удалить выбранный слой.
  // Когда фокус в поле ввода, клавиши остаются полю (там своя отмена набора).
  useEffect(() => {
    if (templatesOpen || cropId || adding) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && orderOpen && !chartOpen) { setOrderOpen(false); return; }
      // Поверх открыто окно (фото вживую, «Добавлено в корзину», очистка, черновик, заказ): клавиши — ему, макет под ним не трогаем.
      if (chartOpen || appRef.current?.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      // Esc — «Готово»: закрыть настройки слоя, даже из поля ввода.
      if (e.key === 'Escape' && (useConstructor.getState().selectedLayerId || useConstructor.getState().selectedGroup)) {
        (document.activeElement as HTMLElement | null)?.blur?.();
        useConstructor.getState().selectLayer(null);
        return;
      }
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      const st = useConstructor.getState();
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && (key === 'z' || e.code === 'KeyZ')) {
        e.preventDefault();
        if (e.shiftKey) st.redo(); else st.undo();
      } else if (mod && (key === 'y' || e.code === 'KeyY')) {
        e.preventDefault();
        st.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && (st.selectedLayerId || st.selectedGroup)) {
        e.preventDefault();
        if (st.selectedLayerId) st.removeLayer(st.selectedLayerId);
        else if (st.selectedGroup) st.removeGroup(st.selectedGroup);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chartOpen, templatesOpen, cropId, orderOpen, adding]);

  /** Макет и размеры режима (`initial`), только что положенные в корзину (сравниваются по ссылке). */
  const sent = useRef<{ layers: unknown; quantities: unknown } | null>(null);
  /** Чем закончилось прошлое сохранение черновика. */
  const lastSave = useRef<SaveResult | null>(null);
  // Черновик: при открытии спрашиваем, продолжать ли; пока не ответили — ничего не сохраняем.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftGate, setDraftGate] = useState<'wait' | 'ask' | 'open'>('wait');
  /** Отпечаток стартового состояния режима (`initial`): сохраняется вместе с его черновиком. */
  const draftBase = useRef<string>();
  // Изделие и цвет из адреса: выбираем так же, как если бы посетитель сам нажал их в списке.
  const [linked, setLinked] = useState(false);
  const openLinked = () => {
    const found = linkSlug.current ? findBySlug(st.garments, linkSlug.current) : null;
    if (!found) return;
    st.selectGarment(found.garment.id);
    st.selectVariant(found.variant.productId);
    applyLinkSizes(found.variant);
    setLinked(true);
    // Вещь уже выбрана на странице товара — панель выбора не нужна.
    setTool(null);
    // Выбор по ссылке — тот же шаг воронки, что и выбор руками: иначе пришедшие со страницы товара выпадают из воронки
    track('garment_select', { id: found.garment.id, via: 'link' });
    track('color_select', { color: found.variant.colorName, via: 'link' });
  };
  // Размеры, выбранные на странице товара, переезжают сюда: иначе их приходится выбирать заново.
  // Больше остатка не ставим: ссылка могла устареть или быть набрана руками.
  const applyLinkSizes = (variant: GarmentVariant) => {
    for (const [name, qty] of linkSizes.current) {
      if (variant.sizes.includes(name)) st.setSizeQty(name, Math.min(qty, variant.stock[name] ?? qty));
    }
  };
  const linkedFound = () => (linkSlug.current ? findBySlug(st.garments, linkSlug.current) : null);
  // Короткая подсказка по действию; сама гаснет.
  // Каждый показ — новый объект: повтор той же строки отсчитывает время заново.
  const [hint, setShownHint] = useState<{ text: string } | null>(null);
  const setHint = (text: string) => setShownHint({ text });
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setShownHint(null), 4000);
    return () => clearTimeout(t);
  }, [hint]);
  /** Показывает черновик на холсте; его картинки перед этим читаются из IndexedDB (restoreImages). */
  const openDraft = (d: Draft) => {
    st.hydrate(d);
    setTool(null);
    if (d.imagesDropped) setHint('Картинки из\u00a0прошлого раза не\u00a0сохранились\u00a0— загрузи их\u00a0заново.');
    setDraft(null);
    setDraftGate('open');
  };
  useEffect(() => {
    if (draftGate !== 'wait' || !st.garments.length) return;
    if (initial) {
      // Пока ответа нет — эффект не повторяется: ворота переходят в 'open' только по ответу.
      setDraftGate('ask');
      (async () => {
        const { start, base, notice } = await initial(st.garments).catch((): InitialState => ({}));
        draftBase.current = base;
        const own = draftScope ? loadDraft(draftScope) : null;
        // Начатая и не положенная в корзину работа этого режима важнее стартового состояния — пока оно то же:
        // позицию с тех пор поменяли в корзине или её уже нет — черновик устарел.
        if (own && hasContent(own) && own.base === base) return openDraft(await restoreImages(own, draftScope));
        if (own) clearDraft(draftScope);
        const state = await start?.().catch(() => undefined);
        if (state) { st.hydrate(state); setTool(null); }
        else openLinked();
        if (notice) setHint(notice);
        setDraftGate('open');
      })();
      return;
    }
    const d = loadDraft();
    // Чужой дизайн молча не затираем: с принтами в черновике сначала спрашиваем, товар из адреса — при «Начать новый».
    if (d && hasContent(d)) { setDraft(d); setDraftGate('ask'); return; }
    openLinked();
    setDraftGate('open');
  }, [draftGate, st.garments.length]);
  useEffect(() => {
    if (draftGate !== 'open') return;
    // Работу режима, уже положенную в корзину, в его стёртый черновик не возвращаем.
    if (sent.current?.layers === st.layers && sent.current.quantities === st.quantities) return;
    // Правка позиции корзины или принт на товар из корзины пишут в свой черновик (draftScope), общий не трогают.
    if (initial && !draftScope) return;
    const t = setTimeout(async () => {
      const r = await saveDraft({
        garmentId: st.garmentId, variantId: st.variantId, side: st.side, method: st.method, quantities: st.quantities, layers: st.layers,
        ...(initial ? { base: draftBase.current } : {}),
      }, initial ? draftScope : undefined);
      // Говорим один раз, когда сохранение перестало получаться, а не после каждой правки.
      if (r === lastSave.current) return;
      lastSave.current = r;
      if (r === 'no-images') setHint('Картинка не\u00a0сохранится в\u00a0этом браузере: после обновления страницы загрузи её\u00a0заново.');
      else if (r === 'failed') setHint('Дизайн не\u00a0сохранится в\u00a0этом браузере: после обновления страницы он\u00a0пропадёт.');
    }, 800);
    return () => clearTimeout(t);
  }, [draftGate, st.garmentId, st.variantId, st.side, st.method, st.quantities, st.layers]);

  // Шаблон из ссылки — новый дизайн: ставим его, даже если на стороне уже есть слои. Неизвестный id молча пропускаем.
  useEffect(() => {
    if (draftGate !== 'open' || !garment || !variant || !linkTemplate.current) return;
    const tpl = TEMPLATES.find((x) => x.id === linkTemplate.current);
    linkTemplate.current = null;
    if (!tpl) return;
    // Шаблон для спины ставим на спину, если у модели она есть.
    const side = tpl.side && sidesFor(garment).includes(tpl.side) ? tpl.side : st.side;
    if (side !== st.side) st.setSide(side);
    templateLayers(tpl, garment, side, isLight(variant.hex)).then((layers) => {
      // Пока грузились шрифты, человек мог сменить модель: слои посчитаны под зону прежней, на новую их не ставим.
      if (useConstructor.getState().garmentId !== garment.id) return;
      // Сторону передаём явно: за это же время её могли переключить.
      st.applyTemplate(layers, side);
      track('template_apply', { id: tpl.id, from: 'page' });
    });
  }, [draftGate, garment, variant]);

  // Шрифты текстовых слоёв: грузим по мере появления, после загрузки пересчитываем габарит.
  // Ключ — JSON: в тексте бывают переносы строк, и шрифт нужен под все строки (кириллица — отдельный кусок файла).
  const fontKey = JSON.stringify(layerFonts(st.layers));
  useEffect(() => {
    for (const [family, bold, italic, text] of JSON.parse(fontKey) as Array<[string, boolean, boolean, string]>) {
      ensureFont(family, bold, italic, text).catch(() => {});
    }
  }, [fontKey]);
  useEffect(() => onFontLoaded(() => useConstructor.getState().bumpFonts()), []);

  const hex = variant?.hex ?? '#ffffff';
  // Тираж принта: набранное у всех моделей конструктора и вещи с тем же принтом в корзине.
  const keys = useLayersPrintKeys(st.layers);
  const runsOf = useMemo(() => {
    const models = garment ? [garment, ...(initial ? [] : orderedElsewhere(st.garments, garment.id, st.quantities))] : [];
    const sideKeys = (g: Garment) => Object.fromEntries(sidesFor(g).flatMap((sd) => (keys[sd] ? [[sd, keys[sd]]] : [])));
    const runs = printRuns([
      ...models.map((g) => ({ method: st.method, keys: sideKeys(g), qty: g.variants.reduce((n, v) => n + variantQty(st.quantities, v), 0) })),
      ...cartDesigns.map((d) => ({ method: d.method, keys: d.printKeys ?? {}, qty: designQty(d, d.quantities) })),
    ]);
    return new Map(models.map((g, i) => [g.id, runs[i]]));
  }, [garment, initial, st.garments, st.quantities, st.method, keys, cartDesigns]);
  const price = useMemo(() => {
    if (!variant || !garment) return null;
    // Габарит — только по сторонам модели: печать на рукаве у шоппера в цену не идёт.
    const bounds = designBounds(garment, st.layers);
    const variants = priceVariants(garment, st.quantities);
    return calcPrice({ method: st.method, bounds, variants, currentId: variant.productId, runs: runsOf.get(garment.id) });
    // fontTick: габарит текста зависит от загруженного шрифта.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, garment, st.method, st.layers, st.quantities, st.fontTick, runsOf]);

  // Набранное у других моделей — уйдёт в корзину вместе с открытой; итог внизу показывает всё вместе.
  const more = useMemo(() => {
    if (initial || !garment) return undefined;
    const ps = orderedElsewhere(st.garments, garment.id, st.quantities).map((g) => calcPrice({
      method: st.method, bounds: designBounds(g, st.layers), variants: priceVariants(g, st.quantities),
      currentId: (g.variants.find((v) => variantQty(st.quantities, v) > 0) ?? g.variants[0]).productId,
      runs: runsOf.get(g.id),
    }));
    return ps.length ? { models: ps.length, qty: ps.reduce((n, p) => n + p.qty, 0), total: ps.reduce((n, p) => n + p.total, 0) } : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, garment, st.garments, st.method, st.layers, st.quantities, st.fontTick, runsOf]);

  // Срок — на всё, что уйдёт в корзину этим нажатием; правка позиции из корзины (initial) — только на неё.
  const lead = leadTimeFor((initial && garment ? [garment] : st.garments).flatMap((g) => g.variants), st.quantities, (price?.qty ?? 0) + (more?.qty ?? 0));

  // Место под фото из готового принта, в которое встанет следующий выбранный файл.
  const replaceId = useRef<string | null>(null);
  /** Видимые места под фото стороны — как они есть сейчас. */
  const slotsOf = (side: Side) => sideSlots(useConstructor.getState().layers, side).filter((l) => !l.hidden);
  /** Места, которые заполнит выбор: пустые начиная с этого по кругу; у вставленного фото — только оно само. */
  const slotTargets = (id: string) => {
    const slots = slotsOf(useConstructor.getState().side);
    const at = slots.findIndex((l) => l.id === id);
    if (at < 0) return [];
    return slots[at].placeholder ? [...slots.slice(at), ...slots.slice(0, at)].filter((l) => l.placeholder) : [slots[at]];
  };
  const openFiles = (multiple: boolean) => {
    if (!fileRef.current) return;
    fileRef.current.multiple = multiple;
    fileRef.current.click();
  };
  const pickPhotoFor = (id: string) => { if (converting) return; replaceId.current = id; openFiles(slotTargets(id).length > 1); };
  /** Новое слово для фото в буквах: окно под фото меняет пропорции вместе со словом. */
  const setMaskText = (id: string, text: string) => {
    const l = st.layers.find((x) => x.id === id);
    if (l?.kind !== 'image' || l.mask?.kind !== 'text') return;
    const mask = { ...l.mask, text };
    st.updateLayer(id, { mask, ...refitSlot(l, maskAspect(mask)) }, 'merge');
  };
  /**
   * Новое слово у «снимка в каждой букве»: буквы перестраиваются той же высоты и по той же середине,
   * вставленные снимки остаются на своих местах по порядку (обрезаются под новые буквы).
   */
  const setGroupWord = (group: string, word: string) => {
    const letters = st.layers.filter((l): l is ImageLayer => l.group === group && isLetterSlot(l));
    const first = letters[0];
    if (!first || first.mask?.kind !== 'text' || !garment) return;
    const font = { fontFamily: first.mask.fontFamily, bold: first.mask.bold, solid: first.mask.solid };
    const aspect = areaAspect(garment, first);
    const old = letterBoxes(letters.map((l) => (l.mask as { text: string }).text).join(''), font);
    const next = letterBoxes(word, font);
    if (!old.length || !next.length) return;
    // Ширина зоны на одну «ширину слова» и габарит старого слова (в долях ширины зоны).
    const unit = first.width / old[0].w;
    const left = first.x - unit * old[0].x;
    const top = first.y * aspect - unit * old[0].y;
    const oldH = unit * Math.max(...old.map((b) => b.y + b.h));
    // Та же высота букв, но не шире зоны (длинное слово уменьшается) и внутри неё по горизонтали.
    const newUnit = Math.min(oldH / Math.max(...next.map((b) => b.y + b.h)), 0.96);
    const newLeft = Math.min(1 - newUnit, Math.max(0, left + unit / 2 - newUnit / 2));
    const fresh = letterSlots(word, font, newLeft, top, newUnit, aspect).map((slot, i) => {
      const was = letters[i];
      const mono = (was ?? first).mono;
      const l = mono === undefined ? slot : { ...slot, mono };
      if (!was || was.placeholder || !was.srcSize) return l;
      return { ...l, src: was.src, fileName: was.fileName, isVector: was.isVector, srcSize: was.srcSize, placeholder: false, ...refitSlot(was, l.slot!) };
    });
    st.replaceInGroup(group, letters.map((l) => l.id), fresh);
  };
  /** Форма обрезки своего фото; размер снимка берём из самой картинки — у старых слоёв его нет в данных. */
  const setShape = (id: string, shape: PhotoShape | null) => {
    const l = st.layers.find((x) => x.id === id);
    if (l?.kind !== 'image' || !garment) return;
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const cur = useConstructor.getState().layers.find((x) => x.id === id);
      if (cur?.kind !== 'image' || !img.naturalWidth || !img.naturalHeight) return;
      const src = { w: img.naturalWidth, h: img.naturalHeight };
      st.updateLayer(id, applyShape(cur, shape ? PHOTO_SHAPE[shape] : null, src, areaAspect(garment, cur)));
      track('image_shape', { shape: shape ?? 'none' });
    };
    img.onerror = () => setHint('Не\u00a0получилось открыть картинку\u00a0— форма не\u00a0применена.');
    img.src = l.src;
  };
  const pickFile = () => { if (converting) return; replaceId.current = null; openFiles(false); };

  /** Выбранный файл: фото с iPhone (HEIC) сначала перерисовываем в JPEG, дальше всё как обычно. */
  const onFile = (f?: File) => {
    if (converting) return;
    if (!f || !isHeic(f)) return loadFile(f);
    const err = validateFile(f);
    setFileError(err);
    if (err) return;
    setConverting(true);
    convertHeic(f).then(loadFile, (e: Error) => setFileError(e.message)).finally(() => setConverting(false));
  };

  /**
   * Фото — в места готового принта, одним шагом истории. Снимок обрезается по центру под пропорции окна,
   * положение и размер места не меняются. Неподходящий файл пропускаем, остальные встают.
   */
  const loadPhotos = async (files: File[], id: string) => {
    if (converting) return;
    const targets = slotTargets(id);
    if (!targets.length) return;
    const { side } = targets[0];
    const replaced = targets[0].placeholder ? null : targets[0].src;
    setConverting(true);
    setFileError(null);
    const photos: Array<{ f: File; url: string; w: number; h: number }> = [];
    let tried = 0;
    for (const file of files) {
      if (photos.length === targets.length) break;
      tried += 1;
      const err = validateFile(file);
      if (err) { setFileError(err); continue; }
      try {
        const f = isHeic(file) ? await convertHeic(file) : file;
        const url = URL.createObjectURL(f);
        const size = await imageSize(url);
        if (size) photos.push({ f, url, ...size });
        else { URL.revokeObjectURL(url); setFileError('Не\u00a0получилось открыть файл. Попробуй PNG или\u00a0JPG.'); }
      } catch (e) {
        setFileError((e as Error).message);
      }
    }
    setConverting(false);
    // Пока файлы открывались, фото могли переставить, место — удалить, а слово из букв — сменить: места берём заново.
    // Замена находит своё фото по картинке, новые снимки встают только в пустые места.
    const slots = slotsOf(side);
    const first = Math.max(0, slots.findIndex((l) => l.id === id && l.placeholder));
    const free = replaced
      ? slots.filter((l) => l.src === replaced).sort((a, b) => Number(b.id === id) - Number(a.id === id)).slice(0, 1)
      : [...slots.slice(first), ...slots.slice(0, first)].filter((l) => l.placeholder);
    const patches: Record<string, Partial<ImageLayer>> = {};
    photos.forEach(({ f, url, w, h }, i) => {
      const slot = free[i];
      if (!slot) return URL.revokeObjectURL(url);
      const crop = coverCrop(w, h, slot.slot);
      patches[slot.id] = {
        src: url, fileName: f.name, isVector: f.type === 'image/svg+xml', naturalWidth: crop.width, naturalHeight: crop.height, crop,
        placeholder: false, srcSize: { w, h }, cropped: undefined,
      };
      track('image_upload', { w, h, type: f.type, kb: Math.round(f.size / 1024), slot: true });
    });
    if (Object.keys(patches).length) useConstructor.getState().updateLayers(patches);
    if (tried < files.length || photos.length > free.length) setHint('Мест под\u00a0фото больше нет\u00a0— лишние снимки не\u00a0добавлены.');
  };

  /** Ставит файл на макет. Сторону, модель и слои читает из стора в момент вставки: пока файл открывался, их могли сменить. */
  const loadFile = (f?: File) => {
    if (!f || !selectGarment(useConstructor.getState())) return;
    const err = validateFile(f);
    setFileError(err);
    if (err) return;
    const url = URL.createObjectURL(f);
    const img = new window.Image();
    img.onload = () => {
      const now = useConstructor.getState();
      const model = selectGarment(now);
      if (!model) return URL.revokeObjectURL(url);
      const isVector = f.type === 'image/svg+xml';
      // Пустые поля по краям в размер принта не идут — обрезаем их сразу.
      const crop = contentBox(img) ?? undefined;
      const nw = crop?.width ?? (img.naturalWidth || 1000);
      const nh = crop?.height ?? (img.naturalHeight || 1000);
      // Вписываем в зону печати: 80% ширины, но не выше 80% высоты зоны и не крупнее, чем позволяет
      // разрешение снимка (MIN_DPI) — чтобы сразу после загрузки не было предупреждения о качестве.
      // Совсем маленькую картинку всё же ставим заметной (четверть зоны): предупреждение тогда честное.
      const pa = printAreaFor(model, now.side);
      const areaRatio = pa.height / pa.width; // в единицах кадра: высота/ширина зоны
      const frameRatio = FRAME.h / FRAME.w;
      const sharp = isVector ? Infinity : (nw / MIN_DPI) * 2.54 / pa.widthCm;
      const width = Math.min(0.8, START_MAX_CM / pa.widthCm, (0.8 * areaRatio * frameRatio * nw) / nh, Math.max(0.25, sharp));
      now.addImage({ src: url, fileName: f.name, isVector, naturalWidth: nw, naturalHeight: nh, crop, width });
      track('image_upload', { w: nw, h: nh, type: f.type, kb: Math.round(f.size / 1024), trimmed: !!crop });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setFileError('Не\u00a0получилось открыть файл. Попробуй PNG или\u00a0JPG.');
    };
    img.src = url;
  };

  const addText = () => { st.addText(isLight(hex) ? '#111111' : '#ffffff'); track('text_add'); };
  const selected = st.layers.find((l) => l.id === st.selectedLayerId);
  const editing = !!selected || !!st.selectedGroup;
  const cropTarget = st.layers.find((l) => l.id === cropId);
  const cropLayer = cropTarget?.kind === 'image' ? cropTarget : undefined;
  const cropShape = cropLayer?.mask?.kind === 'shape' ? PHOTO_SHAPE[cropLayer.mask.shape] : undefined;
  // Буквы и полосы: в окне кадрирования показываем, какая часть снимка в них попадёт.
  const cropMask = cropLayer?.mask && cropLayer.mask.kind !== 'shape' ? cropLayer.mask : undefined;
  const cropAspect = cropLayer ? (cropLayer.slot ?? cropLayer.naturalHeight / cropLayer.naturalWidth) : 1;
  const cropOverlay = useMemo(() => (cropMask ? maskOverlay(cropMask, cropAspect) ?? undefined : undefined), [cropMask, cropAspect]);

  // «Готово» из строки-сводки: снимаем выбор и показываем раздел целиком.
  const layersRef = useRef<HTMLElement>(null);
  const orderRef = useRef<HTMLElement>(null);
  const sizesRef = useRef<HTMLDivElement>(null);
  const finishTo = (to: 'layers' | 'order') => {
    st.selectLayer(null);
    if (to === 'layers') setLayersOpen(true);
    requestAnimationFrame(() => scrollInPanel((to === 'layers' ? layersRef : orderRef).current));
  };
  /** К размерам: на телефоне — окно заказа, на компьютере — блок под изделием в левой колонке. */
  const toSizes = () => {
    setNeedSizes((n) => n + 1);
    if (narrow) { setOrderOpen(true); requestAnimationFrame(() => sizesRef.current?.scrollIntoView({ block: 'nearest' })); return; }
    st.selectLayer(null);
    requestAnimationFrame(() => scrollInPanel(sizesRef.current));
  };
  // Места под фото, когда их несколько, — одна запись списка слоёв.
  const slotCount = sideSlots(st.layers, st.side).length;
  const sideLayerCount = st.layers.filter((l) => l.side === st.side).length - Math.max(0, slotCount - 1);

  // Скрытые слои дизайном не считаются: сторона только с ними — пустая.
  const shown = useMemo(() => visibleLayers(st.layers), [st.layers]);
  const hasDesign = shown.some((l) => sides.includes(l.side));
  const methodName = methodsLabel(st.method, sides.filter((sd) => shown.some((l) => l.side === sd)));

  // Шаги сверху: первый пройден, когда посетитель сам выбрал вещь или цвет (или уже нанёс принт).
  const firstPick = useRef<string | null>(null);
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (!st.garmentId || !st.variantId) return;
    const key = `${st.garmentId}|${st.variantId}`;
    if (firstPick.current === null) firstPick.current = key;
    else if (firstPick.current !== key) setPicked(true);
  }, [st.garmentId, st.variantId]);
  // fontTick: габарит текста зависит от загруженного шрифта.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const blocked = useMemo(() => {
    const s = { garments: st.garments, garmentId: st.garmentId, layers: st.layers };
    return overflowingLayers(s).length ? 'zone' as const : oversizedSides(s).length ? 'size' as const : false;
  }, [st.garments, st.garmentId, st.layers, st.fontTick]);
  // Слабое разрешение не блокирует заявку: напоминаем рядом с кнопкой «В корзину».
  const weak = useMemo(() => (garment ? weakestImage(garment, shown) : null), [garment, shown]);
  const weakQuality = weak ? qualityOf(weak.dpi) : 'ok';
  const guideActive: GuideStep = hasDesign ? 3 : picked ? 2 : 1;
  const leftRef = useRef<HTMLElement>(null);
  const designRef = useRef<HTMLElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>();
  const flash = (el: HTMLElement | null) => {
    if (!el) return;
    clearTimeout(flashTimer.current);
    appRef.current?.querySelectorAll<HTMLElement>('[data-flash]').forEach((x) => { delete x.dataset.flash; });
    void el.offsetWidth; // перезапуск подсветки при повторном нажатии
    el.dataset.flash = '';
    flashTimer.current = setTimeout(() => { delete el.dataset.flash; }, 1400);
  };
  const showStep = (n: GuideStep) => {
    if (n === 1) { leftRef.current?.scrollTo({ top: 0, behavior: 'smooth' }); return flash(leftRef.current); }
    // Компьютер: пока размеры не выбраны, третий шаг ведёт к ним — в левую колонку.
    if (n === 3 && !narrow && !price?.qty) return toSizes();
    st.selectLayer(null);
    const el = n === 2 ? designRef : orderRef;
    requestAnimationFrame(() => { scrollInPanel(el.current); flash(el.current); });
  };
  /** Можно ли отдавать макет дальше; если нет — ведёт к тому, что мешает. Без needSizes размеры не проверяются. */
  const ready = (needSizes = true): boolean => {
    if (!hasDesign) {
      setHint(NO_PRINT_HINT);
      // Компьютер: блок «Принт» — в правой колонке, показываем и подсвечиваем его.
      if (!narrow) requestAnimationFrame(() => { scrollInPanel(designRef.current); flash(designRef.current); });
      return false;
    }
    // В готовом принте осталось пустое место под фото — в печать оно уйти не должно.
    const empty = shown.find((l) => l.kind === 'image' && l.placeholder && sides.includes(l.side));
    if (empty) {
      st.setSide(empty.side);
      st.selectLayer(empty.id);
      setHint('Вставь своё фото в\u00a0рамку или\u00a0удали её.');
      return false;
    }
    // Картинка слоя не загрузилась: снимок макета её не дождётся — ведём к этому слою.
    const brokenId = stageRef.current?.failedImage();
    const broken = shown.find((l) => l.id === brokenId && sides.includes(l.side));
    if (broken?.kind === 'image') {
      st.setSide(broken.side);
      st.selectLayer(broken.id);
      setHint(imageFailedHint(broken.fileName));
      return false;
    }
    // Принт выходит за зону печати — за границей он не напечатается: ведём к первому такому слою.
    const out = overflowingLayers({ garments: st.garments, garmentId: st.garmentId, layers: st.layers });
    if (out.length) {
      st.setSide(out[0].side);
      st.selectLayer(out[0].id);
      setHint('Часть принта за\u00a0границей зоны печати. Сдвинь или\u00a0уменьши\u00a0— или\u00a0нажми «Вписать в\u00a0зону».');
      return false;
    }
    // Принт стороны больше самого крупного листа печати: ведём на эту сторону.
    const big = oversizedSides({ garments: st.garments, garmentId: st.garmentId, layers: st.layers });
    if (big.length) {
      st.setSide(big[0]);
      st.selectLayer(shown.find((l) => l.side === big[0])?.id ?? null);
      setHint(`Принт должен помещаться в\u00a0${MAX_PRINT_CM.short}\u00a0×\u00a0${MAX_PRINT_CM.long}\u00a0см\u00a0— сдвинь элементы ближе или\u00a0уменьши.`);
      return false;
    }
    if (needSizes && !price?.qty) { toSizes(); return false; }
    return true;
  };
  // Размер выбран — подсказка у размеров больше не нужна.
  const curQty = price?.current?.qty ?? 0;
  useEffect(() => { if (curQty) setNeedSizes(0); }, [curQty]);
  /** Телефон: «В корзину» в строке итога открывает окно с размерами; в корзину кладёт кнопка этого окна. */
  const openOrder = () => { if (ready(false)) { setNeedSizes(0); setOrderOpen(true); } };
  const addToCart = async (resumed = false) => {
    if (adding || (queued && !resumed) || !ready() || !garment || !price) return;
    if (!stageRef.current) {
      if (stageFailed) setHint(STAGE_FAILED_HINT);
      // Возобновлённое нажатие второй раз в очередь не встаёт: её некому будет разобрать.
      else if (resumed) setHint(SAVE_FAILED_HINT);
      else setQueued(true);
      return;
    }
    // Набранное у других моделей уходит в корзину вместе с открытой — каждая модель своей позицией.
    // Правка позиции из корзины (initial) сохраняет только её.
    const others = initial ? [] : orderedElsewhere(st.garments, garment.id, st.quantities);
    const blocked = others.find((g) => overflowingLayers({ ...st, garmentId: g.id }).length || oversizedSides({ ...st, garmentId: g.id }).length);
    if (blocked) {
      st.selectGarment(blocked.id);
      setHint(`У\u00a0модели «${blocked.name}» принт не\u00a0помещается в\u00a0зону печати. Сдвинь или\u00a0уменьши его здесь\u00a0— или\u00a0убери размеры этой модели.`);
      return;
    }
    setAdding(true);
    let failed = false;
    const shots = [{ g: garment, p: price }, ...others.map((g) => ({
      g, p: calcPrice({ method: st.method, bounds: designBounds(g, st.layers), variants: priceVariants(g, st.quantities), currentId: null, runs: runsOf.get(g.id) }),
    }))];
    try {
      if (resumed) await stageRef.current.whenReady(FIRST_FRAME_MS);
      // Холст показывает одну сторону: картинку, не загрузившуюся на другой, он не заметит. Ведём к ней сейчас —
      // иначе о сбое сказала бы только корзина, и без имени слоя.
      const images = shown.flatMap((l) => (l.kind === 'image' && !l.placeholder && sides.includes(l.side) ? [l] : []));
      const broken = images[(await Promise.all(images.map((l) => imageLoads(l.src)))).indexOf(false)];
      if (broken) {
        st.setSide(broken.side);
        st.selectLayer(broken.id);
        setHint(imageFailedHint(broken.fileName));
        return;
      }
      // Файлы для печати и превью собираются потом, в фоне (redux/design-files): клиент их не ждёт, холст не трогаем.
      const designs = await Promise.all(shots.map(({ g, p }) => draftDesign(st, g, p)));
      for (const [i, design] of designs.entries()) {
        const { g, p } = shots[i];
        track('cart_add', { product: g.name, method: st.method, qty: p.qty, order_price: p.total, colors: p.lines.length });
        onAddToCart(design);
      }
      // Ушедшие в корзину размеры обнуляются: иначе следующий вариант положил бы эти модели второй раз.
      if (!initial) for (const g of [garment, ...others]) for (const v of g.variants) useConstructor.getState().clearSizes(v.productId);
      setOrderOpen(false);
      const now = useConstructor.getState();
      if (initial) {
        // Работа режима ушла в корзину — её черновик больше не нужен.
        sent.current = { layers: st.layers, quantities: now.quantities };
        if (draftScope) clearDraft(draftScope);
      } else {
        // Сразу, не дожидаясь паузы автосохранения: со страницы уходят в корзину, а в черновике остались бы
        // размеры, которые уже в ней, — «Продолжить» предложил бы положить их второй раз.
        await saveDraft({ garmentId: now.garmentId, variantId: now.variantId, side: now.side, method: now.method, quantities: now.quantities, layers: now.layers });
      }
    } catch (e) {
      console.error('[constructor] add to cart failed', e);
      failed = true;
    } finally {
      setAdding(false);
    }
    // Холст за время сохранения мог заметить битую картинку: ready() ведёт к ней; иначе — общий текст.
    if (failed && ready()) setHint(SAVE_FAILED_HINT);
  };

  // Холст появился — выполняем отложенное нажатие; не загрузился — снимаем ожидание и говорим, что делать.
  useEffect(() => {
    if (!queued || (!DesignStage && !stageFailed)) return;
    setQueued(false);
    if (DesignStage) addToCart(true);
    else setHint(STAGE_FAILED_HINT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queued, DesignStage, stageFailed]);
  // Ушли на другой шаг или открыли окно — отложенное нажатие больше не к месту: за спиной у окна в корзину не кладём.
  useEffect(() => { setQueued(false); }, [tool, orderOpen, templatesOpen, photosOpen, cropId, chartOpen]);
  useEffect(() => {
    if (!queued) return;
    const t = setTimeout(() => {
      setQueued(false);
      setHint('Редактор всё ещё загружается. Попробуй ещё раз чуть позже.');
    }, QUEUE_WAIT_MS);
    return () => clearTimeout(t);
  }, [queued]);

  // Телефон: строка инструментов под изделием. Без выбора — вещь, цвет и добавление принта; выбран слой — его настройки.
  const group = !selected && st.selectedGroup ? st.selectedGroup : null;
  const shapeable = selected?.kind === 'image' && selected.slot === undefined && !selected.placeholder && !selected.isVector
    && (!selected.mask || selected.mask.kind === 'shape');
  const layerTools: ToolItem[] = selected?.kind === 'text' ? [
    { key: 'edit', label: 'Править', icon: 'text', run: () => st.startTyping(selected.id) },
    { key: 'font', label: 'Шрифт', icon: 'textFont', tool: 'font' },
    { key: 'fill', label: 'Цвет', swatch: selected.fill, tool: 'fill' },
    { key: 'style', label: 'Стиль', icon: 'bold', tool: 'style' },
  ] : selected?.kind === 'image' ? [
    ...(selected.slot !== undefined ? [{ key: 'photo', label: selected.placeholder ? 'Фото' : 'Заменить', icon: 'upload' as const, run: () => pickPhotoFor(selected.id) }] : []),
    ...(!selected.placeholder ? [{ key: 'crop', label: 'Кадр', icon: 'crop' as const, run: () => setCropId(selected.id) }] : []),
    ...(!selected.placeholder && selected.mono !== undefined ? [{ key: 'mono', label: selected.mono ? 'Цвет' : 'Ч/б', icon: 'image' as const, run: () => st.updateLayer(selected.id, { mono: !selected.mono }) }] : []),
    ...(shapeable ? [{ key: 'shape', label: 'Форма', icon: 'star' as const, tool: 'shape' as const }] : []),
    ...(selected.mask?.kind === 'text' ? [{ key: 'word', label: 'Слово', icon: 'text' as const, tool: 'word' as const }] : []),
    { key: 'place', label: 'Место', icon: 'fit', tool: 'place' },
  ] : [{ key: 'group', label: 'Принт', icon: 'brush', tool: 'group' }];
  const tools: ToolItem[] = editing ? [
    { key: 'back', label: 'Назад', icon: 'chevronLeft', run: () => st.selectLayer(null) },
    ...layerTools,
    { key: 'delete', label: 'Удалить', icon: 'trash', danger: true, run: () => (selected ? st.removeLayer(selected.id) : group && st.removeGroup(group)) },
  ] : [
    { key: 'garment', label: 'Вещь', icon: 'tshirt', tool: 'garment' },
    { key: 'color', label: 'Цвет', swatch: hex, tool: 'color' },
    { key: 'image', label: 'Картинка', icon: 'image', run: pickFile },
    { key: 'text', label: 'Текст', icon: 'text', run: addText },
    { key: 'templates', label: 'Принты', icon: 'brush', run: () => setTemplatesOpen(true) },
    ...(sideLayerCount ? [{ key: 'layers', label: 'Слои', icon: 'layers' as const, tool: 'layers' as const }] : []),
  ];
  // Панель открыта, только если её инструмент есть в строке: у другого слоя набор свой.
  const openTool = tools.some((t) => t.tool === tool) ? tool : null;
  const layerTool = !!openTool && !['garment', 'color', 'layers'].includes(openTool);

  const colorOptions = garment && garment.variants.length > 0 && (
    <div className={narrow ? s.colorGrid : s.colors} role="radiogroup" aria-label="Цвет изделия">
      {garment.variants.map((v) => {
        const n = variantQty(st.quantities, v);
        const on = v.productId === st.variantId;
        const count = n > 0 && <span className={s.swatchCount} aria-hidden>{n > 99 ? '99+' : n}</span>;
        return (
          <button
            key={v.productId}
            type="button"
            role="radio"
            aria-checked={on}
            className={narrow ? s.colorOpt : on ? s.swatchActive : s.swatch}
            style={narrow ? undefined : { background: v.hex }}
            title={n ? `${v.colorName}\u00a0— ${n}\u00a0шт\u00a0в\u00a0заявке` : v.colorName}
            aria-label={n ? `${v.colorName}, ${n}\u00a0шт` : v.colorName}
            onClick={() => { st.selectVariant(v.productId); track('color_select', { color: v.colorName }); }}
          >
            {narrow ? <><i style={{ background: v.hex }}>{count}</i><span>{v.colorName}</span></> : count}
          </button>
        );
      })}
    </div>
  );
  const sideTabs = (
    <div className={narrow ? s.sidesFloat : s.sides}>
      {sides.map((side) => (
        <button
          key={side}
          type="button"
          className={side === st.side ? s.tabActive : s.tab}
          title={SIDE_LABEL[side]}
          aria-pressed={side === st.side}
          aria-label={sideHasLayers(st.layers, side) ? `${SIDE_TAB[side]}, есть принт` : undefined}
          onClick={() => { st.setSide(side); track('side_switch', { side }); }}
        >
          {SIDE_TAB[side]}
          {sideHasLayers(st.layers, side) && <i className={s.dot} aria-hidden />}
        </button>
      ))}
    </div>
  );
  const historyBtns = (
    <div className={s.history} role="group" aria-label="История">
      <button type="button" onClick={st.undo} disabled={!undoable} aria-label="Отменить" title="Отменить (Ctrl+Z)"><Icon name="undo" size={18} stroke={2} /></button>
      <button type="button" onClick={st.redo} disabled={!redoable} aria-label="Повторить" title="Повторить (Ctrl+Shift+Z)"><Icon name="redo" size={18} stroke={2} /></button>
    </div>
  );
  const catalogState = st.garments.length ? null : catalogFailed ? (
    <div className={s.catalogError} role="alert">
      <p className={s.err}>Каталог не&nbsp;загрузился. Проверь интернет и&nbsp;попробуй ещё раз.</p>
      <button type="button" className={s.btn} onClick={() => setCatalogTry((n) => n + 1)}>Загрузить заново</button>
    </div>
  ) : <p className={s.muted}>Загружаем каталог…</p>;
  const weakWarn = weak && garment && weakQuality !== 'ok' && (
    <p className={weakQuality === 'low' ? s.warnLow : s.warn} role="status" data-testid="quality-warn">
      {/* Картинка может лежать не на той стороне, что открыта: называем сторону, если их несколько. */}
      {sidesFor(garment).length > 1 && <b>{SIDE_LABEL[weak.side]}. </b>}
      {qualityMessage(weakQuality, weak.dpi)}
    </p>
  );

  return (
    <div
      ref={appRef} className={s.app} data-editing={selected || st.selectedGroup ? '' : undefined} data-kb={kb ? '' : undefined}
      aria-busy={adding || undefined}
    >
      <StepGuide active={guideActive} done={(n) => (n === 1 ? picked || hasDesign : n === 2 && hasDesign)} onStep={showStep} />

      {/* Изделие (компьютер; на телефоне — панель «Вещь») */}
      {!narrow && (
        <section ref={leftRef} className={`${s.panel} ${s.left}`} data-section="garment" data-lock="">
          <h2 className={s.h}><span className={s.hNum} aria-hidden>1</span>Вещь</h2>
          {catalogState}
          <GarmentPicker garments={st.garments} garmentId={st.garmentId} onSelect={st.selectGarment} linked={linked}>
            {variant && (
              <div ref={sizesRef} className={s.sizesBlock} data-section="sizes">
                <SizesPanel variant={variant} price={price} onSizeChart={() => setChartOpen(true)} need={needSizes} card />
              </div>
            )}
          </GarmentPicker>
        </section>
      )}

      {/* Холст */}
      <main className={s.center} data-canvas-zoom="" data-lock="">
        {/* Телефон: шапка сайта спрятана (page.module.css) — вместо неё строка конструктора: назад, модель и цвет, корзина */}
        {narrow && (
          <div className={s.topBar}>
            <button type="button" className={s.topBtn} aria-label="Назад" onClick={() => (history.length > 1 ? history.back() : location.assign('/'))}>
              <Icon name="chevronLeft" size={22} />
            </button>
            <p className={s.topTitle}>
              <b>{garment?.name ?? 'Конструктор'}</b>
              {variant && <span>{[variant.colorName, variant.composition].filter(Boolean).join(', ')}</span>}
            </p>
            <Link href="/cart" className={s.topBtn} aria-label={`Корзина, товаров: ${cartCount}`}>
              <Icon name="bag" size={22} />
              {cartCount > 0 && <span className={s.topCount} aria-hidden>{cartCount}</span>}
            </Link>
          </div>
        )}
        {!narrow && sideTabs}
        <div
          className={dragOver ? s.stageDrop : s.stage}
          onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true); } }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false); }}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            // Брошенный файл — новый слой: место под фото могло остаться от выбора файла, закрытого без выбора.
            replaceId.current = null;
            onFile(e.dataTransfer.files?.[0]);
          }}
        >
          {DesignStage ? (
            <DesignStage
              apiRef={stageRef}
              empty={{ onUpload: pickFile, dragging: dragOver }}
              zoom={zoom}
              insetBottom={narrow && !kb ? dockOverlap : 0}
              onZoom={setZoom}
              focus={narrow && !!st.selectedLayerId}
              onCrop={setCropId}
              onImageError={(id) => {
                const l = useConstructor.getState().layers.find((x) => x.id === id);
                if (l?.kind === 'image') setHint(imageFailedHint(l.fileName));
              }}
            />
          ) : stageFailed ? (
            <div className={s.stageError} role="alert">
              {stageFails < RELOAD_AFTER_FAILS ? (
                <>
                  <p className={s.err}>Редактор не&nbsp;загрузился. Проверь интернет и&nbsp;попробуй ещё раз.</p>
                  <button type="button" className={s.btn} onClick={mountStage}>Загрузить заново</button>
                </>
              ) : (
                <>
                  <p className={s.err}>Редактор не&nbsp;загрузился. Обнови страницу.</p>
                  <button type="button" className={s.btn} onClick={() => window.location.reload()}>Обновить страницу</button>
                </>
              )}
            </div>
          ) : (
            <div className={s.stub}>Загружаем редактор…</div>
          )}
          {dragOver && <div className={s.dropHint}>Отпусти файл, чтобы добавить</div>}
          {/* Фото выбранной модели из каталога — в углу поля, где обычно пусто */}
          {garment && photosOf(garment).length > 0 && !(narrow && st.selectedLayerId) && (
            <button ref={photosBtn} type="button" className={s.livePhotos} onClick={() => setPhotosOpen(true)} aria-label={`Фото вживую: ${garment.name}`}>
              <Icon name="image" size={18} />
              <span>Фото вживую</span>
            </button>
          )}
          {/* Телефон: отмена — в левом верхнем углу поля, стороны — внизу поверх изделия */}
          {narrow && historyBtns}
          {narrow && !editing && !openTool && sides.length > 1 && sideTabs}
        </div>
        {/* Компьютер: панель под холстом — история слева, цвет по центру, масштаб справа. */}
        {!narrow && (
          <div className={s.toolbar}>
            {historyBtns}
            {colorOptions && <div className={s.colorBar}>{colorOptions}</div>}
            <div className={s.zoom} role="group" aria-label="Масштаб">
              <button type="button" onClick={() => setZoom((z) => Math.max(1, z / ZOOM_STEP))} disabled={zoom <= 1} aria-label="Уменьшить" title="Уменьшить"><Icon name="minus" size={16} stroke={2} /></button>
              <button type="button" className={s.zoomValue} onClick={() => setZoom(1)} disabled={zoom === 1} aria-label="Сбросить масштаб" title="Сбросить масштаб">{Math.round(zoom * 100)}%</button>
              <button type="button" onClick={() => setZoom((z) => Math.min(MAX_USER_ZOOM, z * ZOOM_STEP))} disabled={zoom >= MAX_USER_ZOOM} aria-label="Увеличить" title="Увеличить"><Icon name="plus" size={16} stroke={2} /></button>
            </div>
          </div>
        )}
      </main>

      {narrow ? (
        /* Телефон: панель открытого инструмента, строка инструментов, итог */
        <div className={s.dock}>
          {openTool && (
            <div className={s.toolPanel} data-tool={openTool} data-section="tool" data-lock="">
              {openTool === 'garment' && (
                <>
                  {catalogState}
                  <GarmentPicker garments={st.garments} garmentId={st.garmentId} onSelect={st.selectGarment} linked={linked} />
                </>
              )}
              {openTool === 'color' && colorOptions}
              {openTool === 'layers' && <LayersPanel embedded hex={hex} onReplacePhoto={pickPhotoFor} onCrop={setCropId} />}
              {layerTool && (
                <DesignPanel
                  stage={stageRef} fileError={fileError} onUpload={pickFile} onAddText={addText}
                  onTemplates={() => setTemplatesOpen(true)} onReplacePhoto={pickPhotoFor} onMaskText={setMaskText}
                  onCrop={setCropId} onShape={setShape} onGroupWord={setGroupWord}
                />
              )}
            </div>
          )}
          {fileError && !layerTool && <p className={s.dockErr} role="alert">{fileError}</p>}
          <nav className={s.tools} aria-label={editing ? 'Настройки принта' : 'Инструменты'} data-lock="">
            {tools.map((t) => (
              <button
                key={t.key} type="button" className={t.danger ? s.toolDanger : s.toolBtn}
                aria-pressed={t.tool ? openTool === t.tool : undefined}
                onClick={() => (t.run ? t.run() : setTool((cur) => (cur === t.tool ? null : t.tool ?? null)))}
              >
                {t.swatch ? <i className={s.toolSwatch} style={{ background: t.swatch }} /> : t.icon && <Icon name={t.icon} size={22} />}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
          {/* Итог — когда панель изделия закрыта: иначе изделию над ней почти не остаётся места */}
          {!editing && !openTool && (
            <OrderFooter
              price={price} more={more} hasDesign={hasDesign} blocked={blocked} onAddToCart={openOrder} adding={adding || queued}
              stepLabel={hasDesign && !blocked ? addLabel ?? 'В\u00a0корзину' : undefined}
            />
          )}
        </div>
      ) : (
        <aside className={`${s.panel} ${s.right}`} data-editing={selected || st.selectedGroup ? '' : undefined}>
          {/* Дизайн: содержимое зависит от выбранного слоя */}
          <section ref={designRef} className={s.section} data-section="design" data-lock="">
            <DesignPanel
              stage={stageRef} fileError={fileError} onUpload={pickFile} onAddText={addText}
              onTemplates={() => setTemplatesOpen(true)} onReplacePhoto={pickPhotoFor} onMaskText={setMaskText}
              onCrop={setCropId} onShape={setShape} onGroupWord={setGroupWord}
            />
          </section>

          {/* Слои */}
          <section ref={layersRef} className={s.section} data-section="layers" data-collapsed={layersOpen ? undefined : ''} data-lock="">
            <div className={s.summary}>
              <SumRow title="Слои" meta={sideLayerCount ? `${sideLayerCount} на\u00a0стороне` : 'пусто'} onClick={() => finishTo('layers')} />
            </div>
            <div className={s.full}>
              <LayersPanel hex={hex} open={layersOpen} onToggle={() => setLayersOpen((v) => !v)} onReplacePhoto={pickPhotoFor} onCrop={setCropId} />
            </div>
          </section>

          {/* Заказ: нанесение и цена (размеры — в левой колонке) */}
          <section ref={orderRef} className={s.section} data-section="order" data-lock="">
            <div className={s.summary}>
              <SumRow title="Нанесение" meta={methodName} onClick={() => finishTo('order')} />
            </div>
            <div className={s.full}>
              <MethodPicker />
              {weakWarn}
              <PriceCard price={price} />
            </div>
          </section>

          <div className={o.bottom}>
            <LeadTimeNote value={lead} />
            <OrderFooter price={price} more={more} hasDesign={hasDesign} blocked={blocked} onAddToCart={() => addToCart()} adding={adding || queued} addLabel={addLabel} />
          </div>
        </aside>
      )}

      <input
        ref={fileRef} type="file" hidden accept={ACCEPT_ATTR}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          const slotId = replaceId.current;
          e.target.value = '';
          replaceId.current = null;
          if (slotId && files.length) loadPhotos(files, slotId);
          else onFile(files[0]);
        }}
      />

      {/* Телефон: окно заказа — размеры, нанесение, итог и кнопка «В корзину» */}
      {narrow && orderOpen && (
        <div className={s.orderBg} onClick={(e) => { if (e.target === e.currentTarget) setOrderOpen(false); }}>
          <div ref={orderDialog} className={s.orderSheet} role="dialog" aria-modal="true" aria-labelledby="order-title">
            <div className={s.orderHead} data-lock="">
              <p className={s.orderTitle} id="order-title">
                <b>{garment?.name}</b>
                {variant && <span>{[variant.colorName, methodName].filter(Boolean).join(', ')}</span>}
              </p>
              <button type="button" className={s.topBtn} aria-label="Закрыть" onClick={() => setOrderOpen(false)}>
                <Icon name="close" size={22} />
              </button>
            </div>
            <div className={s.orderBody} data-section="order" data-lock="">
              <div ref={sizesRef} className={s.orderSizes}>
                <SizesPanel variant={variant} price={price} onSizeChart={() => setChartOpen(true)} need={needSizes} />
              </div>
              <MethodPicker />
              {weakWarn}
              <PriceCard price={price} />
            </div>
            <div className={o.bottom}>
              <LeadTimeNote value={lead} />
              <OrderFooter price={price} more={more} hasDesign={hasDesign} blocked={blocked} onAddToCart={() => addToCart()} adding={adding || queued} addLabel={addLabel} />
            </div>
          </div>
        </div>
      )}

      {children}
      {draftGate === 'ask' && draft && (
        <DraftPrompt
          draft={draft}
          onNew={() => { clearDraft(); setDraft(null); openLinked(); setDraftGate('open'); }}
          linkedName={linkedFound()?.garment.name}
          onContinue={() => restoreImages(draft).then((d) => {
            openDraft(d);
            // Черновик на той же вещи, что и ссылка: размеры со страницы товара всё равно ставим
            const found = linkedFound();
            if (found && d.variantId === found.variant.productId) applyLinkSizes(found.variant);
          })}
        />
      )}
      {(converting || hint) && <div className={s.notice} role="status">{converting ? 'Обрабатываем фото…' : hint?.text}</div>}
      {templatesOpen && <TemplatePicker hex={hex} onClose={() => setTemplatesOpen(false)} />}
      {photosOpen && garment && (
        <ModelInfo garment={garment} onClose={() => { setPhotosOpen(false); requestAnimationFrame(() => photosBtn.current?.focus()); }} />
      )}
      {cropLayer && garment && (
        <CropEditor
          src={cropLayer.src} flipX={cropLayer.flipX} flipY={cropLayer.flipY} crop={cropLayer.crop} lockedAspect={cropLayer.slot ?? cropShape?.aspect} shape={cropShape} overlay={cropOverlay}
          onClose={() => setCropId(null)}
          onApply={(crop, src) => {
            st.updateLayer(cropLayer.id, applyCrop(cropLayer, crop, src, areaAspect(garment, cropLayer)));
            track('image_crop', { slot: cropLayer.slot !== undefined });
            setCropId(null);
          }}
        />
      )}
      {sizeChartOf && <SizeChartModal chart={sizeChartOf} open={chartOpen} onClose={() => setChartOpen(false)} />}
    </div>
  );
}

/** Фокус в поле конструктора, которое открывает экранную клавиатуру: ползунок, галочка, выбор цвета и файла её не открывают. */
function typingIn(app: HTMLElement | null) {
  const field = document.activeElement;
  return !!field && !!app?.contains(field)
    && field.matches('textarea, input:not([type=range], [type=checkbox], [type=radio], [type=color], [type=file])');
}

/**
 * Показывает раздел в начале его панели. scrollIntoView прокрутил бы и страницу: шапка сайта и шаги уезжали вверх.
 * Если панель не прокручивается (на телефоне вкладка прокручивается сама), ничего не делает.
 */
function scrollInPanel(el: HTMLElement | null) {
  const box = el && scrollingParent(el.parentElement);
  if (!el || !box) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top, behavior: reduce ? 'auto' : 'smooth' });
}

/** Ближайший предок, который действительно прокручивается. Обёртка с display: contents (.right на телефоне) не в счёт: у неё нет высоты. */
function scrollingParent(el: HTMLElement | null): HTMLElement | null {
  if (!el) return null;
  return el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY) ? el : scrollingParent(el.parentElement);
}

/** Модели, кроме открытой, у которых набраны размеры, — в порядке каталога. */
export function orderedElsewhere(garments: Garment[], openId: string, quantities: Record<string, Record<string, number>>): Garment[] {
  return garments.filter((g) => g.id !== openId && g.variants.some((v) => variantQty(quantities, v) > 0));
}
