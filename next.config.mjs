import { readFileSync, writeFileSync } from 'node:fs';

const distDir = process.env.NEXT_DIST_DIR || '.next';
// Next дописывает в include tsconfig путь своей папки сборки. Временные сборки (e2e, проверки) пишут его в свой
// tsconfig.tmp.json вне git, иначе tsconfig.json копит пути давно удалённых папок.
const tsconfigPath = distDir === '.next' ? 'tsconfig.json' : 'tsconfig.tmp.json';
if (tsconfigPath !== 'tsconfig.json') {
    // Next 14 дописывает путь в include самого файла, поэтому include копируется из основного tsconfig.
    const { include, exclude } = JSON.parse(readFileSync('tsconfig.json', 'utf8'));
    writeFileSync(tsconfigPath, `${JSON.stringify({ extends: './tsconfig.json', include, exclude }, null, 2)}\n`);
}

/** @type {import('next').NextConfig} */
const nextConfig = {
    output: 'standalone',
    poweredByHeader: false,
    // Отдельная папка сборки для параллельных серверов (e2e, второй dev): общая .next ломается при одновременной записи.
    distDir,
    typescript: { tsconfigPath },
    transpilePackages: ['mui-tel-input'],
    // src/instrumentation.ts: повторная отправка заявок стартует вместе с сервером.
    experimental: { instrumentationHook: true },
    webpack: (config) => {
        config.externals = [...config.externals, { canvas: 'canvas' }]; // required to make Konva & react-konva work
        return config;
    },
    async headers() {
        // Файлы из public не хешируются по содержимому: неделя + фоновое обновление, без immutable.
        const publicCache = {key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400'};
        return [{
            source: '/home/:path*',
            headers: [publicCache],
        }, {
            source: '/brand/:path*',
            headers: [publicCache],
        }, {
            source: '/:path*',
            headers: [
                {key: 'X-Content-Type-Options', value: 'nosniff'},
                {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
                {key: 'Strict-Transport-Security', value: 'max-age=31536000'},
                {key: 'Permissions-Policy', value: 'camera=(), microphone=(), usb=()'},
                // Встраивать сайт можно только к себе и в Метрику: Вебвизор проигрывает записи сессий во фрейме.
                // Полную CSP не задаём: Метрика, Roistat и карты подгружают скрипты с меняющихся адресов.
                {
                    key: 'Content-Security-Policy',
                    value: "frame-ancestors 'self' https://metrika.yandex.ru https://metrika.yandex.by https://metrica.yandex.com https://metrica.yandex.com.tr https://webvisor.com https://*.webvisor.com",
                },
            ],
        }];
    },
    async redirects() {
        return [
            {
                source: '/kak-stirat-futbolki-s-printom',
                destination: '/blog',
                permanent: true, // 308 redirect
            },
            {source: '/shop/:slug/constructor', destination: '/constructor?product=:slug', permanent: true}, // старый 3D-конструктор удалён
            // Товары, снятые с каталога после 26.11.2026: адреса остались в поиске — ведём на ту же модель или тот же
            // тип изделия ближайшего цвета, печатные модели без аналога — в каталог.
            ...Object.entries({
                'longsliv-classic-belyj-man': 'longsliv-classic-belyj-woman',
                'longsliv-regular-92-8-fuksiya': 'longsliv-classic-chernyj-woman',
                'svitshot-classic-bordovyj-man': 'svitshot-classic-chernyj-man',
                'forever_sexy_futbolka': '',
                'futbolka-pinterest': '',
                'futbolka-oversize-chernaya-man': 'futbolka-classic-chernaya-man',
                'futbolka-kids-belaya': 'futbolka-kids-chernaya',
                'shopper-classic-belyj': 'shopper-classic-seryj',
                'shopper-classic-neokrashennyj': 'shopper-classic-seryj',
                'hudi-classic-pesochnyj-man': 'hudi-classic-belyj-man',
                'hudi-regular-70-30-molochnyj': 'hudi-classic-belyj-man',
                'hudi-regular-80-20-bezhevyj': 'hudi-classic-belyj-man',
                'hudi-regular-70-30-seryj': 'hudi-classic-chernyj-man',
                'hudi-oversize-chernyj-man': 'hudi-classic-chernyj-man',
                'hudi-freefit-70-30-seryj': 'hudi-freefit-black',
            }).map(([from, to]) => ({
                source: `/shop/${from}`,
                destination: to ? `/shop/${to}` : '/shop',
                permanent: true,
            })),
            {source: '/auth/account', destination: '/profile', permanent: true},
            {source: '/auth/account/:path*', destination: '/profile', permanent: true},
            {source: '/admin', destination: '/profile', permanent: true},
            {source: '/admin/products', destination: '/profile/products', permanent: true},
            {source: '/admin/products/:path*', destination: '/profile/products/:path*', permanent: true},
            {source: '/admin/banners', destination: '/profile/banners', permanent: true},
            {source: '/admin/banners/:path*', destination: '/profile/banners/:path*', permanent: true},
            {source: '/admin/blog', destination: '/profile/blog', permanent: true},
            {source: '/admin/blog/:path*', destination: '/profile/blog/:path*', permanent: true},
            {source: '/page23123483.html', destination: '/', permanent: true},
            {source: '/.well-known/apple-app-site-association', destination: '/', permanent: true},
            {source: '/shop%20%D0%BE%D1%82%D0%B7%D1%8B%D0%B2%D1%8B', destination: '/shop', permanent: true},
            {source: '/tproduct/1-352755267661-klassicheskii-hudi-kakao', destination: '/shop?type=hoodie', permanent: true},
            {source: '/.well-known/apple-app-site-association', destination: '/', permanent: true},
        ]
    },
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'cdn.pnhd.ru',
                pathname: '/**',
            },
            {
                protocol: 'https',
                hostname: 'pnhdstudioapi.ru',
                pathname: '/**',
            },
            {
                protocol: 'https',
                hostname: 'api.pnhd.ru',
                pathname: '/**',
            },
            {
                protocol: 'https',
                hostname: 'api-stage.pnhd.ru',
                pathname: '/**',
            },
            // Local backend (NEXT_PUBLIC_API_URL=http://localhost:8100) builds image URLs from its own host.
            ...(process.env.NODE_ENV === 'development'
                ? [{ protocol: 'http', hostname: 'localhost', pathname: '/**' }]
                : []),
        ],
    },
};

export default nextConfig;
