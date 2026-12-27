import { StaticImageData } from "next/image";
import type { Utm } from "@/components/site/utm";


export interface IProduct {
  _id: string;
  slug: string;
  name: string;
  oneCCode?: string;
  internal_id?: string;
  description: string;
  links: string[];
  type: string;
  price: number;
  /** Lower value appears earlier in shop listing. */
  order?: number;
  shippingParams: {
    weight: number;
    width: number;
    length: number;
    depth: number;
  };
  stock: string;
  color: string;
  stageColor: string;
  category: string[];
  tags: string[];
  isSale?: boolean;
  isForPrinting: boolean;
  /** false — товар скрыт с сайта и виден только в админке; у старых записей поля нет — значит, показан */
  isVisible?: boolean;
  image_url: string;
  galleryPhotos: string[];
  /** Full CDN URLs, ordered; photos[0] is the main photo. */
  photos: string[];
  editor_front_view: string;
  editor_back_view: string;
  editor_lsleeve_view: string;
  editor_rsleeve_view: string;
  sizes: Array<{ name: string; qty: number; userQty?: number; _id?: string }>;
  friends: string;
  createdAt?: string;
  updatedAt?: string;
}

export type TProductInput = Omit<IProduct, "_id" | "stageColor"> & {
  stageColor?: string;
};

export interface IBanner {
  _id: string;
  imageUrl: string;
  mobileImageUrl: string;
  link: string;
  order: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type TBannerInput = {
  imageUrl: string;
  mobileImageUrl: string;
  link: string;
  order: number;
  isActive: boolean;
};

export interface ICategory {
  _id: string;
  label: string;
  slug: string;
  order: number;
  createdAt?: string;
  updatedAt?: string;
}

export type TCategoryInput = {
  label: string;
  slug: string;
  order: number;
};

export interface ITag {
  _id: string;
  label: string;
  slug: string;
  order: number;
  createdAt?: string;
  updatedAt?: string;
}

export type TTagInput = {
  label: string;
  slug: string;
  order: number;
};

export type TPromocodeMechanic = "discount" | "freeShipping";

export interface IPromocode {
  _id: string;
  name: string;
  mechanic: TPromocodeMechanic;
  discount_ratio: number;
  discounted_item: string;
  qty: number;
  message: string;
  isActive: boolean;
  expiresAt: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export type TPromocodeInput = {
  name: string;
  mechanic: TPromocodeMechanic;
  discount_ratio: number;
  isActive?: boolean;
  expiresAt?: string | null;
  message?: string;
};

export interface IPrintFile {
  id?: string,
  file?: { name: string, url: string, width: number, height: number, message?: string },
  stageParams?: TParams,
  cartParams?: { price: number, format: string, size: string, place?: string, },
  preview?: string,
  needsPlacement?: boolean,
}
export interface IStageParams { x: number, y: number, width: number, height: number, rotation: number };

export interface ICartOrderElement {
  itemCartId: string,
  item: IProduct,
  isItemWithPrint: boolean,
  prints?: IPrintFile[],
}
export interface ITotalPrintPriceFunc {
  front_file?: IPrintFile,
  back_file?: IPrintFile,
  lsleeve_file?: IPrintFile,
  rsleeve_file?: IPrintFile,
}
export interface IInitialPrintParams {
  name: string,
  url: string,
  width: number,
  height: number
}
export interface ICdekCitySearchResponse {
  city: string,
  city_uuid: string,
  code: number,
  country: string,
  country_code: string,
  fias_guid: string,
  fias_region_guid: string
  kladr_code: string,
  latitude: number,
  longitude: number,
  payment_limit: number,
  region: string,
  region_code: number,
  sub_region: string,
  time_zone: string,
}
export interface ICdekPointsResponse {
  address_comment: string,
  allowed_cod: boolean,
  code: string,
  dimensions?: Array<{width: number, height: number, depth: number}>
  fulfillment: boolean,
  have_cash: boolean,
  have_cashless: boolean,
  have_fast_payment_system: boolean,
  is_dressing_room: boolean,
  is_handout: boolean,
  is_ltl: boolean,
  is_reception: boolean,
  location: ICdekCitySearchResponse,
  name: string,
  nearest_station: string,
  note: string,
  office_image_list: Array<{ url: string }>,
  owner_code: string
  phones: Array<{ number: string }>
  take_only: boolean,
  type: string,
  uuid: string,
  weight_max: number,
  weight_min: number,
  work_time: string,
  work_time_list: Array<{day: number, time: string}>,
}
export interface ICdekPriceResponse {
  
calendar_max: number,
calendar_min: number,
currency: string,
delivery_sum: number,
period_max: number,
period_min: number,
services : Array<{
  code: string,
  discount_percent: number,
  discount_sum: number,
  sum: number,
  total_sum: number,
}>
total_sum: number,
weight_calc: number,
}
interface IAdditionalOrderParams {
    item_price?: number,
    printPrice?: number,
    qty?: Array<{name: string, qty: number, userQty?: number}>
    qtyAll?: number,
    front_print?: string,
    back_print?: string,
    lsleeve_print?: string,
    rsleeve_print?: string,
    prints?: Array<{ file: string, name: string, size: string, format: string, price: number }>,
    textile?: string,
}
export type TUserOrderItem = IProduct & IAdditionalOrderParams;

export interface IOrderBody {
  order_total_price: number,
  order_discounted_price: number,
  order_promocode?: any,
  owner_name: string,
  owner_phone: string,
  owner_email: string,
  /** Бэкенд каталога пока это поле не хранит: ник дублируется в owner_name (см. checkoutOrderObjectCreateFunc) */
  owner_telegram: string,
  order_key: string,
  /** Номер заказа ST-…, выданный сервером сайта; без него бэкенд сохранит заказ без номера */
  order_number?: string,
  items: Array<TUserOrderItem>,
  isShipping: boolean,
  /** Без кода — город набрал покупатель: список СДЭК не загрузился */
  shipping_city?: ICdekCitySearchResponse | { city: string },
  shipping_point?: ICdekPointsResponse,
  /** null — СДЭК не посчитал цену, доставку рассчитает менеджер */
  shipping_price: number | null,
  packages: Array<{ height: string,
  length: string,
  weight: string,
  width: string,}>,
  roistat: string,
  /** Рекламные метки визита: бэкенд кладёт их в поля UTM_* сделки */
  utm: Utm,
}

/** Суммы заказа каталога: позиции в порядке корзины и доставка (null — рассчитает менеджер). */
export interface ICatalogPrice {
  items: Array<{ full: number; discounted: number }>;
  shipping: number | null;
}

export type TParams = {
  
    url: string | undefined,
    decalRotation: Array<number>,
    decalPosition: Array<number>,
    deltaX: number,
    deltaY: number,
    deltaZ: number,
    decalScale: Array<number>,
    pivotVisibility: boolean,
    pivotRotation: Array<number>,
    pivotPosition: Array<number>,
    pivotScale: number,
    dragAxis: Array<boolean>,
    meshRotation?: Array<number>,
}

export type TOptionsData = {
        parent?: string,
        slug: string,
        type?: string,
        title: string,
        subtitle: string,
        mainText: string,
        pros?: string,
        cons?: string,
        summaryText?: string,
        robotsText: {__html: string},
        cover: StaticImageData | string,
        gallery?: Array<StaticImageData | string>,
        meta: {
            metaTitle: string,
            metaDescription: string,
            metaKeywords: string,
        }
}


export type TBlogPosts = {
  posts: Array<IBlogPost>;
};

export interface IBlogPost {
  _id: string;
  post_id: number;
  title: string;
  subtitle: string;
  slug: string;
  createdAt: string;
  cover: string;
  likes: number;
  hashtags: string[];
  blog: { __html: string };
  author: string;
  isActive: boolean;
  /** «import» — черновик, созданный автоматически */
  source?: string;
}

export type TBlogPostInput = {
  title: string;
  subtitle: string;
  slug: string;
  cover: string;
  hashtags: string[];
  blog: { __html: string };
  author: string;
  isActive: boolean;
  createdAt?: string;
};
export interface IStockRow {
  row: number;
  slug: string;
  size: string;
  qty: string;
}

export interface IStockChange {
  slug: string;
  name: string;
  size: string;
  from: number | null;
  to: number;
}

export interface IStockRowError {
  row: number;
  slug: string;
  size: string;
  message: string;
}

export interface IStockImportResult {
  applied: boolean;
  changes: IStockChange[];
  unchanged: number;
  errors: IStockRowError[];
}

/** Строка списка заявок админки (GET /api/orders/admin). */
export interface IAdminOrderListItem {
  _id: string;
  /** Последние 6 знаков _id заглавными: короткий номер для разговора с клиентом */
  shortId: string;
  createdAt: string;
  owner_name: string;
  owner_phone: string;
  total_price: number;
  /** Нет у старых заявок */
  discounted_price?: number | null;
  promocode: string;
  isShipping: boolean;
  itemsCount: number;
  hasPrint: boolean;
  isTest: boolean;
  /** Корзина каталога или заявка с принтом из конструктора (у неё shortId — номер ST-XXXX) */
  source: TOrderSource;
  /** Данные клиента стёрты (срок хранения или просьба клиента) */
  anonymized: boolean;
  /** Короткая запись из журнала сайта: без контактов, размеров и файлов */
  imported: boolean;
}

export type TOrderSource = "cart" | "constructor";

export interface IAdminOrdersPage {
  data: IAdminOrderListItem[];
  total: number;
  page: number;
  pages: number;
}

export type TAdminOrdersQuery = {
  search?: string;
  /** Дни по Москве, `ГГГГ-ММ-ДД` */
  from?: string;
  to?: string;
  hideTest?: boolean;
  source?: TOrderSource | "";
  delivery?: "pickup" | "delivery" | "";
  promo?: "yes" | "no" | "";
  print?: "yes" | "no" | "";
  /** Худший файл печати заявки; известен только у заявок конструктора */
  quality?: "low" | "medium" | "ok" | "";
  sort?: TAdminOrdersSort;
  dir?: "asc" | "desc";
  page?: number;
  limit?: number;
};

export type TAdminOrdersSort = "date" | "number" | "client" | "total" | "promo" | "delivery" | "items";

export interface IAdminOrderPrint {
  file: string;
  name: string;
  /** Как записал конструктор: «24 x 30 см.» */
  size: string;
  format: string;
  price: number;
}

export interface IAdminOrderItem {
  name: string;
  color?: string;
  image_url?: string;
  qtyAll?: number;
  item_price?: number;
  printPrice?: number;
  /** Выбранные размеры: userQty — сколько заказано */
  qty?: Array<{ name: string; qty?: number; userQty?: number }>;
  prints?: IAdminOrderPrint[];
  front_print?: string;
  back_print?: string;
  lsleeve_print?: string;
  rsleeve_print?: string;
  /** Только у заявок конструктора */
  method?: string;
  lines?: Array<{ color: string; qty: number; perItem: number; total: number; sizes: Array<{ name: string; qty: number }> }>;
  sides?: Array<{ side: string; method: string; format: string; wCm: number; hCm: number }>;
}

/** Сведения о файле заявки конструктора: самого файла в базе нет, он в сделке Битрикса. */
export interface IAdminOrderFile {
  name: string;
  title?: string;
  kind?: string;
  side?: string;
  item?: number;
  type?: string;
  sizeBytes?: number;
  widthPx?: number;
  heightPx?: number;
  widthCm?: number;
  heightCm?: number;
  dpi?: number;
}

export interface IAdminOrder {
  _id: string;
  createdAt: string;
  isTest: boolean;
  owner_name: string;
  owner_phone: string;
  owner_email?: string;
  order_key?: string;
  total_price: number;
  discounted_price?: number | null;
  promocode?: { name?: string; mechanic?: string; discount_ratio?: number };
  isShipping: boolean;
  shipping?: string;
  /** null — СДЭК не посчитал цену при оформлении */
  shipping_price?: number | null;
  shipping_city?: { city?: string };
  shipping_point?: { name?: string; location?: { address_full?: string } };
  comment?: string;
  order_details: IAdminOrderItem[];
  source?: TOrderSource;
  /** ST-XXXX у заявок конструктора */
  order_number?: string;
  owner_telegram?: string;
  shipping_address?: string;
  anonymizedAt?: string;
  /** Короткая запись из журнала сайта: без контактов, размеров и файлов */
  imported?: boolean;
  print_files?: IAdminOrderFile[];
}

export interface IOrdersPeriodSummary {
  count: number;
  sum: number;
  promocodes: Array<{ name: string; count: number }>;
}

export interface IOrdersSummary {
  today: IOrdersPeriodSummary;
  month: IOrdersPeriodSummary;
}
