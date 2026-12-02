import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPosts } from '@/app/utils/constants';
import { descriptionOrBody, sentenceCase } from '@/app/utils/meta-text';
import { resolveMediaUrl } from '@/app/utils/product-photos';
import { SITE_INFO } from '@/app/constants';
import Breadcrumbs from '@/components/shared-components/breadcrumbs/Breadcrumbs';
import Section from '@/components/home/section/section';
import SectionHead from '@/components/home/section-head/section-head';
import MoreLink from '@/components/home/more-link/more-link';
import PostCard from '@/components/pages-components/blog/post-card/post-card';
import PostMeta from '@/components/pages-components/blog/post-meta/post-meta';
import MarkupScript from '@/components/shared-components/markup-script/markup-script';
import { parseContentDate } from '@/app/utils/sitemap-entries';
import { constructorHref } from '@/components/site/links';
import styles from './page.module.css';

export async function generateMetadata({ params }: { params: { post: string } }): Promise<Metadata> {
  const { posts } = await getPosts();
  const post = posts.find((item) => item.slug === params.post);

  const title = post && sentenceCase(post.title);
  const description = post && descriptionOrBody(post.subtitle, post.blog.__html);

  return {
    title: title ? `${title} | Пинхэд Студия` : 'Блог | Пинхэд Студия',
    description,
    metadataBase: new URL(SITE_INFO.domain),
    alternates: { canonical: `/blog/${params.post}` },
    openGraph: post
      ? { type: 'article', siteName: SITE_INFO.name, title: post.title, description: post.subtitle, images: resolveMediaUrl(post.cover) }
      : undefined,
  };
}

export const generateStaticParams = async () => {
  const { posts } = await getPosts();
  return posts.filter((item) => item.slug).map((item) => ({ post: item.slug }));
};

// Новые статьи из админки открываются сразу, без пересборки сайта
export const dynamicParams = true;

const PostPage = async ({ params }: { params: { post: string } }) => {
  const { posts } = await getPosts();
  const post = posts.find((item) => item.slug === params.post);

  if (!post) {
    notFound();
  }

  const others = posts.filter((item) => item.post_id !== post.post_id).sort((a, b) => b.post_id - a.post_id).slice(0, 2);

  const url = `${SITE_INFO.domain}/blog/${post.slug}`;
  const published = parseContentDate(post.createdAt);
  const organization = { '@id': `${SITE_INFO.domain}/#organization` };
  // Даты в API без часового пояса: берём только календарную дату
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    ...(post.subtitle && { description: post.subtitle }),
    ...(published && { datePublished: new Date(published.getTime() - published.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }),
    image: resolveMediaUrl(post.cover),
    url,
    mainEntityOfPage: url,
    author: post.author ? { '@type': 'Person', name: post.author } : organization,
    publisher: organization,
  };

  return (
    <div data-layout="wide" data-inner-page>
      <MarkupScript jsonLd={jsonLd} />
      <Section tone="white" labelledBy="post-title">
        <div className={styles.crumbs}>
          <Breadcrumbs
            items={[
              { label: 'Главная', href: '/' },
              { label: 'Блог', href: '/blog' },
              { label: post.title, href: `/blog/${post.slug}` },
            ]}
          />
        </div>
        {/* Три колонки сетки, как на главной: заголовок на две, подзаголовок в третьей; обложка во всю ширину;
            слева закреплённая карточка с призывом, справа текст на две колонки */}
        <article className={styles.article}>
          <header className={styles.head} data-reveal>
            <div className={styles.headMain}>
              <PostMeta date={post.createdAt} author={post.author} hashtags={post.hashtags} />
              <h1 id="post-title" className={styles.title}>
                {post.title}
              </h1>
            </div>
            {post.subtitle && <p className={styles.lead}>{post.subtitle}</p>}
          </header>
          <div className={styles.cover} data-reveal>
            {/* eslint-disable-next-line @next/next/no-img-element -- обложки лежат на api.pnhd.ru, вне remotePatterns */}
            <img src={resolveMediaUrl(post.cover)} alt="" className={styles.image} />
          </div>
          {/* Текст статьи — HTML из админки блога */}
          <div className={styles.prose} dangerouslySetInnerHTML={post.blog} />
          <aside className={styles.aside} aria-label="Нанести принт">
            <p className={styles.hint}>Собери вещь с&nbsp;принтом в&nbsp;конструкторе&nbsp;— цена видна сразу</p>
            <MoreLink href={constructorHref} stretch>
              Нанести принт
            </MoreLink>
            <Link href="/blog" className={styles.back}>
              Все статьи
            </Link>
          </aside>
        </article>
      </Section>

      {others.length > 0 && (
        <Section tone="black" labelledBy="more-posts-title">
          <SectionHead
            titleId="more-posts-title"
            title="Ещё статьи"
            action={<MoreLink href="/blog">Весь блог</MoreLink>}
          />
          <ul className={styles.list} data-reveal-group>
            {others.map((item) => (
              <PostCard key={item.post_id} post={item} headingLevel="h3" />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
};

export default PostPage;
