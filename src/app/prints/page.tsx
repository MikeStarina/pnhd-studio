import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO } from '@/app/constants';
import { printsOptions } from '@/app/utils/prints-options-data';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import LandingCards from '@/components/site/landing/landing-cards';
import LandingHubText, { HubLink } from '@/components/site/landing/landing-hub-text';
import { constructorHref, ogImageHref } from '@/components/site/links';
import { typograph } from '@/components/site/typograph';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Печать принтов, логотипов и надписей на одежде — Пинхэд Студия',
  description: 'Что печатаем на одежде в Пинхэд Студии в Санкт-Петербурге: принты, логотипы, надписи, рисунки и срочная печать на футболках.',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/prints' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Печать на одежде — Пинхэд Студия', images: ogImageHref },
};

/** «Принты»: обзор посадочных страниц — по карточке на каждую. */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" labelledBy="prints-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Принты', href: '/prints' }]} />
      </div>
      <SectionHead
        as="h1"
        titleId="prints-title"
        title="Печать на&nbsp;одежде"
        lead="Принты, логотипы, надписи и&nbsp;рисунки&nbsp;— на&nbsp;своей вещи или&nbsp;на&nbsp;нашей. Выбери, что&nbsp;нужно напечатать"
      />
      <LandingHubText>
        <p>
          В&nbsp;Пинхэд Студии в&nbsp;Санкт-Петербурге печатаем принты, логотипы, надписи и&nbsp;рисунки на&nbsp;футболках, толстовках, худи и&nbsp;других
          вещах. Печатаем на&nbsp;нашем изделии или на&nbsp;твоём&nbsp;— цена печати та&nbsp;же. Заказ возможен от&nbsp;одной штуки, поэтому
          подойдёт и&nbsp;подарок, и&nbsp;тираж.
        </p>
        <p>
          Что именно печатаем: <HubLink href="/prints/pechat-printov">принты</HubLink>, <HubLink href="/prints/pechat-logotipov">логотипы</HubLink> для&nbsp;команды или
          бренда, <HubLink href="/prints/pechat-nadpisej">надписи</HubLink> и&nbsp;<HubLink href="/prints/pechat-risunkov">рисунки</HubLink>. Нужна футболка
          в&nbsp;спешке&nbsp;— смотри страницу <HubLink href="/prints/srochnaya-pechat-na-futbolkah">срочной печати на&nbsp;футболках</HubLink>.
        </p>
        <p>
          Метод подбираем под задачу: DTG для фото и&nbsp;сложных рисунков поштучно, DTF для яркого полноцвета на&nbsp;любой ткани,
          шелкография от&nbsp;50&nbsp;шт. для&nbsp;тиражей, вышивка от&nbsp;20&nbsp;шт. для&nbsp;логотипов. Подробности&nbsp;— на&nbsp;странице{' '}
          <HubLink href="/methods">методов нанесения</HubLink>.
        </p>
        <p>
          Если есть только идея, эскиз или фото, наши дизайнеры бесплатно подготовят макет к&nbsp;печати. Логотип известного бренда можем не&nbsp;принять
          или попросить подтвердить права на&nbsp;него. А&nbsp;собрать изделие с&nbsp;принтом самому можно в&nbsp;
          <HubLink href={constructorHref}>конструкторе</HubLink>.
        </p>
        <p>
          Не&nbsp;знаешь, с&nbsp;чего начать? Напиши или&nbsp;позвони менеджеру: расскажи, что хочешь напечатать и&nbsp;на&nbsp;чём, сколько штук нужно,
          и&nbsp;мы подскажем подходящий метод и&nbsp;расположение принта на&nbsp;изделии.
        </p>
        <p>
          При&nbsp;правильном уходе принт сохраняет яркость и&nbsp;чёткость после множества стирок: стирай изделие при&nbsp;30&nbsp;°C, вывернув наизнанку.
          Заказ можно оплатить картой любого банка, а&nbsp;бонусами&nbsp;— до&nbsp;50% стоимости: подробности в&nbsp;разделе{' '}
          <HubLink href="/loyalty">«Бонусы»</HubLink>. По&nbsp;Санкт-Петербургу к&nbsp;нам можно вызвать курьера любой службы, по&nbsp;России
          доставляем через СДЭК. Студия находится на&nbsp;улице Чапыгина и&nbsp;работает ежедневно с&nbsp;10 до&nbsp;20&nbsp;часов: <HubLink href="/contacts">как нас найти</HubLink>.
        </p>
      </LandingHubText>
      <LandingCards links={printsOptions.map((print) => ({ href: `/prints/${print.slug}`, label: typograph(print.subtitle) }))} />
      <div className={styles.bar} data-reveal>
        <MoreLink href={constructorHref} size="l">
          Нанести принт
        </MoreLink>
      </div>
    </Section>
  </div>
);

export default Page;
