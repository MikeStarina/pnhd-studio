import { unstable_cache } from 'next/cache'
import { typograph } from '@/components/site/typograph'

export type AvitoRating = { score: number | null; reviews: number; profileUrl: string | null }
export type AvitoReview = { name: string; time: number; text: string; stars: number }

type Stage = 'done' | 'fell_through' | 'not_agree' | 'not_communicate'
type ApiReview = { score: number; stage: Stage; text?: string; createdAt: number; sender?: { name?: string } | null }

/* Официальный API Авито: оценка продавца, отзывы и ссылка на профиль. Ключи — только в окружении сервера, запросы —
   только с сервера. Ответ кэшируется на час (страница перестраивается не чаще). Нет ключей или Авито не ответил —
   блок показывает только Яндекс. AVITO_API_URL — для тестов (заглушка e2e/reviews-stub.mjs) */
const API = process.env.AVITO_API_URL ?? 'https://api.avito.ru'

/* Как у Яндекса: на главной — только хорошие отзывы с текстом. Оценка и число отзывов — все, как считает Авито */
const MIN_STARS = 4
/* «Не общались» — человек не был клиентом */
const SHOWN_STAGES: Stage[] = ['done', 'fell_through', 'not_agree']

export const getAvitoReviews = unstable_cache(
  async (): Promise<{ rating: AvitoRating | null; reviews: AvitoReview[] }> => {
    const token = await getToken().catch(() => null)
    if (!token) return { rating: null, reviews: [] }
    const [info, list, account] = await Promise.all([
      api<{ isEnabled: boolean; rating?: { score: number; reviewsCount: number } | null }>('/ratings/v1/info', token),
      api<{ total: number; reviews: ApiReview[] }>('/ratings/v1/reviews?offset=0&limit=50', token),
      api<{ profile_url?: string }>('/core/v1/accounts/self', token),
    ])
    if (!list) return { rating: null, reviews: [] }
    const score = info?.isEnabled && info.rating ? info.rating.score : null
    return {
      rating: {
        score: score && score > 0 && score <= 5 ? score : null,
        reviews: info?.rating?.reviewsCount ?? list.total,
        profileUrl: account?.profile_url?.startsWith('https://') ? account.profile_url : null,
      },
      reviews: list.reviews
        .filter((review) => review.text?.trim() && review.score >= MIN_STARS && SHOWN_STAGES.includes(review.stage))
        .map((review) => ({
          name: firstName(review.sender?.name),
          time: review.createdAt * 1000,
          text: typograph(review.text!.replace(/\s+/g, ' ').trim()),
          stars: review.score,
        }))
        .sort((a, b) => b.time - a.time),
    }
  },
  ['avito-reviews'],
  { revalidate: 3600 },
)

/* Токен живёт сутки (expires_in): держим в памяти сервера и берём новый за 10 минут до конца */
let cachedToken: { value: string; expires: number } | null = null

const getToken = async () => {
  if (cachedToken && cachedToken.expires > Date.now()) return cachedToken.value
  const id = process.env.AVITO_CLIENT_ID
  const secret = process.env.AVITO_CLIENT_SECRET
  if (!id || !secret) return null
  const response = await fetch(`${API}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) return null
  const { access_token, expires_in } = (await response.json()) as { access_token?: string; expires_in?: number }
  if (!access_token) return null
  cachedToken = { value: access_token, expires: Date.now() + ((expires_in ?? 3600) - 600) * 1000 }
  return access_token
}

const api = async <T>(path: string, token: string): Promise<T | null> => {
  const response = await fetch(`${API}${path}`, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5000),
  }).catch(() => null)
  /* Ключ отозвали раньше срока — следующий запрос возьмёт новый */
  if (response?.status === 401) cachedToken = null
  return response?.ok ? ((await response.json()) as T) : null
}

/* Персональные данные: только имя, без фамилии. Компании («ООО Ромашка») — как есть */
const firstName = (name?: string) => {
  const clean = name?.replace(/\s+/g, ' ').trim()
  if (!clean) return 'Покупатель'
  return /^(ООО|ИП|АО|ПАО|ЗАО)\s/i.test(clean) ? clean : clean.split(' ')[0]
}
