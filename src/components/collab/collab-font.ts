import { Anonymous_Pro } from 'next/font/google';

/** Машинописный шрифт Creative Fire Department (Deza) — только для блоков коллаба */
export const collabMono = Anonymous_Pro({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '700'],
  variable: '--font-collab-mono',
  display: 'swap',
});
