import { CARDS, type TemplateCard } from './cards';
import { cheapest, printPrice, type GarmentOffer } from './offers';
import type { CardView } from './template-card';

const WHITE = '#ffffff';
/** Поводов на фото карточки: больше — закрывают принт. */
const TAGS = 2;

export const cardView = (card: TemplateCard, offers: GarmentOffer[]): CardView => {
  const tpl = card.variants[0];
  const tee = offers.find((offer) => offer.shape === 'tshirt_regular');
  const hexOf = (name: string) => offers.find((offer) => offer.shape === card.shape)?.colors.find((item) => item.color.replace('ё', 'е') === name)?.hex;
  const hex = hexOf(card.color);
  return {
    slug: card.slug, title: card.title, about: card.about, tags: card.categories.slice(0, TAGS), tpl,
    // Вещи или цвета нет в наличии — показываем на белой футболке, а не на том, чего не купить.
    shape: hex ? card.shape : 'tshirt_regular', hex: hex ?? WHITE,
    mate: card.mateColor ? { tpl: card.variants[1], hex: hexOf(card.mateColor) ?? WHITE } : null,
    price: tee ? cheapest(tee) + printPrice(tpl, 'tshirt_regular') : null,
  };
};

/** Похожие: сначала тот же вид принта, потом общий повод. */
export const similarTo = (card: TemplateCard, count: number) => {
  const others = CARDS.filter((other) => other.slug !== card.slug && other.kind !== 'season');
  const sameKind = others.filter((other) => other.kind === card.kind);
  const sameOccasion = others.filter((other) => other.kind !== card.kind && other.categories.some((c) => card.categories.includes(c)));
  return [...sameKind, ...sameOccasion].slice(0, count);
};
