import React from 'react';
import Image, { type StaticImageData } from 'next/image';
import styles from './landing.module.css';

export type LandingFacts = {
  /** Тираж («от 50 шт.») — салатовой «таблеткой» первым */
  run?: string;
  /** Сильные стороны — белыми «таблетками» */
  pros: string[];
  /** Ограничения — контуром */
  cons: string[];
};

/** Начало посадочной страницы («Принты», методы нанесения): серая карточка с фото слева и текстом с кнопкой справа,
 * под текстом — факты «таблетками», под карточкой — фото работ. */
const LandingIntro: React.FC<{
  cover: StaticImageData | string;
  coverAlt: string;
  text: string;
  action: React.ReactNode;
  facts?: LandingFacts;
  gallery?: (StaticImageData | string)[];
}> = ({ cover, coverAlt, text, action, facts, gallery }) => (
  <>
    <div className={styles.about} data-reveal>
      <div className={styles.cover}>
        <Image src={cover} alt={coverAlt} className={styles.image} priority sizes="(max-width: 1023px) 100vw, 40vw" />
      </div>
      <div className={styles.aboutBody}>
        <p className={styles.aboutText}>{text}</p>
        {facts && (facts.run || facts.pros.length > 0 || facts.cons.length > 0) && (
          <ul className={styles.facts} aria-label="Плюсы и ограничения">
            {facts.run && <li className={styles.run}>{facts.run}</li>}
            {facts.pros.map((fact) => (
              <li key={fact} className={styles.pro}>
                {fact}
              </li>
            ))}
            {facts.cons.map((fact) => (
              <li key={fact} className={styles.con}>
                {fact}
              </li>
            ))}
          </ul>
        )}
        {action}
      </div>
    </div>
    {gallery && (
      <ul className={styles.gallery} aria-label="Примеры работ" data-reveal-group>
        {gallery.map((photo, index) => (
          <li key={index} className={styles.shot}>
            <Image src={photo} alt={`Пример работы, фото ${index + 1}`} className={styles.image} sizes="(max-width: 599px) 50vw, 33vw" />
          </li>
        ))}
      </ul>
    )}
  </>
);

export default LandingIntro;
