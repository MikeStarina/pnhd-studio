'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/features/constructor/ui/icons';
import { constructorHref } from '../../site/links';
import MoreLink from '../more-link/more-link';
import SeasonSnow from '../../site/season/season-snow';
import styles from './hero.module.css';

/** Вещи мини-конструктора: мокап из конструктора и белый вариант из каталога, с которым он откроется. */
const picks = [
  { id: 'tshirt', label: 'Футболка', mockup: '/home/constructor/tshirt_regular_folds.webp', slug: 'futbolka-regular-belaya' },
  { id: 'hoodie', label: 'Худи', mockup: '/home/constructor/hoodie_folds.webp', slug: 'hudi-classic-belyj-man' },
  { id: 'longsleeve', label: 'Лонгслив', mockup: '/home/constructor/longsleeve_folds.webp', slug: 'longsliv-classic-belyj-woman' },
];

const steps = ['Выбери одежду из\u00a0каталога', 'Расположи принт', 'Оформи заказ', 'Дождись и\u00a0забери заказ'];

const Hero: React.FC = () => {
  const [garmentId, setGarmentId] = useState('hoodie');
  const garment = picks.find((item) => item.id === garmentId) ?? picks[0];
  const garmentHref = `${constructorHref}?product=${garment.slug}`;

  return (
    <section className={styles.section} aria-labelledby="hero-title">
      <div className={styles.inner}>
        <div className={styles.top} data-reveal-group>
          <h1 id="hero-title" className={styles.title}>
            <span className={styles.kicker}>Печать на&nbsp;одежде в&nbsp;Санкт-Петербурге</span>{' '}
            <span className={styles.lineOne}>Печать твоей</span>{' '}
            <span className={styles.lineTwo}>
              идеи <span className={styles.titlePill}>от&nbsp;1&nbsp;шт.</span>
            </span>{' '}
            <span className={styles.lineThree}>на&nbsp;любой</span> <span className={styles.lineFour}>одежде</span>
          </h1>

          <aside className={styles.about}>
            <SeasonSnow />
            <img src="/home/scribble-asterisk.svg" alt="" className={styles.aboutScribble} />
            <Link href="/#about" className={styles.aboutPill}>
              Производство с&nbsp;2015&nbsp;года
            </Link>
            <p className={styles.aboutText}>
              Пинхэд Студия&nbsp;— печать на&nbsp;одежде на&nbsp;своём производстве, которое работает с&nbsp;2015&nbsp;года. Своя вещь или&nbsp;наша, от&nbsp;1&nbsp;штуки&nbsp;—
              изделие готово от&nbsp;15&nbsp;минут.
            </p>
          </aside>
        </div>

        <div className={styles.bottom} data-reveal-group>
          <div className={styles.mini}>
            <p className={styles.seasonSticker} data-seasonal>
              Подарок к&nbsp;Новому году
            </p>
            <div className={styles.miniChips} role="radiogroup" aria-label="Вещь для принта">
              {picks.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={item.id === garmentId}
                  className={styles.chip}
                  onClick={() => setGarmentId(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className={styles.miniBody}>
              <div className={styles.miniPhoto}>
                {picks.map((item) => (
                  <img
                    key={item.id}
                    src={item.mockup}
                    alt={item.id === garmentId ? item.label : ''}
                    className={styles.miniMockup}
                    data-active={item.id === garmentId || undefined}
                  />
                ))}
              </div>
              <div className={styles.miniActions}>
                {/* Загрузка — в самом конструкторе: зона ведёт туда с выбранной вещью */}
                <Link href={garmentHref} className={styles.dropzone}>
                  <Icon name="upload" size={24} />
                  Загрузить принт
                </Link>
              </div>
            </div>
          </div>

          <div className={styles.order}>
            <ol className={styles.steps} aria-label="Как собрать заказ">
              {steps.map((step, i) => (
                <li key={step} className={styles.step}>
                  {i + 1}. {step}
                </li>
              ))}
            </ol>
            <div className={styles.orderMain}>
              <div className={styles.orderCopy}>
                <p className={styles.orderTitle}>Создай собственную одежду с&nbsp;уникальными принтами</p>
                <p className={styles.orderText}>Почувствуй себя дизайнером и&nbsp;собери свою вещь в&nbsp;онлайн-конструкторе</p>
                <div className={styles.orderAction}>
                  <MoreLink href={constructorHref} size="l" onLime>
                    Перейти в&nbsp;конструктор
                  </MoreLink>
                </div>
              </div>
              <Link href={constructorHref} className={styles.orderArrow} aria-hidden="true" tabIndex={-1}>
                <img src="/home/arrow-thin.svg" alt="" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
