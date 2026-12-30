'use client';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { flushSync } from 'react-dom';
import { useStore } from 'react-redux';
import { useAppSelector, useAppDispatch } from '@/redux/redux-hooks';
import { actions as cartActions } from '@/redux/cart-slice/cart.slice';
import { clearSavedCart } from '@/redux/cart-persist';
import type { RootState } from '@/redux/store';
import { useDesignPrices, useLeadTime } from '@/features/constructor/cart/useDesignPrice';
import { blurrySides, buildDesignOrder, issueNumber, sendDesignOrder, TooManyOrders } from '@/features/constructor/cart/sendDesign';
import { onUploads, preloaded, preloadFiles, type Preloaded, type UploadProgress } from '@/features/constructor/cart/uploader';
import { useAlreadyInOrder } from '@/features/constructor/cart/sameContent';
import type { LowQualityChoice } from '@/features/constructor/model/quality';
import { flushFailedOrder, resolveFailedOrder, signalFailedOrder, type FailedOrderSignal } from './failed-order';
import { flushFailures, reportFailure, type Failure, type FailureStage } from './failure-report';
import { deleteDesignAssets, getAsset } from '@/features/constructor/cart/assets';
import { designsWithFiles } from '@/redux/design-files';
import type { CartDesign } from '@/features/constructor/cart/types';
import { designPromoTotal } from '@/features/constructor/cart/promocode';
import { methodsLabel, mixedMethods, SIDE_LABEL, sideMethod } from '@/features/constructor/model/types';
import { productPhotoSources } from '../utils/product-photos';
import type { OrderContacts } from '@/features/constructor/model/types';
import { LEAD_TIME } from '@/features/constructor/config/lead-time';
import { ORDER_NOTES } from '@/features/constructor/config/order-notes';
import { PROMO_TEXT, promoAppliesTo } from '@/features/constructor/config/promo';
import { track } from '@/features/constructor/analytics/events';
import MainUserData, { type TCheckoutErrors } from '@/components/pages-components/checkout-page/main-user-data/main-user-data';
import CartCatalogSync from '@/components/pages-components/cart-page/cart-catalog-sync/cart-catalog-sync';
import { useCdek } from '@/components/pages-components/checkout-page/delivery-data/use-cdek';
import DeliveryData from '@/components/pages-components/checkout-page/delivery-data/delivery-data';
import { CartEmpty, CartLoading } from '@/components/pages-components/cart-page/cart-state/cart-state';
import { checkoutOrderObjectCreateFunc, deliveryCity, deliveryPrice, getPreviewArrFunc, itemPrintUnitPrice, orderPricing, positionTotals } from '../utils/cart-utils';
import { pickupLine } from '@/features/constructor/config/pickup';
import { useCreateOrderMutation, usePromocodeValidationMutation } from '@/api/api';
import { rub } from '@/components/catalog/data';
import { Icon } from '@/features/constructor/ui/icons';
import { MAX_ORDER_ITEMS } from '@/features/constructor/config/order-limits';
import { isStale } from '@/features/constructor/config/print-files';
import { PrintFilesField } from '@/features/constructor/ui/PrintFilesField';
import { telegramNick } from '../utils/telegram';
import { emailSuggestion } from '../utils/email';
import { readRoistatVisitId } from '@/components/shared-components/telegram-link/telegram-link';
import { trackPurchase } from '@/components/site/analytics';
import type { TCartState } from '@/redux/cart-slice/cart.slice';
import type { ICatalogPrice } from '../utils/types';
import ConsentField from '@/components/site/consent-field/consent-field';
import Amount from '@/components/pages-components/cart-page/amount';
import { clearOrderSummary, clearSent, readSent, saveOrderNumbers, saveOrderSummary, saveSent, type OrderSummary, type SentOrders } from './sent-orders';
import OrderFiles from './order-files';
import styles from './page.module.css';
import summary from '@/components/pages-components/cart-page/cart-summary/cart-summary.module.css';
import form from '@/components/pages-components/checkout-page/form/form.module.css';

/** Суммы товаров каталога для покупателя: от сервера, если заказ принят и сервер их вернул, иначе из корзины. */
const catalogPrice = (cart: TCartState, done: SentOrders): ICatalogPrice =>
  done.catalogPrice ?? { items: positionTotals(cart), shipping: deliveryPrice(cart) };

const catalogTotal = ({ items, shipping }: ICatalogPrice) => items.reduce((sum, item) => sum + item.discounted, shipping ?? 0);

/**
 * Письмо покупателю со всем заказом (api/orders/confirm). Переход на «Спасибо» его не ждёт: keepalive доносит запрос
 * и после ухода со страницы, а повтор того же оформления сервер второй раз не отправит.
 */
const sendConfirmation = (cart: TCartState, done: SentOrders, delivery: OrderSummary['delivery']) => {
  const order = cart.order ?? [];
  const totals = catalogPrice(cart, done).items;
  void fetch('/api/orders/confirm', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: cart.userData.email.trim(),
      designs: [...new Set(done.designs.values())],
      catalog: done.catalog && order.length ? {
        id: done.catalog,
        number: done.catalogNumber,
        items: order.map((elem, i) => ({
          productId: elem.item._id,
          sizes: Object.fromEntries(elem.item.sizes.filter((s) => (s.userQty ?? 0) > 0).map((s) => [s.name, s.userQty])),
          prints: getPreviewArrFunc(elem.prints).length,
          total: totals[i].discounted,
          fullTotal: totals[i].full,
        })),
      } : null,
      delivery,
    }),
  }).catch(() => undefined);
};

/** Доставка для письма и страницы «Спасибо». Без товаров каталога СДЭК не считается, при сбое — тоже: цену назовёт менеджер. */
const deliverySummary = (cart: TCartState, shipping: number | null): OrderSummary['delivery'] => {
  if (!cart.isDelivery) return { kind: 'pickup', text: pickupLine(), price: 0 };
  const text = ['СДЭК', deliveryCity(cart), cart.deliveryParams.validDeliveryPoint?.name].filter(Boolean).join(', ');
  return { kind: 'delivery', text, price: cart.order?.length ? shipping : null };
};

const sizesText = (sizes: Array<[string, number]>) => sizes.map(([size, n]) => `${size}×${n}`).join(', ');

/** Превью изделия с принтом для «Спасибо»: картинки изделий удаляются вместе с корзиной, поэтому — уменьшенной копией. */
async function previewThumb(asset: string | undefined): Promise<string | undefined> {
  const blob = asset ? await getAsset(asset) : undefined;
  if (!blob) return undefined;
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 192 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/webp', 0.85);
}

/** Состав заказа для страницы «Спасибо» — тот же, что в письме покупателю. */
async function orderSummary(
  cart: TCartState, designs: CartDesign[], designPrices: Array<CartDesign['price']>, designTotals: number[],
  totals: ICatalogPrice['items'], delivery: OrderSummary['delivery'], total: number,
): Promise<OrderSummary> {
  const designItems = await Promise.all(designs.map(async (design, i) => ({
    name: `${design.garment.name} — свой принт`,
    details: [
      ...designPrices[i].lines.map((line) => `${line.color}: ${sizesText(line.sizes)}`),
      `Печать ${methodsLabel(design.method, design.sides)}: ${design.sides.map((side) => `${SIDE_LABEL[side].toLowerCase()}${mixedMethods(design.method, design.sides) ? ` ${sideMethod(design.method, side).toUpperCase()}` : ''}`).join(', ')}`,
    ],
    qty: designPrices[i].qty,
    total: designTotals[i],
    fullTotal: designPrices[i].total > designTotals[i] ? designPrices[i].total : undefined,
    image: await previewThumb(design.previews.find((p) => p.side === 'front')?.asset ?? design.previews[0]?.asset).catch(() => undefined),
  })));
  const catalogItems = (cart.order ?? []).map((elem, i) => {
    const { full, discounted } = totals[i];
    const prints = getPreviewArrFunc(elem.prints).length;
    const sizes = sizesText(elem.item.sizes.filter((s) => (s.userQty ?? 0) > 0).map((s): [string, number] => [s.name, s.userQty ?? 0]));
    return {
      name: elem.item.name,
      details: [elem.item.color ? `${elem.item.color}: ${sizes}` : sizes, ...(prints ? [`Печать: ${prints} ${prints === 1 ? 'место' : 'места'}`] : [])],
      qty: elem.item.sizes.reduce((sum, size) => sum + (size.userQty ?? 0), 0),
      total: discounted,
      fullTotal: full > discounted ? full : undefined,
      image: productPhotoSources(elem.item, 0).cdnPhoto,
    };
  });
  return { items: [...designItems, ...catalogItems], delivery, total };
}

type TPromo = 'idle' | 'invalid' | 'error';

/** Почему не ушло изделие с принтом: повтор поможет при сбое связи и когда не собрались файлы печати (files). rejected — сервер не принял содержимое заявки. */
type TFailReason = 'network' | 'asset' | 'files' | 'catalog' | 'rate' | 'rejected';
const failReason = (err: unknown): TFailReason => {
  if (err instanceof TooManyOrders) return 'rate';
  const code = err instanceof Error ? err.message : '';
  if (code === 'asset_missing') return 'asset';
  if (code === 'files_failed') return 'files';
  if (code === 'order_rejected') return 'rejected';
  return ['catalog_changed', 'garment_missing', 'no_sizes'].includes(code) ? 'catalog' : 'network';
};

/** Бэкенд каталога (api.pnhd.ru) не принял заказ: статус и текст его ответа — для журнала сбоев. */
class CatalogOrderFailed extends Error {
  constructor(public status: number | undefined, public detail: string) {
    super('catalog_order');
  }
}

const catalogFailure = (error: unknown) => {
  const e = (error ?? {}) as { status?: unknown; data?: unknown; error?: unknown };
  const data = e.data as { message?: unknown } | string | undefined;
  const detail = typeof data === 'string' ? data : typeof data?.message === 'string' ? data.message : JSON.stringify(e.data ?? e.error ?? e.status ?? '');
  return new CatalogOrderFailed(typeof e.status === 'number' ? e.status : undefined, String(detail).slice(0, 300));
};

/** Отчёт о сбое для журнала сервера: код ошибки, статус ответа и текст ответа api.pnhd.ru. */
const failureOf = (stage: FailureStage, err: unknown, number?: string): Failure => ({
  stage,
  code: err instanceof Error ? err.message.slice(0, 100) || err.name : String(err).slice(0, 100),
  status: err instanceof CatalogOrderFailed ? err.status : Number(/_(\d{3})$/.exec(err instanceof Error ? err.message : '')?.[1]) || undefined,
  detail: err instanceof CatalogOrderFailed ? err.detail : undefined,
  number,
});

/** Что студии нужно, чтобы связаться с покупателем и оформить сорвавшийся заказ вручную. */
const failedSignal = (
  cart: TCartState, designs: CartDesign[], designPrices: Array<CartDesign['price']>, done: SentOrders, total: number, err: unknown, failure: Failure,
): FailedOrderSignal => ({
  name: `${cart.userData.name.trim()} ${cart.userData.surname.trim()}`,
  phone: cart.userData.phone,
  email: cart.userData.email.trim(),
  telegram: telegramNick(cart.userData.telegram) ?? '',
  delivery: deliverySummary(cart, null).text,
  items: [
    ...designs.map((design, i) =>
      `${design.garment.name} — свой принт, ${designPrices[i].lines.map((line) => `${line.color}: ${sizesText(line.sizes)}`).join('; ')}`),
    ...(cart.order ?? []).map((elem) => {
      const sizes = sizesText(elem.item.sizes.filter((s) => (s.userQty ?? 0) > 0).map((s): [string, number] => [s.name, s.userQty ?? 0]));
      return `${[elem.item.name, elem.item.color].filter(Boolean).join(', ')}: ${sizes}`;
    }),
  ],
  total,
  reason: failReason(err),
  code: [failure.stage, failure.code, failure.status, failure.detail, failure.number].filter(Boolean).join(', '),
  accepted: [...new Set([...(done.catalog ? [done.catalogNumber ?? done.catalog] : []), ...done.designs.values()])],
});

const MB = 1024 * 1024;
/** «22,7 из 55,2 МБ» */
const megabytes = ({ loaded, total }: UploadProgress) =>
  `${[loaded, total].map((n) => (n / MB).toFixed(1).replace('.', ',')).join('\u00a0из\u00a0')}\u00a0МБ`;

const plural = new Intl.PluralRules('ru');
const minutesLabel = (n: number) => {
  const form = plural.select(n);
  return `${n}\u00a0${form === 'one' ? 'минуту' : form === 'few' ? 'минуты' : 'минут'}`;
};

/** Бэкенд каталога хранит «Фамилия Имя» одной строкой до 40 знаков; длиннее — заказ не сохранится. */
const OWNER_NAME_MAX = 40;
/** Подсказку об опечатке за это время не прочесть: нажатие раньше — вторая половина двойного, а не ответ на подсказку. */
const DOUBT_READ_MS = 1000;

// Порядок — как поля на странице: фокус уходит на первое неверное.
const FIELD_IDS: Record<keyof TCheckoutErrors, string> = {
  name: 'checkout-name',
  surname: 'checkout-surname',
  phone: 'checkout-phone',
  telegram: 'checkout-telegram',
  email: 'checkout-email',
  city: 'checkout-city',
  point: 'checkout-point',
  feedback: 'checkout-feedback',
  printFiles: 'checkout-print-files',
  lowQuality: 'checkout-low-quality',
  promo: 'checkout-promo',
  agree: 'checkout-agree',
};

/**
 * feedback: null — отзыв не нужен (нет изделия по акции), строка — обязателен.
 * lowQuality: undefined — нечётких картинок нет, null — есть, а выбора нет.
 * cdek: чего СДЭК не отдал — то не обязательно, доставку рассчитает менеджер.
 */
const validate = (
  cart: TCartState, agree: boolean, feedback: string | null, lowQuality: LowQualityChoice | null | undefined,
  cdek: Pick<ReturnType<typeof useCdek>, 'noCities' | 'noPoints' | 'noPrice'>,
): TCheckoutErrors => {
  const { userData, isDelivery, deliveryParams } = cart;
  // Доставку СДЭК считаем по товарам каталога; без них её рассчитает менеджер.
  const waitingPrice = isDelivery && Boolean(cart.order?.length) && deliveryParams.validCityTo && (deliveryParams.validDeliveryPoint || cdek.noPoints)
    && !cdek.noPrice && deliveryPrice(cart) === null;
  return {
    ...(userData.name.trim().length >= 2 ? {} : { name: 'Укажи имя' }),
    ...(userData.surname.trim().length < 2
      ? { surname: 'Укажи фамилию' }
      : `${userData.surname} ${userData.name}`.length > OWNER_NAME_MAX
        ? { surname: `Имя и\u00a0фамилия вместе\u00a0— не\u00a0длиннее ${OWNER_NAME_MAX - 1} знаков` }
        : {}),
    ...(userData.phone.replace(/\D/g, '').length === 11 ? {} : { phone: 'Введи телефон полностью' }),
    ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userData.email.trim()) ? {} : { email: 'Проверь адрес почты' }),
    ...(!userData.telegram.trim() || telegramNick(userData.telegram) ? {} : { telegram: 'Ник\u00a0— от\u00a05 знаков: латиница, цифры и\u00a0_' }),
    ...(!isDelivery || deliveryParams.validCityTo ? {}
      : !cdek.noCities ? { city: 'Выбери город из\u00a0подсказок' }
      : deliveryCity(cart).length < 2 ? { city: 'Укажи город' } : {}),
    ...(isDelivery && deliveryParams.validCityTo && !deliveryParams.validDeliveryPoint && !cdek.noPoints
      ? { point: 'Выбери пункт выдачи' }
      : {}),
    ...(waitingPrice ? { point: 'Дождись расчёта доставки' } : {}),
    ...(feedback === null || feedback.trim() ? {} : { feedback: PROMO_TEXT.commentError }),
    ...(lowQuality === null ? { lowQuality: 'Выбери, как печатать' } : {}),
    // Код в поле без «Применить» скидки не даёт: молча оформить заказ без неё нельзя.
    ...(cart.user_promocode.trim() && !cart.validPromoCode.name ? { promo: 'Нажми «Применить» или\u00a0очисти поле' } : {}),
    ...(agree ? {} : { agree: 'Отметь согласие на\u00a0обработку персональных данных, иначе заказ не\u00a0отправить' }),
  };
};

/** Контакты и доставка из оформления — для заявки на изделие из конструктора. */
const designContacts = (cart: TCartState, catalogOrderId: string | undefined, feedback: string, filesInOrder?: string, partNote?: string): OrderContacts => {
  const { userData, isDelivery, deliveryParams } = cart;
  const point = deliveryParams.validDeliveryPoint;
  return {
    name: `${userData.name.trim()} ${userData.surname.trim()}`,
    phone: userData.phone.trim(),
    email: userData.email.trim(),
    telegram: telegramNick(userData.telegram) ?? '',
    delivery: isDelivery ? 'delivery' : 'pickup',
    city: isDelivery ? deliveryCity(cart) : '',
    address: isDelivery && point ? `пункт СДЭК ${point.code}: ${point.name}` : '',
    // Смешанный заказ — две записи (adr/0001): менеджер связывает их по номеру.
    comment: [
      feedback.trim() && `${PROMO_TEXT.commentLabel}: ${feedback.trim()}`,
      partNote,
      catalogOrderId && ORDER_NOTES.withCatalog(catalogOrderId),
      filesInOrder && ORDER_NOTES.filesIn(filesInOrder),
    ].filter(Boolean).join('\n'),
    consent: true,
  };
};

/** Варианты для картинки ниже 150 dpi: первый — то, что советуем. Цену правки не называем — её скажет менеджер. */
const LOW_QUALITY_CHOICES: Array<{ value: LowQualityChoice; title: string; note: string }> = [
  { value: 'help', title: 'Студия поможет с\u00a0файлом', note: 'Менеджер свяжется и\u00a0подскажет, как сделать картинку чётче' },
  { value: 'as_is', title: 'Печатать как\u00a0есть', note: 'Принт выйдет менее чётким, чем на\u00a0экране' },
];

const CheckoutPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const cart = useAppSelector((state) => state.cart);
  const { items: designs, hydrated: designsReady } = useAppSelector((store) => store.cartDesigns);
  const designPrices = useDesignPrices(designs);
  const cdek = useCdek();
  const { isDelivery, deliveryParams, user_promocode, validPromoCode } = cart;
  const lead = useLeadTime(designs);
  const designTotal = designPrices.reduce((sum, p) => sum + p.total, 0);
  // Промокод действует на весь чек: изделия со своим принтом — по той же формуле, что у сервера при приёме заявки.
  const designTotals = designPrices.map((p, i) => designPromoTotal(p.total, validPromoCode, designs[i].garment.type));
  const designDiscounted = designTotals.reduce((sum, n) => sum + n, 0);
  const hydrated = cart.hydrated && designsReady;
  const order = cart.order ?? [];
  const [agree, setAgree] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [printFiles, setPrintFiles] = useState<File[]>([]);
  const [filesOpen, setFilesOpen] = useState(false);
  const alreadyInOrder = useAlreadyInOrder(designs, printFiles);
  /** Скрытое поле фокус не примет: сначала раскрываем. */
  const focusPrintFiles = () => {
    flushSync(() => setFilesOpen(true));
    document.getElementById(FIELD_IDS.printFiles)?.focus();
  };
  const [lowQuality, setLowQuality] = useState<LowQualityChoice | null>(null);
  const blurry = designs.flatMap((design) => blurrySides(design).map(({ side, dpi }) =>
    `${designs.length > 1 ? `${design.garment.name}, ` : ''}${SIDE_LABEL[side].toLowerCase()}\u00a0— ${dpi}\u00a0dpi`));
  // Акция: изделие из конструктора дешевле — отзыв о конструкторе обязателен (config/promo.ts).
  const feedbackNeeded = designs.some((design) => promoAppliesTo(design.garment.type));
  const [errors, setErrors] = useState<TCheckoutErrors>({});
  // Почта, из-за которой отправку уже остановили подсказкой об опечатке. Нажали ещё раз с ней же — адрес верный.
  const [doubted, setDoubted] = useState<{ email: string; at: number } | null>(null);
  const [failed, setFailed] = useState<'none' | 'all' | 'designs'>('none');
  const [reason, setReason] = useState<TFailReason>('network');
  // Через сколько минут сервер снова примет заявку (при reason === 'rate').
  const [retryMinutes, setRetryMinutes] = useState(0);
  const [promo, setPromo] = useState<TPromo>('idle');
  const [pending, setPending] = useState(false);
  /** Файлы изделий ещё собираются в фоне: заказ их ждёт. */
  const [preparing, setPreparing] = useState(false);
  /** Сколько заявки ушло на сервер; после обрыва остаётся — по нему видно, где оборвалось. */
  const [upload, setUpload] = useState<UploadProgress | null>(null);
  /** Файлы, которые грузятся заранее, пока покупатель заполняет контакты. */
  const [early, setEarly] = useState<Preloaded>({ done: 0, total: 0 });
  useEffect(() => onUploads(() => setEarly((was) => {
    const now = preloaded();
    return now.done === was.done && now.total === was.total ? was : now;
  })), []);
  useEffect(() => {
    if (designsReady) preloadFiles(designs, printFiles);
  }, [designs, designsReady, printFiles]);
  // Ушли с оформления, пока готовились файлы: заказ за спиной у покупателя не отправляем.
  const leaving = useRef<AbortController>();
  useEffect(() => {
    const controller = new AbortController();
    leaving.current = controller;
    return () => controller.abort();
  }, []);
  const sending = useRef(false);
  // Что уже принято: повтор после сбоя шлёт только остальное, а не второй заказ.
  const sent = useRef<SentOrders | null>(null);
  const [createOrder, { isLoading }] = useCreateOrderMutation();
  const [validatePromocode, { isLoading: isPromoLoading, reset: resetPromo }] = usePromocodeValidationMutation();

  // Отчёты о сбоях, которые не ушли из-за обрыва связи, досылаем при открытии оформления и когда связь вернулась.
  useEffect(() => {
    const flush = () => {
      void flushFailures();
      flushFailedOrder();
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, []);

  useEffect(() => {
    return () => {
      dispatch(cartActions.setDelivery(false));
      dispatch(cartActions.resetValidCity());
      dispatch(cartActions.resetValidDeliveryPoint());
      dispatch(cartActions.setCdekCitySearchUserQuery(''));
      dispatch(cartActions.setDeliveryPrice(0));
    };
  }, [dispatch]);

  const { total, discounted, shipping: delivery, freeShipping } = orderPricing(cart);
  const deliveryText = !isDelivery
    ? 'бесплатно'
    : order.length === 0
      ? 'рассчитает менеджер'
      : freeShipping
      ? 'бесплатно по\u00a0промокоду'
      : deliveryParams.deliveryPrice > 0
        ? rub(deliveryParams.deliveryPrice)
        : cdek.noPrice
          ? 'рассчитает менеджер'
          : deliveryParams.validCityTo ? 'считаем…' : 'выбери город';

  const send = async () => {
    if (sending.current) return;
    const found = validate(cart, agree, feedbackNeeded ? feedback : null, blurry.length ? lowQuality : undefined, cdek);
    setErrors(found);
    const first = (Object.keys(FIELD_IDS) as Array<keyof TCheckoutErrors>).find((key) => found[key]);
    if (first) {
      document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }
    if (emailSuggestion(cart.userData.email) && doubted?.email !== cart.userData.email) {
      setDoubted({ email: cart.userData.email, at: performance.now() });
      document.getElementById(FIELD_IDS.email)?.focus();
      return;
    }
    sending.current = true;
    setPending(true);
    // The cart keeps an applied code for days; the backend drops one switched off or expired since then.
    // Check it again so the customer sees the real total before the order goes out, not after.
    if (validPromoCode.name && (order.length || designs.length) && !(await promoStillValid())) {
      sending.current = false;
      setPending(false);
      dispatch(cartActions.resetValidPromocode());
      setPromo('invalid');
      document.getElementById(FIELD_IDS.promo)?.focus();
      return;
    }
    const stale = await Promise.all(printFiles.map(isStale));
    if (stale.includes(true)) {
      sending.current = false;
      setPending(false);
      setPrintFiles(printFiles.filter((_, i) => !stale[i]));
      setErrors({ printFiles: `${printFiles.filter((_, i) => stale[i]).map((f) => f.name).join(', ')}: файл изменился после выбора. Приложи его\u00a0заново` });
      focusPrintFiles();
      return;
    }
    setFailed('none');
    setUpload(null);
    const done = (sent.current ??= readSent(cart.order));
    // Изделия, которые ещё не приняты: уходят одной заявкой, больше MAX_ORDER_ITEMS — несколькими подряд. Принятые прежде (оформление прервали на старой версии) — нет.
    const waiting = designs.filter((design) => !done.designs.has(design.id));
    // Цель воронки конструктора: заявка на изделия с принтом оформляется здесь.
    const goalParams = {
      product: waiting.map((design) => design.garment.name).join(', '),
      method: [...new Set(waiting.map((design) => design.method))].join(', '),
      qty: designs.reduce((sum, design, i) => sum + (done.designs.has(design.id) ? 0 : designPrices[i].qty), 0),
      order_price: designs.reduce((sum, design, i) => sum + (done.designs.has(design.id) ? 0 : designTotals[i]), 0),
      colors: designs.reduce((sum, design, i) => sum + (done.designs.has(design.id) ? 0 : designPrices[i].lines.length), 0),
    };
    if (waiting.length) track('order_send', goalParams);
    // Шаг и номер — для отчёта о сбое: по ним видно, где сорвалась попытка.
    let stage: FailureStage = 'build';
    let number: string | undefined;
    try {
      // До заказа каталога: без файлов печати не уходит ничего, иначе заказ приняли бы наполовину.
      setPreparing(true);
      const ready = await designsWithFiles(store, waiting, leaving.current?.signal).finally(() => setPreparing(false));
      stage = 'catalog';
      if (order.length && !done.catalog) {
        // Номер заказу каталога — тот же счётчик, что у заявок с принтом. Не выдался — заказ уходит без номера.
        done.catalogNumber ??= await issueNumber().catch(() => undefined);
        saveSent(cart.order, done);
        const result = await createOrder({
          ...checkoutOrderObjectCreateFunc(cart, readRoistatVisitId() || 'n/a'),
          order_number: done.catalogNumber,
        });
        if ('error' in result) throw catalogFailure(result.error);
        done.catalog = result.data.id;
        done.catalogPrice = result.data.price;
        saveSent(cart.order, done);
      }
      for (let from = 0; from < ready.length; from += MAX_ORDER_ITEMS) {
        const batch = ready.slice(from, from + MAX_ORDER_ITEMS);
        // Номер — отдельным шагом и сразу в память оформления: сбой сборки его не теряет, повтор берёт тот же.
        stage = 'number';
        number = done.numbers.get(batch[0].id);
        number ??= await issueNumber();
        for (const design of batch) done.numbers.set(design.id, number);
        saveSent(cart.order, done);
        stage = 'build';
        // Файлы для печати — в заявку с первым изделием корзины. Оно уже принято прежде отдельной заявкой — в новой ссылка на неё.
        const withFiles = batch[0].id === designs[0].id;
        // Часть считаем вместе с принятыми прежде: повтор после сбоя продолжает нумерацию.
        const sentBefore = new Set(done.designs.values()).size;
        const parts = sentBefore + Math.ceil((waiting.length - from) / MAX_ORDER_ITEMS);
        const partNote = parts > 1 ? ORDER_NOTES.part(sentBefore + 1, parts, [...done.designs.values()][0]) : undefined;
        const built = await buildDesignOrder(
          batch, designContacts(cart, done.catalog, feedback, !withFiles && printFiles.length ? done.designs.get(designs[0].id) : undefined, partNote), number, designs,
          withFiles ? printFiles : [], validPromoCode.name, blurry.length && lowQuality ? lowQuality : undefined,
        );
        stage = 'send';
        const accepted = await sendDesignOrder(built, setUpload);
        setUpload(null);
        for (const design of batch) done.designs.set(design.id, accepted);
        saveSent(cart.order, done);
      }
      const accepted = waiting.length ? done.designs.get(waiting[0].id) : undefined;
      if (accepted) track('order_success', { ...goalParams, currency: 'RUB', order_id: accepted }, accepted);
    } catch (err) {
      if (err instanceof Error && err.message === 'files_left') return;
      if (designs.length) track('order_error', { message: String(err).slice(0, 100) });
      const failure = failureOf(stage, err, number);
      reportFailure(failure);
      signalFailedOrder(failedSignal(cart, designs, designPrices, done, catalogTotal(catalogPrice(cart, done)) + designDiscounted, err, failure));
      sending.current = false;
      setPending(false);
      setReason(failReason(err));
      if (err instanceof TooManyOrders) setRetryMinutes(Math.ceil(err.retryAfter / 60));
      setFailed(done.catalog || done.designs.size ? 'designs' : 'all');
      return;
    }
    const signalDropped = resolveFailedOrder();
    const price = catalogPrice(cart, done);
    const orderTotal = catalogTotal(price) + designDiscounted;
    trackPurchase({
      id: done.catalog ?? [...done.designs.values()][0],
      revenue: orderTotal,
      products: [
        ...order.map((elem) => ({
          id: elem.item._id,
          name: elem.item.name,
          price: elem.item.price + itemPrintUnitPrice(elem),
          quantity: elem.item.sizes.reduce((sum, size) => sum + (size.userQty ?? 0), 0),
          variant: elem.item.color,
        })),
        ...designs.flatMap((design, i) => designPrices[i].lines.map((line) => ({
          id: line.productId,
          name: `${design.garment.name} — свой принт`,
          price: line.perItem,
          quantity: line.qty,
          variant: line.color,
        }))),
      ],
    });
    const deliveryInfo = deliverySummary(cart, price.shipping);
    // Заказ уже принят: сбой письма или списка для «Спасибо» не должен оставить покупателя на оформлении.
    clearOrderSummary();
    try {
      sendConfirmation(cart, done, deliveryInfo);
      // Уменьшение превью не должно держать переход: не успело за 4 с — «Спасибо» откроется без списка.
      await Promise.race([
        orderSummary(cart, designs, designPrices, designTotals, price.items, deliveryInfo, orderTotal)
          .then(saveOrderSummary)
          .catch((err) => console.error('[checkout] order summary failed', err)),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    } catch (err) {
      console.error('[checkout] confirmation failed', err);
    }
    await signalDropped;
    // Картинки изделий удаляем сами — до ухода со страницы.
    await Promise.all(designs.map((design) => deleteDesignAssets(design.id).catch(() => undefined)));
    // В смешанном заказе покупатель видит один номер — заявки с принтом (adr/0001); номер заказа каталога — когда он один.
    saveOrderNumbers(done.designs.size ? [...new Set(done.designs.values())] : done.catalogNumber ? [done.catalogNumber] : []);
    clearSent();
    // Корзину стираем только в хранилище: сброс Redux показал бы «В корзине пока пусто», пока грузится «Спасибо».
    clearSavedCart();
    window.location.replace('/thanks?from=checkout');
  };

  /** A failed check does not block the order: the backend checks the code again anyway. */
  const promoStillValid = async (): Promise<boolean> => {
    const response = await validatePromocode({ user_promocode: validPromoCode.name });
    if ('error' in response) return true;
    return Boolean((response.data as { promocode?: unknown[] }).promocode?.length);
  };

  const applyPromo = async () => {
    if (!user_promocode.trim() || isPromoLoading) return;
    setPromo('idle');
    const response = await validatePromocode({ user_promocode: user_promocode.trim() });
    if ('error' in response) return setPromo('error');
    const found = (response.data as { promocode?: Array<TCartState['validPromoCode']> }).promocode?.[0];
    if (!found) return setPromo('invalid');
    dispatch(cartActions.setValidPromocode(found));
  };

  const changePromo = (value: string) => {
    dispatch(cartActions.setUserPromocode(value));
    setPromo('idle');
    setErrors(({ promo: _applied, ...rest }) => rest);
    if (validPromoCode.name) {
      dispatch(cartActions.resetValidPromocode());
      resetPromo();
    }
  };

  const busy = isLoading || pending;
  // Всё ушло — ждём ответа сервера: кнопка снова «Оформляем…», полоса стоит полной.
  const uploading = busy && upload && upload.loaded < upload.total;
  const uploadBroken = reason === 'network' && upload !== null && upload.loaded < upload.total;
  const percent = upload ? Math.floor((upload.loaded / upload.total) * 100) : 0;

  return (
    <section className={styles.page}>
      <div className={styles.head}>
        <Link href="/cart" className={styles.back}>
          <Icon name="chevronLeft" size="1.25em" stroke={2} />
          Корзина
        </Link>
        <h1 className={styles.title}>Оформление заказа</h1>
      </div>

      <CartCatalogSync />
      {!hydrated ? (
        <CartLoading />
      ) : order.length === 0 && designs.length === 0 ? (
        <CartEmpty />
      ) : (
        <form
          className={styles.layout}
          noValidate
          aria-busy={busy}
          onClickCapture={(event) => {
            // Остановка прокручивает страницу к почте: второе касание попало бы в подсказку и сменило адрес. Enter — тоже click.
            if (!doubted || performance.now() - doubted.at >= DOUBT_READ_MS) return;
            event.preventDefault();
            event.stopPropagation();
          }}
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <div className={styles.main} data-reveal-group>
            <MainUserData
              errors={errors} emailDoubt={doubted?.email === cart.userData.email} disabled={busy}
              onEmailFix={() => setErrors(({ email: _, ...rest }) => rest)}
            />
            <DeliveryData errors={errors} disabled={busy} />
            {feedbackNeeded && (
              <fieldset className={form.section} disabled={busy}>
                <legend className={form.legend}>
                  <span className={form.step}>03</span>
                  {PROMO_TEXT.commentLabel}
                </legend>
                <div className={form.field}>
                  <label htmlFor="checkout-feedback" className={form.label}>
                    {PROMO_TEXT.commentLabel}
                  </label>
                  <textarea
                    id="checkout-feedback"
                    className={`${form.input} ${form.textarea}`}
                    rows={3}
                    maxLength={1000}
                    required
                    placeholder={PROMO_TEXT.commentPlaceholder}
                    value={feedback}
                    onChange={(event) => setFeedback(event.target.value)}
                    aria-invalid={Boolean(errors.feedback)}
                    aria-describedby={errors.feedback ? 'checkout-feedback-error checkout-feedback-hint' : 'checkout-feedback-hint'}
                  />
                  <p id="checkout-feedback-hint" className={form.hint}>{PROMO_TEXT.commentHint}</p>
                  {errors.feedback && (
                    <p id="checkout-feedback-error" className={form.error}>
                      {errors.feedback}
                    </p>
                  )}
                </div>
              </fieldset>
            )}
            {designs.length > 0 && (
              <fieldset className={form.section} disabled={busy}>
                <legend className={form.legend}>
                  <span className={form.step}>{feedbackNeeded ? '04' : '03'}</span>
                  Файлы для печати
                </legend>
                <p className={form.lead}>
                  Взяли из&nbsp;твоего макета. Ещё раз загружать не&nbsp;нужно
                </p>
                <OrderFiles designs={designs} />
                <PrintFilesField
                  files={printFiles} disabled={busy} inOrder={alreadyInOrder}
                  open={filesOpen} onOpenChange={setFilesOpen}
                  onChange={(files) => { setPrintFiles(files); setErrors(({ printFiles: _, ...rest }) => rest); }}
                  inputId={FIELD_IDS.printFiles} error={errors.printFiles}
                />
                {blurry.length > 0 && (
                  <fieldset
                    className={form.group}
                    aria-describedby={errors.lowQuality ? 'checkout-low-quality-hint checkout-low-quality-error' : 'checkout-low-quality-hint'}
                  >
                    <legend className={form.label}>Как печатать нечёткую картинку</legend>
                    <p id="checkout-low-quality-hint" className={form.hint}>
                      Картинка мелкая для размера принта: {blurry.join('; ')}, а&nbsp;для чёткой печати нужно от&nbsp;150&nbsp;dpi.
                      Есть&nbsp;картинка крупнее?{' '}
                      <button type="button" className={form.fix} onClick={focusPrintFiles}>Приложи её</button>
                    </p>
                    <div className={form.choices}>
                      {LOW_QUALITY_CHOICES.map((choice, i) => (
                        <label key={choice.value} className={form.choice}>
                          <input
                            type="radio" name="low-quality" className={form.radio}
                            id={i ? undefined : FIELD_IDS.lowQuality}
                            checked={lowQuality === choice.value}
                            onChange={() => {
                              setLowQuality(choice.value);
                              setErrors(({ lowQuality: _, ...rest }) => rest);
                            }}
                          />
                          <span className={form.dot} aria-hidden="true" />
                          <span className={form.choiceText}>
                            <span className={form.choiceTitle}>{choice.title}</span>
                            <span className={form.choiceNote}>{choice.note}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    {errors.lowQuality && (
                      <p id="checkout-low-quality-error" className={form.error}>{errors.lowQuality}</p>
                    )}
                  </fieldset>
                )}
              </fieldset>
            )}
          </div>

          <div className={styles.side} data-reveal>
            <aside className={summary.panel} data-fab-clear aria-labelledby="checkout-summary-title">
              <h2 id="checkout-summary-title" className={summary.label}>
                Твой заказ
              </h2>
              <ul className={styles.items}>
                {order.map((elem) => {
                  const qty = elem.item.sizes.reduce((sum, size) => sum + (size.userQty ?? 0), 0);
                  const prints = (elem.prints ?? []).filter((print) => print.file?.url).length;
                  return (
                    <li key={elem.itemCartId} className={styles.itemRow}>
                      <span className={styles.itemName}>
                        {elem.item.name}
                        <span className={styles.itemMeta}>
                          {qty}&nbsp;шт.{prints > 0 ? `, принтов: ${prints}` : ''}
                        </span>
                      </span>
                      <span className={styles.itemPrice}>{rub((elem.item.price + itemPrintUnitPrice(elem)) * qty)}</span>
                    </li>
                  );
                })}
                {designs.map((design, i) => (
                  <li key={design.id} className={styles.itemRow}>
                    <span className={styles.itemName}>
                      {design.garment.name}&nbsp;— свой принт
                      <span className={styles.itemMeta}>{designPrices[i].qty}&nbsp;шт.</span>
                    </span>
                    <span className={styles.itemPrice}>{rub(designPrices[i].total)}</span>
                  </li>
                ))}
              </ul>

              <div className={styles.promo}>
                <div className={form.field}>
                  <label htmlFor="checkout-promo" className={form.label}>
                    Промокод
                  </label>
                  <div className={styles.promoRow}>
                    <input
                      id="checkout-promo"
                      className={form.input}
                      type="text"
                      autoComplete="off"
                      placeholder="Если есть"
                      value={user_promocode}
                      disabled={busy}
                      onChange={(event) => changePromo(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        applyPromo();
                      }}
                      aria-describedby="checkout-promo-status"
                    />
                    <button
                      type="button"
                      className={styles.promoButton}
                      onClick={applyPromo}
                      disabled={!user_promocode.trim() || isPromoLoading || Boolean(validPromoCode.name) || busy}
                    >
                      {isPromoLoading ? 'Проверяем…' : 'Применить'}
                    </button>
                  </div>
                </div>
                <p id="checkout-promo-status" className={styles.promoStatus} role="status">
                  {validPromoCode.name && (
                    <>
                      <Icon name="checkMark" size="1.25em" stroke={2} />
                      <span>Промокод {validPromoCode.name} применён</span>
                    </>
                  )}
                  {errors.promo && <span className={form.error}>{errors.promo}</span>}
                  {promo === 'invalid' && <span className={form.error}>Такого промокода нет или он уже не&nbsp;действует</span>}
                  {promo === 'error' && <span className={form.error}>Не&nbsp;удалось проверить промокод, попробуй ещё раз</span>}
                </p>
              </div>

              <dl className={summary.rows}>
                <div className={summary.row}>
                  <dt>Товары</dt>
                  <dd className={discounted + designDiscounted < total + designTotal ? summary.strike : undefined}>{rub(total + designTotal)}</dd>
                </div>
                {discounted + designDiscounted < total + designTotal && (
                  <div className={summary.row}>
                    <dt>Со&nbsp;скидкой</dt>
                    <dd>{rub(discounted + designDiscounted)}</dd>
                  </div>
                )}
                {lead && (
                  <div className={summary.row}>
                    <dt>Изготовление</dt>
                    <dd>{LEAD_TIME[lead].row}</dd>
                  </div>
                )}
                <div className={summary.row}>
                  <dt>{isDelivery ? 'Доставка СДЭК' : 'Самовывоз'}</dt>
                  <dd className={delivery > 0 ? undefined : summary.muted}>{deliveryText}</dd>
                </div>
                {isDelivery && deliveryParams.validDeliveryPoint && (
                  <div className={summary.row}>
                    <dt className={summary.muted}>{deliveryParams.validDeliveryPoint.name}</dt>
                  </div>
                )}
              </dl>
              <p className={summary.total}>
                <span className={summary.label}>Итого</span>
                <span className={summary.sum}>
                  <Amount value={discounted + designDiscounted + delivery} format={rub} />
                </span>
              </p>

              <div className={styles.consent}>
                <ConsentField id="checkout-agree" checked={agree} disabled={busy} onChange={setAgree} error={errors.agree} />
              </div>

              {failed !== 'none' && (
                <div className={styles.failure} role="alert">
                  <p className={styles.failureText}>
                    <Icon name="alert" size="1.25em" stroke={2} />
                    {reason === 'asset'
                      ? 'Макет не\u00a0сохранился в\u00a0браузере, без\u00a0него заказ не\u00a0оформить. Удали изделие из\u00a0корзины и\u00a0собери его заново в\u00a0конструкторе'
                      : reason === 'files'
                        ? 'Не\u00a0получилось подготовить макет к\u00a0печати. Нажми «Повторить». Не\u00a0поможет\u00a0— открой изделие из\u00a0корзины и\u00a0сохрани его ещё раз'
                      : reason === 'catalog'
                        ? 'В\u00a0каталоге изменились размеры или\u00a0цвета изделия со\u00a0своим принтом. Открой его из\u00a0корзины и\u00a0выбери размеры заново'
                        : reason === 'rate'
                          ? `Слишком много заявок подряд. Попробуй через ${minutesLabel(retryMinutes)}`
                        : reason === 'rejected'
                          ? 'Сайт не\u00a0смог принять изделие со\u00a0своим принтом. Напиши или\u00a0позвони нам\u00a0— оформим его вручную'
                        : uploadBroken
                          ? `Связь оборвалась: ушло ${megabytes(upload)}. Нажми «Повторить»\u00a0— продолжим с\u00a0того\u00a0же места`
                        : failed === 'all'
                          ? 'Не\u00a0удалось оформить заказ. Проверь соединение и\u00a0попробуй ещё раз'
                          : 'Не\u00a0удалось оформить заказ полностью: часть уже принята, изделие со\u00a0своим принтом\u00a0— нет. Нажми «Повторить», принятое второй раз не\u00a0уйдёт'}
                    {(reason !== 'network' || uploadBroken) && failed === 'designs' && '. Остальной заказ уже принят, второй раз он\u00a0не\u00a0уйдёт'}
                  </p>
                  {reason === 'network' || reason === 'rate' || reason === 'files' ? (
                    <button type="button" className={styles.retry} onClick={send} disabled={busy}>
                      Повторить
                    </button>
                  ) : reason === 'rejected' ? (
                    <Link href="/contacts" className={styles.retry}>
                      Контакты
                    </Link>
                  ) : (
                    <Link href="/cart" className={styles.retry}>
                      В&nbsp;корзину
                    </Link>
                  )}
                </div>
              )}

              {busy && upload && (
                <div className={styles.upload}>
                  <progress className={styles.uploadBar} aria-label="Отправка файлов" max={100} value={percent} />
                  <p className={styles.uploadText}>
                    {uploading ? `Ушло ${megabytes(upload)}. Не\u00a0закрывай страницу` : 'Файлы ушли, сохраняем заказ'}
                  </p>
                </div>
              )}

              <button type="submit" className={styles.submit} disabled={busy}>
                {preparing ? 'Готовим макет…' : uploading ? `Отправляем файлы, ${percent}\u00a0%` : busy ? 'Оформляем…' : 'Оформить заказ'}
              </button>
              {/* Под кнопкой: строка появляется и меняет высоту сама, над ней кнопка уезжала бы из-под пальца. */}
              {!busy && early.total > 0 && (
                <p className={`${styles.uploadText} ${styles.uploadEarly}`} role="status">
                  {early.done < early.total ? `Файлы загружаются, готово ${early.done} из\u00a0${early.total}. Можно заполнять дальше` : 'Файлы загружены'}
                </p>
              )}
              <p className={styles.note}>
                Менеджер подтвердит заказ и&nbsp;пришлёт ссылку на&nbsp;оплату
                {lead === 'quick' && <>. Срок примерный, считаем с&nbsp;момента оплаты. Доставка СДЭК&nbsp;— отдельно</>}
              </p>
            </aside>
          </div>
        </form>
      )}
    </section>
  );
};

export default CheckoutPage;
