import Link from 'next/link';
import { Icon } from '@/features/constructor/ui/icons';
import { resolveMediaUrl } from '@/app/utils/product-photos';
import type { IBlogPost } from '@/app/utils/types';
import PostMeta from '../post-meta/post-meta';
import styles from './post-card.module.css';

/** Начало текста статьи без разметки — обрезается по обычному пробелу: неразрывный держит предлог вместе со словом */
const excerpt = (html: string) => {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/[ \t\r\n]+/g, ' ').trim();
  return text.length <= 180 ? text : `${text.slice(0, 180).replace(/ [^ ]*$/, '').replace(/[\s,.:;!?–—-]+$/u, '')}…`;
};

/**
 * Карточка статьи: обложка, дата и теги, заголовок, подзаголовок и начало текста. Ссылка — вся карточка.
 * Цвета берёт от секции, поэтому стоит и на белой, и на чёрной.
 */
const PostCard: React.FC<{ post: IBlogPost; headingLevel?: 'h2' | 'h3' }> = ({ post, headingLevel: Heading = 'h2' }) => (
  <li className={styles.card}>
    <Link href={`/blog/${post.slug}`} className={styles.link}>
      <div className={styles.photo}>
        {/* eslint-disable-next-line @next/next/no-img-element -- обложки лежат на api.pnhd.ru, вне remotePatterns */}
        <img src={resolveMediaUrl(post.cover)} alt="" loading="lazy" className={styles.image} />
      </div>
      <PostMeta date={post.createdAt} hashtags={post.hashtags} />
      <Heading className={styles.title}>{post.title}</Heading>
      {post.subtitle && <p className={styles.subtitle}>{post.subtitle}</p>}
      <p className={styles.text}>{excerpt(post.blog.__html)}</p>
      <span className={styles.more}>
        Читать
        <span className={styles.arrow} aria-hidden="true">
          <Icon name="arrowRight" size={16} stroke={2} />
        </span>
      </span>
    </Link>
  </li>
);

export default PostCard;
