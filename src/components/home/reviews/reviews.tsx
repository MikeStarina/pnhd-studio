import { feedbackArr } from '@/app/utils/constants'
import { Icon } from '@/features/constructor/ui/icons'
import Section from '../section/section'
import SectionHead from '../section-head/section-head'
import { getAvitoReviews } from './avito-reviews'
import styles from './reviews.module.css'
import { YANDEX_ORG_ID, getYandexReviews } from './yandex-reviews'

export const REVIEWS_URL = `https://yandex.ru/profile/${YANDEX_ORG_ID}`

/* Рядом с оценкой — бенто 3×2, свежие первыми: слева направо, сверху вниз */
const SHOWN = 4

const plural = new Intl.PluralRules('ru')
const word = (n: number, forms: { one: string; few: string; many: string }) => {
  const form = plural.select(n)
  return form === 'one' || form === 'few' ? forms[form] : forms.many
}
const REVIEW_FORMS = { one: 'отзыв', few: 'отзыва', many: 'отзывов' }
const countLabel = (n: number, forms: { one: string; few: string; many: string }) => `${n.toLocaleString('ru')} ${word(n, forms)}`
const scoreLabel = (score: number) => score.toLocaleString('ru', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/* Источник у каждого отзыва подписан словами: логотипы площадок не используем */
const SOURCES = {
  yandex: { label: 'Яндекс Карты', where: 'на\u00a0Яндекс Картах' },
  avito: { label: 'Авито', where: 'на\u00a0Авито' },
}
type Source = keyof typeof SOURCES
type FeedItem = { name: string; text: string; date?: string; stars?: number; source?: Source; href: string }

/* Свои отзывы — запасные: на случай, если площадки не ответили. Оценки, даты и площадки у них нет */
const ownReviews: FeedItem[] = feedbackArr.map(({ name, feedback }) => ({ name, text: feedback, href: REVIEWS_URL }))

/* Дата как у Яндекса: «10 ноября», у прошлых лет — с годом. Год и день — по Москве, а не по часам сервера */
const moscowYear = (date: Date) => new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Europe/Moscow' }).format(date)
const avitoDate = (time: number) => {
  const date = new Date(time)
  return date
    .toLocaleDateString('ru', {
      day: 'numeric',
      month: 'long',
      year: moscowYear(date) === moscowYear(new Date()) ? undefined : 'numeric',
      timeZone: 'Europe/Moscow',
    })
    .replace(/\s*г\.$/, '')
}

/* Смешанная лента: площадки через одну, начиная с самого свежего отзыва; у кого отзывы кончились — дальше другая */
const mix = <T extends { time: number }>(a: T[], b: T[]): T[] => {
  if (!a.length || !b.length) return [...a, ...b]
  const [first, second] = a[0].time >= b[0].time ? [a, b] : [b, a]
  return [...first.flatMap((item, i) => (i < second.length ? [item, second[i]] : [item])), ...second.slice(first.length)]
}

/* Пять звёзд, из них value закрашены; число — для читалок экрана */
const Stars = ({ value, size }: { value: number; size: number }) => (
  <span className={styles.stars}>
    {Array.from({ length: 5 }, (_, i) => (
      <span key={i} className={i < value ? undefined : styles.starEmpty} aria-hidden="true">
        <Icon name="star" size={size} />
      </span>
    ))}
    <span className="visually-hidden">Оценка {value} из&nbsp;5</span>
  </span>
)

const Reviews = async () => {
  const [yandex, avitoData] = await Promise.all([
    getYandexReviews(),
    getAvitoReviews().catch(() => ({ rating: null, reviews: [] })),
  ])
  /* Авито — только целиком: оценка, отзывы и ссылка на профиль; нет ключей или ответа — блок как раньше, только Яндекс */
  const avito = avitoData.rating?.profileUrl
    ? { url: avitoData.rating.profileUrl, rating: avitoData.rating, reviews: avitoData.reviews }
    : null
  const feed = mix<FeedItem & { time: number }>(
    yandex.reviews.map((review) => ({ ...review, source: 'yandex', href: REVIEWS_URL })),
    avito ? avito.reviews.map((review) => ({ ...review, date: avitoDate(review.time), source: 'avito', href: avito.url })) : [],
  )
  const items: FeedItem[] = (feed.length > 0 ? feed : ownReviews).slice(0, SHOWN)
  return (
    <Section tone="white" id="reviews" labelledBy="reviews-title">
      <SectionHead titleId="reviews-title" title="Что&nbsp;говорят клиенты" />
      <div className={styles.row}>
        {avito ? (
          <MixedSummary
            sources={[
              { source: 'yandex', href: REVIEWS_URL, score: yandex.rating?.score ?? null, reviews: yandex.rating?.reviews ?? null },
              { source: 'avito', href: avito.url, score: avito.rating.score, reviews: avito.rating.reviews },
            ]}
          />
        ) : (
          <YandexSummary rating={yandex.rating} />
        )}
        <ul className={styles.grid} data-reveal-group="fan">
          {items.map(({ name, text, date, stars, source, href }, i) => (
            <li key={`${name}-${i}`} className={styles.item}>
              <a href={href} className={styles.card} target="_blank" rel="noopener noreferrer">
                {/* Стрелка — сверху: правый нижний угол блока на компьютере закрывает кнопка чата */}
                <span className={styles.cardTop}>
                  {stars && <Stars value={stars} size={16} />}
                  <span className={styles.meta}>
                    {date}
                    <Icon name="arrowUpRight" size="1.25em" stroke={2} />
                  </span>
                </span>
                <span className={styles.text}>{text}</span>
                <span className={styles.author}>
                  <span className={styles.avatar} data-tone={i % 2 ? 'blue' : 'lime'} aria-hidden="true">
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <span className={styles.authorText}>
                    <span className={styles.name}>{name}</span>
                    {source && <span className={styles.from}>Отзыв {SOURCES[source].where}</span>}
                  </span>
                  <span className="visually-hidden">
                    {' '}— все отзывы {SOURCES[source ?? 'yandex'].where} (откроется в&nbsp;новой вкладке)
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  )
}

/* Только Яндекс: крупная оценка, звёзды, число отзывов и оценок, кнопка на все отзывы */
const YandexSummary = ({ rating }: { rating: Awaited<ReturnType<typeof getYandexReviews>>['rating'] }) => (
  <a className={styles.summary} href={REVIEWS_URL} target="_blank" rel="noopener noreferrer">
    <span className={styles.summarySource}>Яндекс Карты</span>
    {rating ? (
      <span className={styles.scoreBlock}>
        <span className={styles.score}>{scoreLabel(rating.score)}</span>
        <Stars value={Math.round(rating.score)} size={28} />
        <span className={styles.counts}>
          {countLabel(rating.reviews, REVIEW_FORMS)} и&nbsp;{countLabel(rating.ratings, { one: 'оценка', few: 'оценки', many: 'оценок' })}
        </span>
      </span>
    ) : (
      <span className={styles.scoreBlock}>
        <span className={styles.fallbackTitle}>Все отзывы&nbsp;— на&nbsp;Яндекс Картах</span>
      </span>
    )}
    <span className={styles.cta}>
      Читать все отзывы
      <Icon name="arrowUpRight" size="1.25em" stroke={2} />
    </span>
    <span className="visually-hidden"> (откроется в&nbsp;новой вкладке)</span>
  </a>
)

type SourceSummary = { source: Source; href: string; score: number | null; reviews: number | null }

/* Две площадки: крупно — всего отзывов, ниже по строке на площадку — оценка и число отзывов; строка — ссылка на все отзывы */
const MixedSummary = ({ sources }: { sources: SourceSummary[] }) => {
  const counted = sources.filter((s): s is SourceSummary & { reviews: number } => s.reviews !== null)
  const total = counted.reduce((sum, s) => sum + s.reviews, 0)
  return (
    <div className={styles.summary}>
      <span className={styles.summarySource}>Всего отзывов</span>
      <span className={styles.scoreBlock}>
        <span className={styles.score}>{total.toLocaleString('ru')}</span>
        <span className={styles.counts}>
          {word(total, REVIEW_FORMS)} {counted.map((s) => SOURCES[s.source].where).join(' и\u00a0')}
        </span>
      </span>
      <ul className={styles.sources}>
        {sources.map(({ source, href, score, reviews }) => (
          <li key={source}>
            <a className={styles.source} href={href} target="_blank" rel="noopener noreferrer">
              {score !== null && (
                <span className={styles.sourceScore}>
                  {scoreLabel(score)}
                  <span className="visually-hidden"> из&nbsp;5,</span>
                </span>
              )}
              <span className={styles.sourceText}>
                <span className={styles.sourceName}>{SOURCES[source].label}</span>
                <span className={styles.sourceCount}>{reviews !== null ? countLabel(reviews, REVIEW_FORMS) : 'Все отзывы'}</span>
              </span>
              <Icon name="arrowUpRight" size={20} stroke={2} />
              <span className="visually-hidden"> — все отзывы {SOURCES[source].where} (откроется в&nbsp;новой вкладке)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default Reviews
