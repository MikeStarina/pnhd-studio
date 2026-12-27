/**
 * Фото-образцы: что показать в местах под фото на витрине шаблонов. Люди вымышленные.
 * В конструктор не попадают — там человек ставит своё фото. Мест больше, чем снимков, — снимки идут по кругу.
 */
type Sample = 'kid-boy' | 'kid-girl' | 'couple-1' | 'couple-2' | 'dad-child' | 'mom-child' | 'family' | 'friends-1' | 'friends-2' | 'friends-3' | 'cat' | 'car';

const FRIENDS: Sample[] = ['friends-1', 'friends-3', 'friends-2', 'couple-1'];
const COUPLE: Sample[] = ['couple-1', 'couple-2'];
const MANY: Sample[] = ['friends-1', 'couple-1', 'friends-3', 'dad-child', 'family', 'mom-child', 'friends-2', 'couple-2', 'cat'];

const SAMPLES: Record<string, Sample[]> = {
  'kid-coffee': ['kid-boy'], 'kid-character': ['kid-girl'], 'kid-monday': ['kid-boy'], 'kid-plan': ['kid-girl'],
  'kid-nap': ['kid-boy', 'kid-girl'], 'kid-grow-up': ['kid-girl', 'kid-boy'],
  'patronymic-photo': ['kid-boy'],
  'papa-letters': ['dad-child', 'family', 'kid-boy', 'kid-girl'],
  'photo-each-letter': ['mom-child', 'kid-girl', 'family', 'kid-boy'],
  'photo-letters': ['mom-child'], 'best-dad': ['dad-child'],
  polaroid: ['couple-1'], 'polaroid-duo': COUPLE, player: ['couple-2'], 'photo-heart': ['couple-1'],
  pet: ['cat'], car: ['car'], poster: ['friends-2'],
  'polaroid-trio': ['friends-2', 'friends-3', 'friends-1'], film: FRIENDS, 'photo-strips': ['friends-1'], 'collage-4': FRIENDS,
  'collage-9': MANY, 'collage-heart': MANY, 'collage-circle': MANY, 'collage-digits': ['friends-3', 'family'],
};

/** Адрес образца для i-го места под фото. null — образца нет, остаётся заглушка. */
export const sampleSrc = (templateId: string, i: number) => {
  const names = SAMPLES[templateId];
  return names ? `/template-samples/${names[i % names.length]}.jpg` : null;
};
