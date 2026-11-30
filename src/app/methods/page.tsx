import React from 'react';
import { Metadata } from 'next';
import { SITE_INFO } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import MethodsList from '@/components/pages-components/methods-page/methods-list/methods-list';
import { methods } from '@/components/pages-components/methods-page/methods-list/data';
import MethodsConsult from '@/components/pages-components/methods-page/methods-consult/methods-consult';
import styles from './page.module.css';
import SectionHead from '@/components/home/section-head/section-head';
import LandingHubText, { HubLink } from '@/components/site/landing/landing-hub-text';
import { constructorHref, ogImageHref } from '@/components/site/links';

export const metadata: Metadata = {
  title: 'Методы печати на одежде в Санкт-Петербурге в Пинхэд Студии',
  description:
    'Методы нанесения принтов на одежду в Пинхэд Студии. Печатаем любым способом: DTG, шелкография, термоперенос, вышивка.',
  keywords:
    'методы печати на одежде, нанесение принта, dtg, dtf, шелкография, термотрансфер, вышивка, печать на футболках, санкт-петербург, от 1 шт',
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/methods' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Методы печати на одежде — Пинхэд Студия', images: ogImageHref },
};

/** Методы нанесения: бенто методов (цена от и тираж, ведут на страницы методов), под ним — форма консультации */
const Page: React.FC = () => (
  <div data-layout="wide" data-inner-page>
    <Section tone="white" id="methods" labelledBy="methods-title">
      <div className={styles.crumbs}>
        <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Методы нанесения', href: '/methods' }]} />
      </div>
      {/* В h1 — только ключ для поиска; слоган и подзаголовок — отдельные абзацы рядом, как на старом /methods */}
      <MethodsList
        methods={methods}
        heading={
          <div className={styles.title}>
            <h1 id="methods-title" className={styles.eyebrow}>
              Методы печати на&nbsp;одежде
            </h1>
            <p className={styles.big}>Воплощай смелые идеи</p>
            <p className={styles.sub}>с&nbsp;любым методом нанесения</p>
          </div>
        }
      />
    </Section>
    <Section tone="white" id="choose" labelledBy="choose-title">
      <SectionHead
        titleId="choose-title"
        title="Как выбрать метод печати"
        lead="Всё решают тираж, ткань и&nbsp;сам рисунок. Если сомневаешься, напиши менеджеру&nbsp;— подскажем"
      />
      <LandingHubText>
        <p>
          В&nbsp;Пинхэд Студии в&nbsp;Санкт-Петербурге пять способов нанести принт на&nbsp;одежду. Они отличаются тиражом, материалами
          и&nbsp;тем, как выглядит результат, поэтому один метод подходит не&nbsp;всем.
        </p>
        <p>
          <HubLink href="/methods/pryamaya-dtg-pechat">DTG</HubLink>&nbsp;— фото и&nbsp;сложные рисунки поштучно, от&nbsp;1&nbsp;шт.{' '}
          <HubLink href="/methods/dtf-pechat">DTF</HubLink>&nbsp;— яркий полноцвет на&nbsp;любой ткани, тоже от&nbsp;1&nbsp;шт.{' '}
          <HubLink href="/methods/termotransfernaya-pechat">Флекс, или термотрансфер</HubLink>&nbsp;— срочные надписи и&nbsp;спецэффекты: золото, медь,
          кислотные цвета, от&nbsp;1&nbsp;шт.
        </p>
        <p>
          <HubLink href="/methods/shelkografiya">Шелкография</HubLink>&nbsp;— одежда для&nbsp;команд и&nbsp;большие тиражи от&nbsp;50&nbsp;шт.: цвета по&nbsp;Пантону,
          долговечно и&nbsp;недорого на&nbsp;большом количестве. <HubLink href="/methods/vishivka">Вышивка</HubLink>&nbsp;— логотипы на&nbsp;худи, поло
          и&nbsp;кепках, от&nbsp;20&nbsp;шт.
        </p>
        <p>
          Печать работает на&nbsp;твоей вещи так&nbsp;же, как на&nbsp;нашей, и&nbsp;цена не&nbsp;меняется. Что именно печатаем, смотри на&nbsp;странице{' '}
          <HubLink href="/prints">принтов</HubLink>, а&nbsp;на&nbsp;чём&nbsp;— в&nbsp;разделе <HubLink href="/textile">текстиля</HubLink>. Хочешь собрать изделие
          самостоятельно&nbsp;— открой <HubLink href={constructorHref}>конструктор</HubLink>: в&nbsp;нём доступны DTG и&nbsp;DTF.
        </p>
      </LandingHubText>
    </Section>
    <MethodsConsult />
  </div>
);

export default Page;
