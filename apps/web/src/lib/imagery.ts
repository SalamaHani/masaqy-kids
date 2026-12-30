import type { Localized } from '@masaqy/contracts';
import type { Locale } from './i18n';

/**
 * Site imagery in one place. Photos come from the client brochure ("المطوية") and from
 * images generated in the same style (Higgsfield, 2026-12-01). An image chosen in the admin
 * (CMS media, program image) always wins over these defaults.
 */
export interface SiteImage {
  src: string;
  width: number;
  height: number;
  alt: Localized;
}

const img = (src: string, width: number, height: number, ar: string, en: string): SiteImage => ({
  src,
  width,
  height,
  alt: { ar, en },
});

export const IMAGES = {
  heroKids: img(
    '/images/site/kids-robot-cutout.webp',
    930,
    1212,
    'طالب وطالبة يبنيان روبوتًا بحساس مسافة',
    'Two students building a robot with a distance sensor',
  ),
  smartCityLab: img(
    '/images/site/smart-city-lab.webp',
    990,
    1224,
    'طلاب وطالبات يختبرون نموذج مدينة ذكية في المختبر',
    'Students testing a smart-city model in the lab',
  ),
  presenting: img(
    '/images/site/presenting.webp',
    1600,
    1600,
    'طالب يشرح تصميم سيارته الروبوتية لمعلمه',
    'A student explains his robot car design to his teacher',
  ),
  english: img(
    '/images/site/english.webp',
    1430,
    795,
    'طلاب يتحدثون الإنجليزية في حصة تفاعلية',
    'Students speaking English in an interactive class',
  ),
  smartHome: img(
    '/images/site/smart-home.webp',
    1192,
    666,
    'طالب يوصل حساسًا في نموذج منزل ذكي',
    'A student wiring a sensor into a smart-home model',
  ),
  smartCenter: img(
    '/images/site/smart-center.webp',
    1600,
    1195,
    'أطفال يلوّنون ويلعبون ألعابًا تعليمية على الأجهزة اللوحية',
    'Children colouring and playing learning games on tablets',
  ),
  schools: img(
    '/images/site/schools-workshop.webp',
    1600,
    1195,
    'مدرب يقود ورشة روبوتات داخل فصل مدرسي',
    'A trainer leading a robotics workshop in a school classroom',
  ),
  parents: img(
    '/images/site/parents.webp',
    1600,
    1195,
    'أم وابنها يتابعان تقدّمه على جهاز لوحي',
    'A mother and her son following his progress on a tablet',
  ),
  heroBuilders: img(
    '/images/hero/builders.webp',
    2400,
    1340,
    'طالب وطالبة يبنيان روبوتًا في مختبر حديث',
    'Two students building a robot in a modern lab',
  ),
  heroLab: img(
    '/images/hero/schools-lab.webp',
    2400,
    1340,
    'طلاب يعملون على طائرة دون طيار وطابعة ثلاثية الأبعاد',
    'Students working with a drone and a 3D printer',
  ),
  heroSmartCenter: img(
    '/images/hero/smart-center.webp',
    2400,
    1340,
    'أطفال يتعلمون ويلعبون على الأجهزة اللوحية',
    'Children learning and playing on tablets',
  ),
  heroPartners: img(
    '/images/hero/partners.webp',
    2400,
    1340,
    'مدرب يقود ورشة روبوتات في مدرسة ابتدائية',
    'A trainer leading a robotics workshop in a primary school',
  ),
} as const;

export type ImageKey = keyof typeof IMAGES;

/** Programs with a cover photo (public/images/programs/<slug>.webp, 16:9). */
const PROGRAM_COVERS = new Set([
  'ai-school',
  'smart-robotics-school',
  'young-inventors-lab',
  'drone-engineering-school',
  'cyber-security-school',
  'game-development-xr-school',
  'space-ai-school',
  'electronics-engineering-school',
  'smart-vehicles-school',
  'professional-coding-school',
  'smart-apps-school',
  'young-entrepreneurs-school',
  'smart-medicine-school',
  'smart-cities-school',
  'xr-lab',
  'humanoid-lab',
  'smart-home-school',
]);

export function programCover(slug: string | undefined): string | null {
  return slug && PROGRAM_COVERS.has(slug) ? `/images/programs/${slug}.webp` : null;
}

/** The banner photo of each CMS page (the first section shows it when it has no own image). */
export const PAGE_IMAGES: Partial<Record<string, ImageKey>> = {
  about: 'presenting',
  schools: 'schools',
  'smart-center': 'smartCenter',
  contact: 'parents',
};

export const altOf = (image: SiteImage, lang: Locale) => image.alt[lang];

/** Home "learning fields" photos, in the order of INTERESTS (Higgsfield, 2026-12-06). */
export const FIELD_IMAGES: SiteImage[] = [
  img(
    '/images/home/field-ai.webp',
    880,
    1168,
    'طالبة وطالب يستكشفان شبكة ذكاء اصطناعي على الحاسوب',
    'Two students exploring an AI network on a laptop',
  ),
  img(
    '/images/home/field-robotics.webp',
    880,
    1168,
    'طفلان يبنيان روبوتًا تعليميًا ويبرمجانه',
    'Two children building and programming a learning robot',
  ),
  img(
    '/images/home/field-coding.webp',
    880,
    1168,
    'طالب وطالبة يكتبان الأكواد على الحاسوب',
    'Two students writing code on laptops',
  ),
  img(
    '/images/home/field-engineering.webp',
    880,
    1168,
    'طفلان يجمعان اختراعًا بالتروس والمحرك',
    'Two children assembling an invention with gears and a motor',
  ),
  img(
    '/images/home/field-science.webp',
    880,
    1168,
    'طفلان يجريان تجربة علمية ملونة في المختبر',
    'Two children running a colorful science experiment',
  ),
  img(
    '/images/home/field-games.webp',
    880,
    1168,
    'طالبة وطالب يصممان لعبة فيديو',
    'Two students designing a video game',
  ),
  img(
    '/images/home/field-entrepreneurship.webp',
    880,
    1168,
    'طالبة تعرض فكرة مشروعها أمام زملائها',
    'A student pitching her business idea to classmates',
  ),
  img(
    '/images/home/field-future-tech.webp',
    880,
    1168,
    'طالب بنظارة واقع افتراضي وطالبة تطير بطائرة مسيّرة',
    'A student in a VR headset and another flying a drone',
  ),
];

/** Home "programs by age" photos, in the order of AGE_GROUPS (Higgsfield, 2026-12-06). */
export const AGE_IMAGES: SiteImage[] = [
  img(
    '/images/home/age-4-6.webp',
    1000,
    753,
    'طفلان صغيران يلعبان بالأشكال والألوان والقصص',
    'Two young children playing with shapes, crayons and stories',
  ),
  img(
    '/images/home/age-7-9.webp',
    1000,
    753,
    'طفلان يتعلمان البرمجة المرئية ويجريان تجربة علمية',
    'Two children learning block coding and doing an experiment',
  ),
  img(
    '/images/home/age-10-12.webp',
    1000,
    753,
    'طفلان يختبران روبوتًا صنعاه بأيديهما',
    'Two children testing a robot they built',
  ),
  img(
    '/images/home/age-13-16.webp',
    1000,
    753,
    'طالب وطالبة يعملان على مشروع ذكاء اصطناعي',
    'Two teenagers working on an AI project',
  ),
];

/** Home "from an idea to a first model" photos, one per step (Higgsfield, 2026-12-06). */
export const JOURNEY_IMAGES: SiteImage[] = [
  img(
    '/images/home/journey-1-sketch.webp',
    896,
    1120,
    'طالبة ترسم فكرة اختراعها في دفترها',
    'A student sketching her invention idea in a notebook',
  ),
  img(
    '/images/home/journey-2-build.webp',
    896,
    1120,
    'طفلان يجمعان نموذجهما الأول بأيديهما',
    'Two children assembling their first model by hand',
  ),
  img(
    '/images/home/journey-3-test.webp',
    896,
    1120,
    'طفلان يختبران الروبوت ويعدّلانه',
    'Two children testing and adjusting their robot',
  ),
  img(
    '/images/home/journey-4-present.webp',
    896,
    1120,
    'طالبة تعرض نموذجها أمام زملائها وأسرتها',
    'A student presenting her model to classmates and family',
  ),
];

/** Home "what makes us different" photos (Higgsfield, 2026-12-06). */
export const ABOUT_IMAGES: SiteImage[] = [
  img(
    '/images/home/about-learning-by-doing.webp',
    880,
    1168,
    'أطفال يبنون مشروعًا بأيديهم في المختبر',
    'Children building a hands-on project in the lab',
  ),
  img(
    '/images/home/about-future-skills.webp',
    880,
    1168,
    'فريق من الأطفال يحلّون لغزًا منطقيًا معًا',
    'A team of children solving a logic puzzle together',
  ),
  img(
    '/images/home/about-complete-journey.webp',
    880,
    1168,
    'طالبة تحمل اختراعها المكتمل بفخر',
    'A student proudly holding her finished invention',
  ),
];

/** Home "English for everyday life" photo (Higgsfield, 2026-12-06). */
export const ENGLISH_IMAGE: SiteImage = img(
  '/images/home/english-class.webp',
  1000,
  753,
  'معلمة تتحدث الإنجليزية مع مجموعة صغيرة من الطلاب',
  'A native-speaking teacher talking with a small group of students',
);
