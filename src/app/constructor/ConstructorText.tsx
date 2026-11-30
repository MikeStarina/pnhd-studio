import React from 'react';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import Steps from '@/components/home/steps/steps';
import Faq from '@/components/home/faq/faq';
import { faqItems } from '@/components/home/faq/data';
import MarkupScript from '@/components/shared-components/markup-script/markup-script';
import LandingHubText, { HubLink } from '@/components/site/landing/landing-hub-text';
import styles from './page.module.css';
import { typograph } from '@/components/site/typograph';

// Вопросы — с главной, только те, что про заказ через конструктор
const questions = [
  'Можно ли сделать заказ на одну штуку?',
  'Помогаете с созданием дизайна?',
  'Печать будет держаться после стирки?',
  'Можно ли сделать шелкографию на 1 штуку?',
  'Можно принести свою вещь?',
];
const faq = faqItems.filter((item) => questions.includes(item.question));

const steps = [
  { title: 'Выбери изделие', text: 'Футболка, лонгслив, свитшот, худи, шоппер или кепка — выбери модель и цвет' },
  { title: 'Загрузи картинку или добавь текст', text: 'Подойдёт любой формат изображения. Нужна помощь с макетом — дизайнеры помогут бесплатно' },
  { title: 'Расположи принт', text: 'Поставь его на груди, спине или рукавах и подвинь, как нравится. Цену увидишь сразу' },
  { title: 'Оформи заявку', text: 'Положи изделие в корзину и оформи заявку. Размеры выбираешь сам' },
].map(({ title, text }) => ({ title: typograph(title), text: typograph(text) }));

const webApplicationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Конструктор одежды с принтом',
  description: 'Онлайн-конструктор принтов: выбери изделие, загрузи картинку или добавь текст, расположи принт на груди, спине или рукавах и оформи заявку.',
  url: 'https://studio.pnhd.ru/constructor',
  applicationCategory: 'DesignApplication',
  operatingSystem: 'Web',
  inLanguage: 'ru',
  provider: { '@id': 'https://studio.pnhd.ru/#organization' },
};

/** Текст под редактором: отдаётся сервером в HTML, пока сам конструктор рисуется скриптами */
const ConstructorText: React.FC = () => (
  <>
    <MarkupScript jsonLd={webApplicationJsonLd} />
    <Section tone="white" id="how" labelledBy="how-title">
      <SectionHead
        titleId="how-title"
        title="Как собрать изделие с&nbsp;принтом в&nbsp;конструкторе"
        lead="Четыре шага от&nbsp;выбора вещи до&nbsp;заявки. Всё видно на&nbsp;макете, ничего придумывать вслепую не&nbsp;нужно"
      />
      <Steps items={steps} />
      <div className={styles.afterSteps}>
      <LandingHubText>
        <p>
          В&nbsp;конструкторе работают два метода печати: <HubLink href="/methods/pryamaya-dtg-pechat">DTG</HubLink>&nbsp;— для фото и&nbsp;сложных рисунков
          поштучно и&nbsp;<HubLink href="/methods/dtf-pechat">DTF</HubLink>&nbsp;— для яркого полноцвета на&nbsp;любой ткани. Оба делаем от&nbsp;1&nbsp;шт.
        </p>
        <p>
          Тираж от&nbsp;50&nbsp;шт. печатаем <HubLink href="/methods/shelkografiya">шелкографией</HubLink>, а&nbsp;логотипы можно{' '}
          <HubLink href="/methods/vishivka">вышить</HubLink>: в&nbsp;конструкторе этих методов нет, их рассчитает менеджер. Свою вещь тоже можно
          принести&nbsp;— цена печати та&nbsp;же, что и&nbsp;на&nbsp;нашей. Сравнить цены на&nbsp;печать можно{' '}
          <HubLink href="/#price">в&nbsp;таблице на&nbsp;главной</HubLink>, а&nbsp;все способы нанесения собраны на&nbsp;странице{' '}
          <HubLink href="/methods">методов</HubLink>.
        </p>
      </LandingHubText>
      </div>
    </Section>
    <Faq items={faq} ctaHref="/contacts" />
  </>
);

export default ConstructorText;
