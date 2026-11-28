import React from 'react';
import { Icon } from '@/features/constructor/ui/icons';
import Section from '../section/section';
import MoreLink from '../more-link/more-link';
import { siteContacts } from '../../site/contacts';
import SocialLink from '../../site/social-link';
import { constructorHref } from '../../site/links';
import StudioMap from '../../site/studio-map/studio-map';
import RouteLink from './route-link';
import styles from './about.module.css';


const stats = [
  { value: 'с\u00a02015', caption: 'делаем одежду с\u00a0принтом' },
  { value: 'от\u00a01\u00a0шт.', caption: 'минимальный тираж' },
];


const About: React.FC = () => (
  <Section tone="white" id="about" labelledBy="about-title">
    {/* Видимой метки над блоком нет; название остаётся для экранных дикторов и структуры страницы */}
    <h2 id="about-title" className="visually-hidden">
      О&nbsp;нас и&nbsp;контакты
    </h2>

    <div className={styles.row} data-reveal-group>
      <div className={styles.about}>
        <span className={styles.mark} aria-hidden="true" />
        <p className={styles.lead}>
          Студия печати на&nbsp;одежде в&nbsp;центре Петербурга. Делаем яркие принты на&nbsp;любом текстиле: от&nbsp;скромного логотипа до&nbsp;сложных изображений на&nbsp;всей поверхности вещи
        </p>
        <dl className={styles.stats}>
          {stats.map((stat) => (
            <div key={stat.caption} className={styles.stat}>
              <dt className={styles.statValue}>{stat.value}</dt>
              <dd className={styles.statCaption}>{stat.caption}</dd>
            </div>
          ))}
        </dl>
        <div className={styles.action}>
          <MoreLink href={constructorHref} onDark>
            Нанести принт
          </MoreLink>
        </div>
      </div>

      {/* Якорь «/#contacts» остаётся для старых ссылок; меню и кнопки «Контакты» ведут на /contacts */}
      <div id="contacts" className={styles.contacts}>
        <div className={styles.primary}>
          <a href={siteContacts.phoneHref} className={styles.phone}>
            {siteContacts.phone}
          </a>
          <a href={`mailto:${siteContacts.email}`} className={styles.email}>
            {siteContacts.email}
          </a>
        </div>
        <dl className={styles.details}>
          <div>
            <dt>Адрес</dt>
            <dd>
              {siteContacts.address}
              <RouteLink />
            </dd>
          </div>
          <div>
            <dt>Часы работы</dt>
            <dd>{siteContacts.hours}</dd>
          </div>
        </dl>
        {/* Карта рядом с адресом — занимает свободное место карточки */}
        <div className={styles.map}>
          <StudioMap />
        </div>
        <div className={styles.socials}>
          {siteContacts.socials.map((social) => (
            <SocialLink key={social.href} social={social} className={styles.social}>
              <Icon name={social.icon} size={20} />
              {social.label}
            </SocialLink>
          ))}
        </div>
      </div>
    </div>
  </Section>
);

export default About;
