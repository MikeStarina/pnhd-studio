import { IProduct, ICategory } from "./types";
import { IBlogPost, TBlogPosts } from "./types";
import { typograph, typographHtml } from "@/components/site/typograph";
import { retry } from "@reduxjs/toolkit/query";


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
    return json.data ?? [];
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

export const getPosts = async (): Promise<TBlogPosts> => {
    try {
        const posts = await fetch(`${apiBaseUrl}/api/blog`, {
            next: { revalidate: 3600, tags: ['blogTag'] },
        }).then(checkResponse);

        // Текст поста выводится как HTML: оставляем только разметку редактора админки, чтобы в страницу не попали
        // скрипты, обработчики событий и ссылки javascript:. Библиотека тяжёлая, на сервере грузится по требованию.
        const { default: sanitizeHtml } = await import('sanitize-html');
        const cleanPostHtml = (html: string) =>
            sanitizeHtml(html, {
                allowedTags: ['p', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 's', 'u', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li', 'br', 'hr', 'a'],
                allowedAttributes: { a: ['href', 'target', 'rel'] },
                allowedSchemes: ['http', 'https', 'mailto', 'tel'],
            });

        // Тексты из админки приходят без неразрывных пробелов — расставляем один раз здесь, для списка и статьи
        return posts?.posts
            ? {
                  ...posts,
                  posts: posts.posts.map((post: IBlogPost) => ({
                      ...post,
                      // Поля из админки могут быть пустыми: одна такая статья не должна обнулять весь блог
                      title: typograph(post.title ?? ''),
                      subtitle: post.subtitle && typograph(post.subtitle),
                      blog: { __html: typographHtml(cleanPostHtml(post.blog?.__html ?? '')) },
                  })),
              }
            : { posts: [] };
    } catch (err) {
        console.warn('getPosts failed:', err);
        return { posts: [] };
    }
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


