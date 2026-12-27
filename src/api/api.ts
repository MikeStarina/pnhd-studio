import {
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
  createApi,
  fetchBaseQuery,
} from "@reduxjs/toolkit/query/react";
import { apiBaseUrl } from "@/app/utils/constants";
import type { PromoBarAdmin } from "@/app/utils/promo-bar";
import type { Utm } from "@/components/site/utm";
import {
  ICatalogPrice,
  ICdekCitySearchResponse,
  ICdekPointsResponse,
  ICdekPriceResponse,
  IOrderBody,
  IProduct,
  TProductInput,
  IBanner,
  TBannerInput,
  IBlogPost,
  TBlogPostInput,
  ICategory,
  TCategoryInput,
  ITag,
  TTagInput,
  IPromocode,
  TPromocodeInput,
  IStockRow,
  IStockImportResult,
  IAdminOrdersPage,
  IAdminOrder,
  IOrdersSummary,
  TAdminOrdersQuery,
} from "@/app/utils/types";

/** Дольше этого ответа СДЭК не ждём: дальше покупатель считает, что оформление зависло. */
const CDEK_TIMEOUT_MS = 15_000;

/** Бэкенд до этой версии сумм не возвращает: тогда покупателю показываем суммы корзины. */
const isCatalogPrice = (value: unknown, itemsCount: number): value is ICatalogPrice => {
  const { items, shipping } = (value ?? {}) as Partial<ICatalogPrice>;
  return Array.isArray(items) && items.length === itemsCount
    && items.every((item) => Number.isFinite(item?.full) && Number.isFinite(item?.discounted))
    && (shipping === null || Number.isFinite(shipping));
};

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiBaseUrl,
  credentials: "include",
});

/** Auth form endpoints where 401 is a normal validation response. */
const isExpectedAuth401 = (url: string) =>
  /\/api\/auth\/(login|register|verify-otp|resend-otp|forgot-password|reset-password|change-password)/.test(
    url
  );

/**
 * On /profile, any unexpected 401 means the session is gone —
 * clear the auth slice and send the user to login instead of
 * leaving admin pages stuck on "Требуется авторизация".
 */
const baseQueryWithAuth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status !== 401) return result;

  const url = typeof args === "string" ? args : args.url ?? "";
  if (typeof window === "undefined") return result;
  if (!window.location.pathname.startsWith("/profile")) return result;
  if (isExpectedAuth401(url)) return result;

  api.dispatch({ type: "auth/setUser", payload: null });
  if (window.location.pathname !== "/auth/login") {
    window.location.assign("/auth/login");
  }
  return result;
};

export interface IAuthUser {
  _id: string;
  email: string;
  name: string;
  phone: string;
  role: "admin" | "user";
  isVerified: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface IUserResponse {
  user: IAuthUser;
}

export type TOtpPurpose = "register" | "reset" | "change";

export const api = createApi({
  reducerPath: "api",
  baseQuery: baseQueryWithAuth,
  tagTypes: ["Auth", "Products", "Banners", "Blog", "Categories", "Tags", "Promocodes", "Orders", "PromoBar"],
  endpoints: (builder) => ({
    register: builder.mutation<
      { message: string; email: string },
      { email: string; name: string; phone: string; password: string }
    >({
      query: (data) => ({
        url: "/api/auth/register",
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      }),
    }),
    verifyOtp: builder.mutation<
      { message: string },
      { email: string; code: string }
    >({
      query: (data) => ({
        url: "/api/auth/verify-otp",
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      }),
    }),
    resendOtp: builder.mutation<
      { message: string },
      { email: string; purpose: TOtpPurpose }
    >({
      query: (data) => ({
        url: "/api/auth/resend-otp",
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      }),
    }),
    login: builder.mutation<
      IUserResponse,
      { email: string; password: string }
    >({
      query: (data) => ({
        url: "/api/auth/login",
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      }),
      // Seed getMe cache from login — do not invalidate/refetch /me immediately
      // (cookie may not be readable yet / cross-site 401 would wipe the session).
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(api.util.upsertQueryData("getMe", undefined, data));
        } catch {
          /* login failure — leave cache alone */
        }
      },
    }),
    logout: builder.mutation<{ message: string }, void>({
      query: () => ({
        url: "/api/auth/logout",
        method: "POST",
      }),
      invalidatesTags: ["Auth"],
    }),
    getMe: builder.query<IUserResponse, void>({
      query: () => ({
        url: "/api/auth/me",
        method: "GET",
      }),
      providesTags: ["Auth"],
    }),
    forgotPassword: builder.mutation<{ message: string }, { email: string }>({
      query: (data) => ({
        url: "/api/auth/forgot-password",
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      }),
    }),
    resetPassword: builder.mutation<
      { message: string },
      { email: string; code: string; newPassword: string }
    >({
      query: (data) => ({
        url: "/api/auth/reset-password",
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      }),
    }),
    requestChangePassword: builder.mutation<{ message: string }, void>({
      query: () => ({
        url: "/api/auth/change-password/request",
        method: "POST",
      }),
    }),
    changePassword: builder.mutation<
      { message: string },
      { code: string; newPassword: string }
    >({
      query: (data) => ({
        url: "/api/auth/change-password",
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      }),
    }),
    // СДЭК отвечает через бэкенд каталога: свою ошибку он может прислать телом с кодом 200, а может молчать.
    // И то и другое — сбой запроса: оформление тогда не ждёт цену, а оставляет её менеджеру.
    getCdekCitiesData: builder.query<Array<ICdekCitySearchResponse>, string>({
      query: (data) => ({
        url: `/api/shipping/cities?city=${data}`,
        timeout: CDEK_TIMEOUT_MS,
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      }),
      transformResponse: (
        response: Array<ICdekCitySearchResponse>
      ): Array<ICdekCitySearchResponse> => {
        const russiaCitiesArr = response.filter(
          (item) => item.country === "Россия"
        );
        return russiaCitiesArr;
      },
    }),
    getCdekPoints: builder.query<Array<ICdekPointsResponse>, number>({
      query: (data) => ({
          url: `/api/shipping/points?city_code=${data}`,
          timeout: CDEK_TIMEOUT_MS,
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        }),
      transformResponse: (response: Array<ICdekPointsResponse>) => {
        if (!Array.isArray(response)) throw new Error("cdek_points");
        return response;
      },
    }),
    getCdekDeliveryPrice: builder.query<ICdekPriceResponse, {orderWeightArr: Array<{weight: number}>, cityTo: ICdekCitySearchResponse, totalPrice: number}>({
      query: (priceData) => {

        const data = {
            tariff_code: '138',
            from_location: {
              code: '137',
            },
            to_location: {
              code: priceData.cityTo.code.toString(),
            },
            services: [
              {
                code: 'INSURANCE',
                parameter: priceData.totalPrice.toString(),
              },
            ],
            packages: [...priceData.orderWeightArr],
        }


        return {
            url: "/api/shipping/calculate/",
            timeout: CDEK_TIMEOUT_MS,
            method: "POST",
            body: JSON.stringify(data),
            headers: {
            "Content-Type": "application/json",
            },
      }},
      transformResponse: (response: ICdekPriceResponse) => {
        if (!(response.total_sum > 0)) throw new Error("cdek_price");
        return response;
      },
    }),
    createOrder: builder.mutation<{id: string, price?: ICatalogPrice}, IOrderBody>({
      query: (data) => ({
        url: '/api/orders',
        method: 'POST',
        body: JSON.stringify(data),
        headers: {
          'Content-Type': 'application/json',
          'Content-length': '',
        },
      }),
      transformResponse: ({ id, price }: { id: string; price?: unknown }, _meta, order) => ({
        id,
        price: isCatalogPrice(price, order.items.length) ? price : undefined,
      }),
    }),
    createLead: builder.mutation<
      { message: string },
      {
        name: string;
        phone: string;
        roistat: string;
        utm?: Utm;
        email?: string;
        comment?: string;
        reference_url?: string;
      }
    >({
      query: (data) => ({
        url: '/api/leads/',
        method: 'POST',
        body: JSON.stringify(data),
        headers: {
          'Content-Type': 'application/json',
          'Content-length': '',
        },
      })
    }),
    promocodeValidation: builder.mutation<unknown, {user_promocode: string}>({
      query: (data) => ({
        url: '/api/promocodes/',
        method: 'POST',
        body: JSON.stringify(data),
        headers: {
          'Content-Type': 'application/json',
          'Content-length': '',
        },
      })
    }),
    getProducts: builder.query<{ data: IProduct[] }, void>({
      query: () => ({
        url: "/api/products",
        method: "GET",
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Products" as const,
                id: _id,
              })),
              { type: "Products", id: "LIST" },
            ]
          : [{ type: "Products", id: "LIST" }],
    }),
    /** Список админки: со скрытыми с сайта товарами. */
    getAdminProducts: builder.query<{ data: IProduct[] }, void>({
      query: () => ({
        url: "/api/products/admin",
        method: "GET",
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Products" as const,
                id: _id,
              })),
              { type: "Products", id: "LIST" },
            ]
          : [{ type: "Products", id: "LIST" }],
    }),
    importProductStock: builder.mutation<
      { data: IStockImportResult },
      { rows: IStockRow[]; dryRun: boolean }
    >({
      query: (body) => ({
        url: "/api/products/stock-import",
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      // Весь тип, а не LIST: кэш карточки товара держит старые остатки, и её сохранение затёрло бы загруженные.
      invalidatesTags: (result) => (result?.data.applied ? ["Products"] : []),
    }),
    getProductById: builder.query<{ data: IProduct }, string>({
      query: (id) => ({
        url: `/api/products/${id}`,
        method: "GET",
      }),
      providesTags: (_result, _error, id) => [{ type: "Products", id }],
    }),
    createProduct: builder.mutation<{ data: IProduct }, TProductInput>({
      query: (body) => ({
        url: "/api/products",
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: [{ type: "Products", id: "LIST" }],
    }),
    updateProduct: builder.mutation<
      { data: IProduct },
      { id: string; body: Partial<TProductInput> }
    >({
      query: ({ id, body }) => ({
        url: `/api/products/${id}`,
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Products", id },
        { type: "Products", id: "LIST" },
      ],
    }),
    deleteProduct: builder.mutation<
      { message: string; data: IProduct },
      string
    >({
      query: (id) => ({
        url: `/api/products/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Products", id },
        { type: "Products", id: "LIST" },
      ],
    }),
    uploadProductPhoto: builder.mutation<
      { data: { url: string } },
      { id: string; body: FormData }
    >({
      query: ({ id, body }) => ({
        url: `/api/products/${id}/photos`,
        method: "POST",
        body,
      }),
    }),
    deleteProductPhoto: builder.mutation<
      { data: IProduct },
      { id: string; url: string }
    >({
      query: ({ id, url }) => ({
        url: `/api/products/${id}/photos`,
        method: "DELETE",
        body: JSON.stringify({ url }),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Products", id },
        { type: "Products", id: "LIST" },
      ],
    }),
    getAdminBanners: builder.query<{ data: IBanner[] }, void>({
      query: () => ({
        url: "/api/banners/admin",
        method: "GET",
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Banners" as const,
                id: _id,
              })),
              { type: "Banners", id: "LIST" },
            ]
          : [{ type: "Banners", id: "LIST" }],
    }),
    getBannerById: builder.query<{ data: IBanner }, string>({
      query: (id) => ({
        url: `/api/banners/${id}`,
        method: "GET",
      }),
      providesTags: (_result, _error, id) => [{ type: "Banners", id }],
    }),
    createBanner: builder.mutation<{ data: IBanner }, TBannerInput>({
      query: (body) => ({
        url: "/api/banners",
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: [
        { type: "Banners", id: "LIST" },
        { type: "Banners", id: "PUBLIC" },
      ],
    }),
    updateBanner: builder.mutation<
      { data: IBanner },
      { id: string; body: Partial<TBannerInput> }
    >({
      query: ({ id, body }) => ({
        url: `/api/banners/${id}`,
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Banners", id },
        { type: "Banners", id: "LIST" },
        { type: "Banners", id: "PUBLIC" },
      ],
    }),
    deleteBanner: builder.mutation<
      { message: string; data: IBanner },
      string
    >({
      query: (id) => ({
        url: `/api/banners/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Banners", id },
        { type: "Banners", id: "LIST" },
        { type: "Banners", id: "PUBLIC" },
      ],
    }),
    uploadBannerImage: builder.mutation<{ data: { url: string } }, FormData>({
      query: (data) => ({
        url: "/api/banners/upload",
        method: "POST",
        body: data,
      }),
    }),
    getAdminBlogs: builder.query<{ data: IBlogPost[] }, void>({
      query: () => ({
        url: "/api/blog/admin",
        method: "GET",
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Blog" as const,
                id: _id,
              })),
              { type: "Blog", id: "LIST" },
            ]
          : [{ type: "Blog", id: "LIST" }],
    }),
    getBlogById: builder.query<{ data: IBlogPost }, string>({
      query: (id) => ({
        url: `/api/blog/${id}`,
        method: "GET",
      }),
      providesTags: (_result, _error, id) => [{ type: "Blog", id }],
    }),
    createBlog: builder.mutation<{ data: IBlogPost }, TBlogPostInput>({
      query: (body) => ({
        url: "/api/blog",
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: [{ type: "Blog", id: "LIST" }],
    }),
    updateBlog: builder.mutation<
      { data: IBlogPost },
      { id: string; body: Partial<TBlogPostInput> }
    >({
      query: ({ id, body }) => ({
        url: `/api/blog/${id}`,
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Blog", id },
        { type: "Blog", id: "LIST" },
      ],
    }),
    deleteBlog: builder.mutation<
      { message: string; data: IBlogPost },
      string
    >({
      query: (id) => ({
        url: `/api/blog/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Blog", id },
        { type: "Blog", id: "LIST" },
      ],
    }),
    uploadBlogCover: builder.mutation<{ data: { url: string } }, FormData>({
      query: (data) => ({
        url: "/api/blog/upload-cover",
        method: "POST",
        body: data,
      }),
    }),
    getCategories: builder.query<{ data: ICategory[] }, void>({
      query: () => ({
        url: "/api/categories",
        method: "GET",
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Categories" as const,
                id: _id,
              })),
              { type: "Categories", id: "LIST" },
            ]
          : [{ type: "Categories", id: "LIST" }],
    }),
    getCategoryById: builder.query<{ data: ICategory }, string>({
      query: (id) => ({
        url: `/api/categories/${id}`,
        method: "GET",
      }),
      providesTags: (_result, _error, id) => [{ type: "Categories", id }],
    }),
    createCategory: builder.mutation<{ data: ICategory }, TCategoryInput>({
      query: (body) => ({
        url: "/api/categories",
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: [{ type: "Categories", id: "LIST" }],
    }),
    updateCategory: builder.mutation<
      { data: ICategory },
      { id: string; body: Partial<TCategoryInput> }
    >({
      query: ({ id, body }) => ({
        url: `/api/categories/${id}`,
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Categories", id },
        { type: "Categories", id: "LIST" },
      ],
    }),
    deleteCategory: builder.mutation<
      { message: string; data: ICategory },
      string
    >({
      query: (id) => ({
        url: `/api/categories/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Categories", id },
        { type: "Categories", id: "LIST" },
      ],
    }),
    getTags: builder.query<{ data: ITag[] }, void>({
      query: () => ({
        url: "/api/tags",
        method: "GET",
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Tags" as const,
                id: _id,
              })),
              { type: "Tags", id: "LIST" },
            ]
          : [{ type: "Tags", id: "LIST" }],
    }),
    getTagById: builder.query<{ data: ITag }, string>({
      query: (id) => ({
        url: `/api/tags/${id}`,
        method: "GET",
      }),
      providesTags: (_result, _error, id) => [{ type: "Tags", id }],
    }),
    createTag: builder.mutation<{ data: ITag }, TTagInput>({
      query: (body) => ({
        url: "/api/tags",
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: [{ type: "Tags", id: "LIST" }],
    }),
    updateTag: builder.mutation<
      { data: ITag },
      { id: string; body: Partial<TTagInput> }
    >({
      query: ({ id, body }) => ({
        url: `/api/tags/${id}`,
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Tags", id },
        { type: "Tags", id: "LIST" },
      ],
    }),
    deleteTag: builder.mutation<
      { message: string; data: ITag },
      string
    >({
      query: (id) => ({
        url: `/api/tags/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Tags", id },
        { type: "Tags", id: "LIST" },
      ],
    }),
    getAdminPromoBar: builder.query<{ data: PromoBarAdmin }, void>({
      query: () => ({ url: "/api/promo-bar/admin", method: "GET" }),
      providesTags: [{ type: "PromoBar", id: "ADMIN" }],
    }),
    updatePromoBar: builder.mutation<{ data: PromoBarAdmin }, PromoBarAdmin>({
      query: (body) => ({ url: "/api/promo-bar", method: "PUT", body }),
      invalidatesTags: [{ type: "PromoBar", id: "ADMIN" }],
    }),
    getAdminPromocodes: builder.query<{ data: IPromocode[] }, void>({
      query: () => ({
        url: "/api/promocodes/admin",
        method: "GET",
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Promocodes" as const,
                id: _id,
              })),
              { type: "Promocodes", id: "LIST" },
            ]
          : [{ type: "Promocodes", id: "LIST" }],
    }),
    getPromocodeById: builder.query<{ data: IPromocode }, string>({
      query: (id) => ({
        url: `/api/promocodes/admin/${id}`,
        method: "GET",
      }),
      providesTags: (_result, _error, id) => [{ type: "Promocodes", id }],
    }),
    createPromocode: builder.mutation<{ data: IPromocode }, TPromocodeInput>({
      query: (body) => ({
        url: "/api/promocodes/admin",
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: [{ type: "Promocodes", id: "LIST" }],
    }),
    updatePromocode: builder.mutation<
      { data: IPromocode },
      { id: string; body: Partial<TPromocodeInput> }
    >({
      query: ({ id, body }) => ({
        url: `/api/promocodes/admin/${id}`,
        method: "PATCH",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Promocodes", id },
        { type: "Promocodes", id: "LIST" },
      ],
    }),
    deletePromocode: builder.mutation<{ data: IPromocode }, string>({
      query: (id) => ({
        url: `/api/promocodes/admin/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Promocodes", id },
        { type: "Promocodes", id: "LIST" },
      ],
    }),
    getAdminOrders: builder.query<IAdminOrdersPage, TAdminOrdersQuery>({
      query: ({ search, from, to, hideTest, source, delivery, promo, print, quality, sort, dir, page, limit }) => {
        const params = new URLSearchParams();
        if (search) params.set("search", search);
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        if (hideTest) params.set("hideTest", "1");
        if (source) params.set("source", source);
        if (delivery) params.set("delivery", delivery);
        if (promo) params.set("promo", promo);
        if (print) params.set("print", print);
        if (quality) params.set("quality", quality);
        if (sort) params.set("sort", sort);
        if (dir) params.set("dir", dir);
        if (page) params.set("page", String(page));
        if (limit) params.set("limit", String(limit));
        return { url: `/api/orders/admin?${params}`, method: "GET" };
      },
      providesTags: [{ type: "Orders", id: "LIST" }],
    }),
    getAdminOrder: builder.query<{ data: IAdminOrder }, string>({
      query: (id) => ({ url: `/api/orders/admin/${id}`, method: "GET" }),
      providesTags: (_result, _error, id) => [{ type: "Orders", id }],
    }),
    forgetOrderCustomer: builder.mutation<{ data: IAdminOrder }, string>({
      query: (id) => ({ url: `/api/orders/admin/${id}/forget`, method: "POST" }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Orders", id },
        { type: "Orders", id: "LIST" },
      ],
    }),
    getOrdersSummary: builder.query<IOrdersSummary, void>({
      query: () => ({ url: "/api/orders/admin/summary", method: "GET" }),
      providesTags: [{ type: "Orders", id: "SUMMARY" }],
    }),
    setOrderTestFlag: builder.mutation<{ data: IAdminOrder }, { id: string; isTest: boolean }>({
      query: ({ id, isTest }) => ({
        url: `/api/orders/admin/${id}`,
        method: "PATCH",
        body: JSON.stringify({ isTest }),
        headers: { "Content-Type": "application/json" },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Orders", id },
        { type: "Orders", id: "LIST" },
        { type: "Orders", id: "SUMMARY" },
      ],
    }),
  }),
});

export const {
  useGetCdekCitiesDataQuery,
  useGetCdekPointsQuery,
  useGetCdekDeliveryPriceQuery,
  useCreateOrderMutation,
  useImportProductStockMutation,
  useCreateLeadMutation,
  usePromocodeValidationMutation,
  useRegisterMutation,
  useVerifyOtpMutation,
  useResendOtpMutation,
  useLoginMutation,
  useLogoutMutation,
  useGetMeQuery,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useRequestChangePasswordMutation,
  useChangePasswordMutation,
  useGetProductsQuery,
  useGetAdminProductsQuery,
  useGetProductByIdQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
  useUploadProductPhotoMutation,
  useDeleteProductPhotoMutation,
  useGetAdminBannersQuery,
  useGetAdminPromoBarQuery,
  useUpdatePromoBarMutation,
  useGetBannerByIdQuery,
  useCreateBannerMutation,
  useUpdateBannerMutation,
  useDeleteBannerMutation,
  useUploadBannerImageMutation,
  useGetAdminBlogsQuery,
  useGetBlogByIdQuery,
  useCreateBlogMutation,
  useUpdateBlogMutation,
  useDeleteBlogMutation,
  useUploadBlogCoverMutation,
  useGetCategoriesQuery,
  useGetCategoryByIdQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useGetTagsQuery,
  useGetTagByIdQuery,
  useCreateTagMutation,
  useUpdateTagMutation,
  useDeleteTagMutation,
  useGetAdminPromocodesQuery,
  useGetPromocodeByIdQuery,
  useCreatePromocodeMutation,
  useUpdatePromocodeMutation,
  useDeletePromocodeMutation,
  useGetAdminOrdersQuery,
  useGetAdminOrderQuery,
  useGetOrdersSummaryQuery,
  useSetOrderTestFlagMutation,
  useForgetOrderCustomerMutation,
} = api;
