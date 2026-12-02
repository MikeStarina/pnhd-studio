import methodsData from '@/app/utils/print-methods-data';

/** Цвет свёрнутой панели: салатовых и синих поровну (решение владельца 22.11) */
export type MethodTone = 'lime' | 'blue' | 'ink';

export type MethodPanelData = {
  slug: string;
  name: string;
  tone: MethodTone;
  /** Длинное название — меньшим кеглем, чтобы влезло в раскрытую панель */
  longName?: boolean;
  /** Для чего метод лучше всего — одна строка */
  best: string;
  minRun: string;
  facts: string[];
  /** Ограничения метода — показываются контуром, а не заливкой */
  limits: string[];
  image: (typeof methodsData)[number]['images']['main'];
};

// Порядок ключей — порядок вывода: DTF, DTG, термотрансфер, вышивка, шелкография последней.
// Цвета чередуются по месту в ряду (салатовый и синий поровну), поэтому при перестановке их раздают заново.
// Факты — из pros/cons страниц методов (method-options-data) и текстов страниц методов (print-methods-data).
const panelSettings: Record<string, Omit<MethodPanelData, 'slug' | 'image'>> = {
  'dtf-pechat': {
    name: 'DTF',
    tone: 'blue',
    best: 'Яркий полноцвет на\u00a0любой ткани',
    minRun: 'от\u00a01\u00a0шт.',
    facts: ['Любой материал', 'Полноцветная печать'],
    limits: ['Срок 1–2\u00a0дня', 'Бережная стирка'],
  },
  'pryamaya-dtg-pechat': {
    name: 'DTG',
    tone: 'lime',
    best: 'Фото и\u00a0сложные рисунки поштучно',
    minRun: 'от\u00a01\u00a0шт.',
    facts: ['Полноцветная печать', 'Супербыстрая печать'],
    limits: ['Сложнее на\u00a0цветной ткани', 'Бережная стирка'],
  },
  'termotransfernaya-pechat': {
    name: 'Термотрансфер',
    tone: 'blue',
    longName: true,
    best: 'Срочные надписи и\u00a0спецэффекты',
    minRun: 'от\u00a01\u00a0шт.',
    facts: ['От\u00a015\u00a0минут', 'Любой материал', 'Золото, медь, кислотные цвета'],
    limits: ['Только вектор в\u00a0один цвет'],
  },
  vishivka: {
    name: 'Вышивка',
    tone: 'lime',
    best: 'Логотипы на\u00a0худи, поло и\u00a0кепках',
    minRun: 'от\u00a020\u00a0шт.',
    facts: ['Многоцветные логотипы', 'Шевроны', 'Простые\u00a0— за\u00a0несколько часов'],
    limits: [],
  },
  shelkografiya: {
    name: 'Шелкография',
    tone: 'ink',
    longName: true,
    best: 'Одежда для\u00a0команд и\u00a0форма большими тиражами',
    minRun: 'от\u00a050\u00a0шт.',
    facts: ['Долговечно', 'Низкая стоимость', 'Цвета по\u00a0Пантону', 'Яркий белый'],
    limits: ['Срок от\u00a03\u00a0недель'],
  },
};

export const methodPanels = Object.keys(panelSettings).flatMap((slug): MethodPanelData[] => {
  const method = methodsData.find((item) => item.slug === slug);
  return method ? [{ slug, ...panelSettings[slug], image: method.images.main }] : [];
});

export const methodsTitle = (count: number) => {
  const rest = count % 10;
  const word = count % 100 >= 11 && count % 100 <= 14 ? 'способов' : rest === 1 ? 'способ' : rest >= 2 && rest <= 4 ? 'способа' : 'способов';
  return `${count} ${word} печати`;
};
