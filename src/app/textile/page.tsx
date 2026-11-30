import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO } from '@/app/constants';
import { textileOptions } from '@/app/utils/textile-options-data';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import LandingCards from '@/components/site/landing/landing-cards';
import LandingHubText, { HubLink } from '@/components/site/landing/landing-hub-text';
import { constructorHref, ogImageHref } from '@/components/site/links';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Печать на футболках, худи, толстовках и свитшотах — Пинхэд Студия',
  description: 'Печать на одежде в Пинхэд Студии в Санкт-Петербурге: футболки, толстовки, худи и свитшоты со своим дизайном от 1 штуки.',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/textile' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Печать на одежде — Пинхэд Студия', images: ogImageHref },
};

/** «Текстиль»: обзор посадочных по изделиям — по карточке на каждое */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" labelledBy="textile-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Текстиль', href: '/textile' }]} />
      </div>
      <SectionHead
        as="h1"
        titleId="textile-title"
        title="На&nbsp;чём печатаем"
        lead="Футболки, толстовки, худи и&nbsp;свитшоты&nbsp;— наши или&nbsp;твои. Выбери изделие, чтобы узнать, какой метод подойдёт"
      />
      <LandingHubText>
        <p>
          Пинхэд Студия печатает на&nbsp;одежде в&nbsp;Санкт-Петербурге: на&nbsp;футболках, толстовках, худи и&nbsp;свитшотах. Можно взять наше
          изделие или принести свою вещь&nbsp;— цена печати та&nbsp;же, что и&nbsp;на&nbsp;нашей. Заказать можно от&nbsp;одной штуки: подарок,
          вещь для&nbsp;друга или тираж для&nbsp;команды.
        </p>
        <p>
          Выбери изделие, и&nbsp;мы расскажем, какой метод подойдёт: на&nbsp;<HubLink href="/textile/pechat-na-futbolkah">футболках</HubLink>,{' '}
          <HubLink href="/textile/pechat-na-tolstovkah">толстовках</HubLink>, <HubLink href="/textile/pechat-na-hudi">худи</HubLink> и&nbsp;
          <HubLink href="/textile/pechat-na-svitshotah">свитшотах</HubLink> фото и&nbsp;сложные рисунки поштучно печатаем методом DTG, а&nbsp;яркий
          полноцвет на&nbsp;любой ткани&nbsp;— методом DTF. Оба метода доступны от&nbsp;1&nbsp;шт.
        </p>
        <p>
          Для&nbsp;команд и&nbsp;больших тиражей есть шелкография от&nbsp;50&nbsp;шт.: она долговечная и&nbsp;недорогая на&nbsp;большом количестве.
          Логотипы на&nbsp;худи можно вышить&nbsp;— вышивка от&nbsp;20&nbsp;шт. Все способы описаны на&nbsp;странице{' '}
          <HubLink href="/methods">методов нанесения</HubLink>.
        </p>
        <p>
          Если нужна помощь с&nbsp;макетом, наши дизайнеры подготовят файл к&nbsp;печати бесплатно. Хочешь увидеть результат сразу&nbsp;— собери
          изделие в&nbsp;<HubLink href={constructorHref}>конструкторе</HubLink>: принт встанет на&nbsp;макет, а&nbsp;цена посчитается сама.
        </p>
        <p>
          Не&nbsp;знаешь, какое изделие выбрать? Напиши или&nbsp;позвони менеджеру: расскажи, для&nbsp;чего нужна вещь и&nbsp;сколько штук требуется,
          и&nbsp;мы подскажем подходящий вариант. Брендовый логотип можем не&nbsp;принять или попросить подтвердить права на&nbsp;него.
        </p>
        <p>
          Чтобы принт дольше сохранял яркость и&nbsp;чёткость, стирай изделие при&nbsp;30&nbsp;°C, вывернув наизнанку. Заказ можно оплатить картой любого
          банка, а&nbsp;бонусами&nbsp;— до&nbsp;50% стоимости: подробности в&nbsp;разделе <HubLink href="/loyalty">«Бонусы»</HubLink>. По&nbsp;Санкт-Петербургу
          к&nbsp;нам можно вызвать курьера любой службы, по&nbsp;России доставляем через СДЭК. Студия находится на&nbsp;улице Чапыгина и&nbsp;работает
          ежедневно с&nbsp;10 до&nbsp;20&nbsp;часов, без&nbsp;выходных: <HubLink href="/contacts">как нас найти</HubLink>.
        </p>
      </LandingHubText>
      <LandingCards links={textileOptions.map((item) => ({ href: `/textile/${item.slug}`, label: typograph(item.subtitle) }))} />
    </Section>
  </div>
);

export default Page;
