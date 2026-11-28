import React from 'react';
import { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { SITE_INFO } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import Steps, { type Step } from '@/components/home/steps/steps';
import MoreLink from '@/components/home/more-link/more-link';
import { constructorHref, contactsHref, ogImageHref } from '@/components/site/links';
import cover from '../../../public/photos_screen_image_two.png';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Как заказать вещь с принтом в конструкторе — Pinhead Studio',
  description:
    'Инструкция к конструктору Pinhead Studio: выбери футболку, худи или шоппер, загрузи картинку или добавь текст, проверь зону печати, выбери размеры и положи в корзину.',
  keywords: 'конструктор принтов, печать на футболке, как заказать принт, инструкция',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/howto' },
  openGraph: { type: 'website', title: 'Как заказать вещь с принтом — Pinhead Studio', images: ogImageHref },
};

// Шаги и подсказки описывают конструктор /constructor как он есть: при правке конструктора сверять тексты
const steps: Step[] = [
  {
    title: 'Выбери вещь',
    text: <>Футболка, худи, лонгслив, свитшот или шоппер и&nbsp;цвет&nbsp;— в&nbsp;конструкторе или кнопкой «Нанести принт» в&nbsp;каталоге</>,
  },
  { title: 'Нанеси принт', text: <>Своя картинка, текст или готовый принт&nbsp;— на&nbsp;перед, спину или рукав</> },
  { title: 'Выбери размеры', text: <>Отметь размеры и&nbsp;количество&nbsp;— цена за&nbsp;штуку и&nbsp;итог видны сразу</> },
  {
    title: 'Оформи заказ',
    text: <>Положи в&nbsp;корзину и&nbsp;оформи. Забрать можно в&nbsp;студии, курьером по&nbsp;Петербургу или СДЭК по&nbsp;России</>,
  },
];

type Tip = { title: string; text: React.ReactNode };

const printTips: Tip[] = [
  {
    title: 'Своя картинка',
    text: (
      <>
        PNG, JPG, WEBP, SVG или фото с&nbsp;iPhone, до&nbsp;15&nbsp;МБ. Под картинкой видно, хватит&nbsp;ли ей качества
        для печати. Лучше всего&nbsp;— SVG или PNG без фона. Пустые поля по&nbsp;краям конструктор убирает сам, а&nbsp;лишнее
        можно отрезать кнопкой «Кадрировать»
      </>
    ),
  },
  {
    title: 'Текст',
    text: <>Напиши свой текст и&nbsp;выбери шрифт, цвет, жирный или курсив. Можно добавить обводку и&nbsp;изогнуть строку дугой</>,
  },
  {
    title: 'Готовые принты',
    text: <>Возьми принт из&nbsp;коллекции и&nbsp;поменяй в&nbsp;нём текст или вставь своё фото в&nbsp;рамку</>,
  },
  {
    title: 'Положение и размер',
    text: (
      <>
        Нажми на&nbsp;принт и&nbsp;двигай его пальцем или мышью. Ручки на&nbsp;рамке поворачивают, меняют размер, дублируют
        и&nbsp;удаляют. Кнопки в&nbsp;панели принта ставят его ровно по&nbsp;центру или вписывают в&nbsp;зону печати
        максимально крупно
      </>
    ),
  },
  {
    title: 'Зона печати',
    text: (
      <>
        Печатаем только то, что внутри зоны. Если часть принта выходит за&nbsp;неё, конструктор подсветит это, и&nbsp;в&nbsp;корзину
        вещь не&nbsp;ляжет, пока не&nbsp;сдвинешь или не&nbsp;уменьшишь принт
      </>
    ),
  },
];

const orderTips: Tip[] = [
  {
    title: 'Перед, спина, рукава',
    text: (
      <>
        Переключай место нанесения: у&nbsp;каждого свой принт. Рукава есть у&nbsp;одежды, у&nbsp;худи&nbsp;— ещё карман,
        у&nbsp;шоппера&nbsp;— две стороны
      </>
    ),
  },
  {
    title: 'DTG или DTF',
    text: (
      <>
        DTG&nbsp;— мягкий принт, лучше всего на&nbsp;белом и&nbsp;светлом хлопке, хорош для фото и&nbsp;градиентов.
        DTF&nbsp;— яркие цвета на&nbsp;ткани любого цвета и&nbsp;чёткие мелкие детали. На&nbsp;рукавах печатаем DTF
      </>
    ),
  },
  {
    title: 'Несколько цветов',
    text: <>В&nbsp;одном заказе можно взять одну вещь в&nbsp;нескольких цветах: размеры для каждого цвета отмечаются отдельно</>,
  },
  {
    title: 'Дизайн не пропадёт',
    text: (
      <>
        Дизайн хранится в&nbsp;браузере вместе с&nbsp;картинками: закрыл вкладку&nbsp;— при возвращении конструктор
        предложит продолжить
      </>
    ),
  },
  {
    title: 'Правки из корзины',
    text: <>В&nbsp;корзине можно поменять количество по&nbsp;размерам, а&nbsp;кнопка «Изменить принт» снова открывает дизайн в&nbsp;конструкторе</>,
  },
  {
    title: 'Файлы для печати',
    text: <>Есть готовый макет? При оформлении приложи его: PDF, AI, PSD, EPS, CDR, TIFF и&nbsp;другие, до&nbsp;10&nbsp;файлов по&nbsp;50&nbsp;МБ</>,
  },
];

const TipList: React.FC<{ title: string; items: Tip[] }> = ({ title, items }) => (
  <div className={styles.group}>
    <h3 className={styles.groupTitle}>{title}</h3>
    <dl className={styles.tips} data-reveal-group>
      {items.map((tip) => (
        <div key={tip.title} className={styles.tip}>
          <dt className={styles.tipTitle}>{tip.title}</dt>
          <dd className={styles.tipText}>{tip.text}</dd>
        </div>
      ))}
    </dl>
  </div>
);

/** «Как заказать»: обложка, четыре шага заказа и подсказки по конструктору — принт и оформление. */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" labelledBy="howto-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Как заказать', href: '/howto' }]} />
      </div>
      <SectionHead
        as="h1"
        titleId="howto-title"
        title="Как заказать вещь с&nbsp;принтом"
        lead="Сначала выбираешь вещь, потом наносишь принт&nbsp;— как в&nbsp;обычном магазине одежды. Цена видна сразу"
      />
      <div className={styles.about} data-reveal>
        <div className={styles.cover}>
          <Image
            src={cover}
            alt="Яркие принты на ткани крупным планом"
            className={styles.image}
            priority
            sizes="(max-width: 1023px) 100vw, 40vw"
          />
        </div>
        <div className={styles.aboutBody}>
          <h2 className={styles.aboutTitle}>О&nbsp;сайте и&nbsp;конструкторе</h2>
          <div className={styles.aboutText}>
          <p>
            Заказывать одежду с&nbsp;принтом онлайн долго было мучением: в&nbsp;каждом сервисе что-то мешало, а&nbsp;сам
            заказ растягивался. Поэтому мы сделали свой конструктор с&nbsp;нуля.
          </p>
          <p>
            <strong>Сначала вещь, потом принт.</strong> Во&nbsp;многих конструкторах сразу просят загрузить картинку,
            а&nbsp;выбор изделия прячется где-то ниже. Нам ближе обычный магазин одежды: выбираешь футболку или худи,
            а&nbsp;потом наносишь на&nbsp;неё принт.
          </p>
          <p>
            <strong>Всё нужное&nbsp;— без хаоса.</strong> Текст со&nbsp;шрифтами и&nbsp;обводкой, готовые принты,
            кадрирование и&nbsp;выравнивание по&nbsp;зоне печати есть прямо в&nbsp;конструкторе, а&nbsp;цена считается
            сразу, пока собираешь вещь.
          </p>
          <p>
            Мы продолжаем развивать конструктор&nbsp;— новости в&nbsp;наших соцсетях. А&nbsp;ниже&nbsp;— как
            им&nbsp;пользоваться, чтобы заказ получился быстро и&nbsp;без переделок.
          </p>
          </div>
        </div>
      </div>
      <Steps items={steps} centered />
    </Section>

    <Section tone="black" labelledBy="howto-tips-title">
      <SectionHead
        titleId="howto-tips-title"
        title="Подсказки к&nbsp;конструктору"
        lead="Что умеет конструктор и&nbsp;как сделать, чтобы принт напечатался так, как ты задумал"
      />
      <TipList title="Принт" items={printTips} />
      <TipList title="Размеры и заказ" items={orderTips} />
      <div className={styles.bar} data-reveal>
        <p className={styles.hint}>
          Остались вопросы? <Link href={contactsHref}>Напиши нам</Link>&nbsp;— поможем с&nbsp;макетом
        </p>
        <MoreLink href={constructorHref} size="l">
          Нанести принт
        </MoreLink>
      </div>
    </Section>
  </div>
);

export default Page;
