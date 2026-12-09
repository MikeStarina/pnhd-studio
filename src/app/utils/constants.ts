import { IProduct, ICategory } from "./types";
import { IBlogPost, TBlogPosts } from "./types";
import { typograph } from "@/components/site/typograph";
import { preparePostHtml } from "./post-html";
import { retry } from "@reduxjs/toolkit/query";
import { parsePromoBar, type PromoBarSetting } from "./promo-bar";


export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.pnhd.ru';
export const CDN_URL = 'https://cdn.pnhd.ru';

export const ACQUIRE_RATIO = 0.965 //комиссия эквайринга

const checkResponse = (res: any) => {
    if (res.ok || res.created) {
        return res.json() as Array<IProduct>;
    }
    return res.json().then((err: any) => Promise.reject(err));
};


/** Товары из API; при сбое API бросает ошибку — для страниц, где «нет ответа» и «нет товара» значат разное */
export const fetchProducts = async (searchParams?: Record<string, string>): Promise<IProduct[]> => {
    const query = searchParams ? `?${new URLSearchParams(searchParams)}` : '';
    const res = await fetch(`${apiBaseUrl}/api/products${query}`, {
        next: { revalidate: 3600, tags: ['shopDataTag'] },
        headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Products API answered ${res.status}`);
    const json: { data?: IProduct[] } = await res.json();
    // Товар без цены не продаём: ни в каталоге, ни по прямой ссылке (иначе он попадает в корзину за 0 ₽)
    return (json.data ?? []).filter((product) => product.price > 0);
};

export const getShopData = async (searchParams?: { [n: string]: string }) => {
    try {
        return await fetchProducts(searchParams);
    } catch (err) {
        // Docker/CI build must not fail when API is unreachable (e.g. first stage deploy)
        console.warn('getShopData failed:', err);
        return [];
    }
}

export const getCategoriesData = async (): Promise<ICategory[]> => {
    try {
        const res: { data: ICategory[] } = await fetch(`${apiBaseUrl}/api/categories`, {
            next: { revalidate: 3600, tags: ['categoriesDataTag'] },
            headers: {
                'Content-Type': 'application/json',
            },
        }).then(checkResponse);
        return res?.data ?? [];
    } catch (err) {
        console.warn('getCategoriesData failed:', err);
        return [];
    }
}

/**
 * Статьи блога. Сбой API — исключение, а не пустой список: страница с ошибкой не кэшируется,
 * и при обновлении по revalidate Next оставляет прежнюю удачную версию, а не пустой блог или 404 на час.
 */
export const getPosts = async (): Promise<TBlogPosts> => {
    const posts = await fetch(`${apiBaseUrl}/api/blog`, {
        next: { revalidate: 3600, tags: ['blogTag'] },
    }).then(checkResponse);

    // Тексты из админки приходят без неразрывных пробелов — расставляем один раз здесь, для списка и статьи
    if (!posts?.posts) return { posts: [] };
    return {
        ...posts,
        posts: await Promise.all(
            posts.posts.map(async (post: IBlogPost) => ({
                ...post,
                // Поля из админки могут быть пустыми: одна такая статья не должна обнулять весь блог
                title: typograph(post.title ?? ''),
                subtitle: post.subtitle && typograph(post.subtitle),
                blog: { __html: await preparePostHtml(post.blog?.__html ?? '') },
            }))
        ),
    };
}

export const feedbackArr = [
    {
        id: 1,
        name: 'наташа п.',
        feedback: 'Делала худи подарок. Качество огонь, клиент доволен :)',
    },
    {
        id: 2,
        name: 'дарья т.',
        feedback: 'Отличные футболки, особенно порадовал оверсайз (обычно его никто не делает) ну и качество печати!',
    },
    {
        id: 3,
        name: 'ира м.',
        feedback: 'Стирала толстовку уже раз 10. Печать как новая!',
    },
    {
        id: 4,
        name: 'саша м.',
        feedback: 'Ребята, спасибо! Очень выручили когда нужно было срочно напечатать! Качество отличное!',
    },
    {
        id: 5,
        name: 'елизавета к.',
        feedback: 'Хорошее место и очень приветливая девушка-администратор. Все показала, рассказала об уходе и красиво запаковала.',
    },
    {
        id: 6,
        name: 'дарья м.',
        feedback: 'Очень понравился сервис и результат печати. Всё качественно, быстро.',
    },
    {
        id: 7,
        name: 'соня к.',
        feedback: 'Обалденные ребята. Сделали качественно, недорого. Я считаю, что могли бы даже побольше взять…Однозначно рекомендую',
    },
]




/**
 * Настройка полосы над шапкой. Любой сбой или неверный ответ — null: полосы просто нет, страница не ломается.
 * Обновляется раз в минуту. Без тега кэша: её читает корневой layout, и сброс тега пометил бы устаревшими все страницы,
 * а страницы с dynamicParams = false (методы, текстиль, принты) после такого сброса отвечают 404 до выкладки.
 */
export const getPromoBarData = async (): Promise<PromoBarSetting | null> => {
    try {
        const res = await fetch(`${apiBaseUrl}/api/promo-bar`, { next: { revalidate: 60 } });
        if (!res.ok) return null;
        const setting = parsePromoBar((await res.json())?.data);
        return setting && { ...setting, badge: typograph(setting.badge), textLong: typograph(setting.textLong), textShort: typograph(setting.textShort) };
    } catch (err) {
        console.warn('getPromoBarData failed:', err);
        return null;
    }
};
