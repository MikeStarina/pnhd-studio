import { IProduct, ICategory } from "./types";
import { IBlogPost, TBlogPosts } from "./types";
import { typograph, typographHtml } from "@/components/site/typograph";
import { retry } from "@reduxjs/toolkit/query";



export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.pnhd.ru';
export const CDN_URL = 'https://cdn.pnhd.ru';

export const ACQUIRE_RATIO = 0.965 //комиссия эквайринга

export const checkResponse = (res: any) => {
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

        // Тексты из админки приходят без неразрывных пробелов — расставляем один раз здесь, для списка и статьи
        return posts?.posts
            ? {
                  ...posts,
                  posts: posts.posts.map((post: IBlogPost) => ({
                      ...post,
                      // Поля из админки могут быть пустыми: одна такая статья не должна обнулять весь блог
                      title: typograph(post.title ?? ''),
                      subtitle: post.subtitle && typograph(post.subtitle),
                      blog: { __html: typographHtml(post.blog?.__html ?? '') },
                  })),
              }
            : { posts: [] };
    } catch (err) {
        console.warn('getPosts failed:', err);
        return { posts: [] };
    }
}

export const tumblers = ['DTG', 'DTF', 'ТЕРМОПЕРЕНОС', 'ВЫШИВКА'];

export const prices = [
    {
        name: 'DTG',
        prices: [
            {
                format: 'А6',
                price: '400 Р. / 500 Р.',
                white: 400,
                color: 500,
            },
            {
                format: 'А5',
                price: '500 Р. / 650 Р.',
                white: 500,
                color: 650,
            },
            {
                format: 'А4',
                price: '650 Р. / 800 Р.',
                white: 650,
                color: 800,
            },
            {
                format: 'А3',
                price: '800 Р. / 900 Р.',
                white: 800,
                color: 900,
            },
            {
                format: 'А3+',
                price: '900 Р. / 1100 Р.',
                white: 900,
                color: 1100,
            },
        ]
    },
    {
        name: 'DTF',
        prices: [
            {
                format: 'mini',
                price: '400 Р.'
            },
            {
                format: 'А6',
                price: '450 Р.'
            },
            {
                format: 'А5',
                price: '550 Р.'
            },
            {
                format: 'А4',
                price: '700 Р.'
            },
            {
                format: 'А3',
                price: '850 Р.'
            },
            {
                format: 'А3+',
                price: '1050 Р.'
            },
        ]
    },
    {
        name: 'ТЕРМОПЕРЕНОС',
        prices: [
            {
                format: 'mini',
                price: '400 Р.'
            },
            {
                format: 'А6',
                price: '550 Р.'
            },
            {
                format: 'А5',
                price: '700 Р.'
            },
            {
                format: 'А4',
                price: '950 Р.'
            },
            {
                format: 'А3',
                price: '1050 Р.'
            },
            {
                format: 'А3+',
                price: '1200 Р.'
            },
        ]
    },
    {
        name: 'ВЫШИВКА',
        prices: [
            {
                format: 'А6',
                price: '900 Р.'
            },
            {
                format: 'А5',
                price: '1100 Р.'
            },
            {
                format: 'А4',
                price: '1600 Р.'
            },
            {
                format: 'А3',
                price: '2100 Р.'
            },
        ]
    },
]

export const dtgPriceForFormat = (format: string, isWhite: boolean): number => {
    const group = prices.find((item) => item.name === 'DTG');
    const row = group?.prices.find((item) => item.format === format) as { white?: number; color?: number } | undefined;
    if (typeof row?.white !== 'number' || typeof row.color !== 'number') return 0;
    return isWhite ? row.white : row.color;
};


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


export const faqArr = [
    {
        title: 'В какие дни работает студия?',
        text: 'Ежедневно с 10 до 20 часов. Без выходных',
    },
    {
        title: 'Как к вам проехать?',
        text: 'Повернуть с Каменноостровского проспекта на улицу Чапыгина и пройти к следующему крыльцу после Wildberries',
    },
    {
        title: 'Можно ли сделать шелкографию на 1 штуку?',
        text: 'Шелкография — тиражный метод печати, делаем её только для заказов от 50 штук. Ближайший аналог — DTF',
    },
    {
        title: 'Есть ли доставка?',
        text: `По СПб можно вызвать к нам курьера
            любой службы. Укажи номер заказа
            в комментариях и вызови доставку
            до двери.
            
            По РФ доставляем через СДЭК.
            Если нужна другая транспортная
            компания, то её можно вызвать самостоятельно`,
    },
    {
        title: 'Можно ли вышить/напечатать логотип известного бренда?',
        text: `Мы можем отказать в печати
        логотипа бренда, чтобы не нарушать
        авторские права, либо запросить
        подтверждение прав`,
    },
]


export function getCookie(cookie: string) {
    return cookie.split('; ').reduce((acc, item) => {
        const [name, value] = item.split('=')
        //@ts-ignore
        acc[name] = value
        return acc
    }, {})
}


export const urlQueryStringToObject = (searchParams: string) => {
    let obj = {};
    if (searchParams.includes('#')) {
        searchParams = searchParams.substring(0, searchParams.indexOf('#'));
    }
    const paramsArr = searchParams.split('&');
    paramsArr.forEach((param) => {
        const keyValueArr = param.split('=')
        if (keyValueArr[0].includes('utm') ||
            keyValueArr[0].includes('rs') ||
            keyValueArr[0].includes('roistat')
        ) {
            obj = {
                ...obj,
                [keyValueArr[0]]: keyValueArr[1]
            }
        }
    })
    return obj;
}

export const getCurrentUrl = (pathname: string, searchParams?: URLSearchParams) => {
    const search = searchParams?.toString() ? `?${searchParams.toString()}` : '';
    return `${pathname}${search}`;
}


export function getCurrentPath(): Array<string> {
    let currentDir: RegExpMatchArray | null = __dirname.match(/(?<=[\/\\]app[\/\\]).+/)
    let path: Array<string> = []

    if (currentDir) {
        path = currentDir[0].split(/\/\\]/)
    }

    return path
}


/*
{
  "post_id": 001,
  "title": "TEST POST",
  "subtitle": "Test subtitle",
  "slug": "test-slug",
  "createdAt": "27.07.2024",
  "cover": `${apiBaseUrl}/images/classic_tee/white_main.jpg`,
  "likes": 300,
  "hashtags": ["#test1","test2","test3"],
  "author": "Mike Starina",
  "blog": {"__html": ""}
}
*/