import React from 'react';
import { resolveMediaUrl } from '@/app/utils/product-photos';
import PostMeta from '@/components/pages-components/blog/post-meta/post-meta';
import styles from './post-article.module.css';

type PostArticleProps = {
  title: string;
  subtitle?: string;
  cover?: string;
  createdAt: string;
  author?: string;
  hashtags?: string[];
  /** Уже очищенный HTML текста статьи */
  html: { __html: string };
};

/** Шапка и текст статьи на сетке главной: на странице блога и в предпросмотре админки.
 *  Обложка с «-titled» в имени файла (импорт Статейника) уже несёт заголовок — h1 над ней скрыт глазу,
 *  но остаётся для поиска и экранных чтецов. Обложку заменили в админке — имя обычное, заголовок виден. */
const PostArticle: React.FC<PostArticleProps> = ({ title, subtitle, cover, createdAt, author, hashtags, html }) => {
  const titledCover = Boolean(cover?.includes('-titled.'));
  return (
    <article className={styles.article}>
      <header className={styles.head} data-titled-cover={titledCover || undefined} data-reveal>
        <div className={styles.headMain}>
          <PostMeta date={createdAt} author={author} hashtags={hashtags} />
          <h1 id="post-title" className={titledCover ? 'visually-hidden' : styles.title}>
            {title}
          </h1>
        </div>
        {subtitle && <p className={styles.lead}>{subtitle}</p>}
      </header>
      {cover && (
        <div className={styles.cover} data-reveal>
          {/* eslint-disable-next-line @next/next/no-img-element -- обложки лежат на api.pnhd.ru, вне remotePatterns */}
          <img src={resolveMediaUrl(cover)} alt="" className={styles.image} />
        </div>
      )}
      {/* Текст статьи — HTML из админки блога */}
      <div className={styles.prose} dangerouslySetInnerHTML={html} />
    </article>
  );
};

export default PostArticle;
