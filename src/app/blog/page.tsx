import React from 'react';
import { Metadata } from 'next';
import { getPosts } from '../utils/constants';
import { SITE_INFO } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import PostCard from '@/components/pages-components/blog/post-card/post-card';
import { constructorHref, ogImageHref } from '@/components/site/links';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Пошив и печать на одежде — статьи от Пинхэд Студии для бизнеса и клиентов',
  description:
    'Пинхэд Студия — это блог о создании мерча. Отвечаем на важные вопросы о пошиве одежды и нанесении принтов: как выбрать ткань, технологию печати, рассчитать бюджет. Помогаем заказчикам принимать взвешенные решения.',
  keywords: ['Печать на текстиле', 'Мерч'],
  metadataBase: new URL(SITE_INFO.domain),
  alternates: { canonical: '/blog' },
  openGraph: { type: 'website', siteName: SITE_INFO.name, title: 'Блог — Пинхэд Студия', images: ogImageHref },
};

const Blog = async () => {
  const { posts } = await getPosts();
  const sorted = [...posts].sort((a, b) => b.post_id - a.post_id);

  return (
    <div data-layout="wide" data-inner-page>
      <Section tone="white" labelledBy="blog-title">
        <div className={styles.crumbs}>
          <Breadcrumbs items={[{ label: 'Главная', href: '/' }, { label: 'Блог', href: '/blog' }]} />
        </div>
        <SectionHead
          as="h1"
          titleId="blog-title"
          title="Блог"
          lead="Как&nbsp;выбрать ткань и&nbsp;способ печати, сколько это стоит и&nbsp;что&nbsp;нового в&nbsp;студии"
        />
        {sorted.length > 0 ? (
          <ul className={styles.list} data-reveal-group>
            {sorted.map((post) => (
              <PostCard key={post.post_id} post={post} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>Статьи сейчас не&nbsp;загрузились. Обнови страницу чуть позже</p>
        )}
        <div className={styles.bar} data-reveal>
          <p className={styles.hint}>Уже знаешь, что&nbsp;хочешь? Собери вещь с&nbsp;принтом в&nbsp;конструкторе</p>
          <MoreLink href={constructorHref}>Нанести принт</MoreLink>
        </div>
      </Section>
    </div>
  );
};

export default Blog;
