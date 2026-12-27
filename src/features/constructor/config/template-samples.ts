/**
 * Фото-образцы: что показать в местах под фото на витрине шаблонов. Люди вымышленные.
 * В конструктор не попадают — там человек ставит своё фото. Мест больше, чем снимков, — снимки идут по кругу.
 */
const MANY = ['friends-1', 'close-couple', 'friends-3', 'close-kids', 'friends-2', 'close-party', 'couple-2', 'close-friends', 'couple-1', 'dad-child', 'mom-child'];
const KIDS = ['kid-boy', 'kid-girl'];

const SAMPLES: Record<string, string[]> = {
  'ny-family-photo': ['family'],
  'ny-photo-tree': ['family', 'dad-child', 'mom-child', 'close-kids', 'close-parents', 'kid-girl'],
  'kid-coffee': ['kid-boy'], 'kid-character': ['kid-girl'], 'kid-monday': ['kid-boy'], 'kid-plan': ['kid-girl'],
  'kid-nap': KIDS, 'kid-grow-up': ['kid-girl', 'kid-boy'], 'patronymic-photo': ['kid-boy'],
  'papa-letters': ['tall-dad', 'close-kids', 'tall-boy', 'dad-child'], 'photo-each-letter': ['tall-mom', 'kid-girl', 'mom-child', 'tall-girl'],
  'name-photo': ['close-girl'], polaroid: ['couple-1'], 'two-photos': ['couple-1', 'couple-2'], 'best-dad': ['tall-dad', 'tall-boy', 'tall-girl', 'tall-mom'],
  player: ['couple-2'], pet: ['cat'], 'mom-letter': ['tall-mom', 'mom-child', 'tall-girl'], poster: ['friends-2'], car: ['car'],
  'collage-6': ['close-couple', 'couple-2', 'close-party', 'couple-1', 'close-friends', 'friends-2'],
  'photo-strips': ['close-couple', 'close-friends', 'couple-2', 'close-party', 'close-parents'],
  film: ['couple-1', 'close-party', 'couple-2'], 'polaroid-trio': ['friends-2', 'friends-3', 'friends-1'],
  'collage-9': MANY, 'collage-heart': MANY, 'collage-digits': ['tall-boy', 'kid-girl', 'kid-boy', 'tall-girl'],
};

/** Адрес образца для i-го места под фото. null — образца нет, остаётся заглушка. */
export const sampleSrc = (templateId: string, i: number) => {
  const names = SAMPLES[templateId];
  return names ? `/template-samples/${names[i % names.length]}.jpg` : null;
};
