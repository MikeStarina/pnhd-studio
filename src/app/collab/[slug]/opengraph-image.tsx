import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { COLLABS } from '@/components/collab/collabs';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Коллаборация Пинхэд Студии';

export const generateStaticParams = () => COLLABS.map((collab) => ({ slug: collab.slug }));

/** Файл из public как data URL: картинки превью собираются при сборке, без запросов к сайту */
const asDataUrl = async (src: string) =>
  `data:image/png;base64,${(await readFile(join(process.cwd(), 'public', src))).toString('base64')}`;

/**
 * Превью ссылки на коллаб (Telegram, соцсети): бумага партнёра, логотипы парой, название проекта латиницей и знак.
 * Цвета — из темы коллаба в tokens.css; CSS-переменные здесь недоступны, поэтому значения повторены.
 */
const OpengraphImage = async ({ params }: { params: { slug: string } }) => {
  const collab = COLLABS.find((item) => item.slug === params.slug) ?? COLLABS[0];
  const [lockup, badge, display] = await Promise.all([
    asDataUrl(collab.art.lockup.src),
    asDataUrl(collab.art.badge.src),
    // Заголовочный шрифт сайта (Roboto Condensed Black): в превью нельзя взять переменный woff2 из layout
    readFile(join(process.cwd(), 'public', 'fonts', 'og', 'roboto-condensed-latin-900.woff')),
  ]);

  return new ImageResponse(
    (
      <div style={{ display: 'flex', width: '100%', height: '100%', background: '#e4dcd1', color: '#2d2726', padding: 64, fontFamily: 'Roboto Condensed' }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse принимает только img */}
          <img src={lockup} width={440} height={220} alt="" />
          <div style={{ display: 'flex', fontSize: 120, fontWeight: 900, lineHeight: 0.92, textTransform: 'uppercase' }}>
            Creative Fire Department
          </div>
          <div style={{ display: 'flex', fontSize: 28, fontWeight: 900, letterSpacing: 2, textTransform: 'uppercase' }}>studio.pnhd.ru</div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse принимает только img */}
        <img src={badge} width={330} height={404} alt="" style={{ alignSelf: 'center', transform: 'rotate(8deg)' }} />
      </div>
    ),
    { ...size, fonts: [{ name: 'Roboto Condensed', data: display, weight: 900, style: 'normal' }] },
  );
};

export default OpengraphImage;
