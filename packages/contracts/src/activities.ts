/**
 * The Smart Center (requirements §5, ADR 0018). Activities are code: each one is a player in the
 * web app plus an entry in this registry. Adding an app means adding its player and a row here;
 * the activities service validates slugs against this list and records sessions per slug.
 */

export const ACTIVITY_CATEGORIES = [
  'COLORING',
  'THINKING',
  'COLORS_SHAPES',
  'CODING',
  'MAZES',
  'SCIENCE',
  'ROBOTICS',
  'STORIES',
  'CREATIVE',
] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const ACTIVITY_SKILLS = [
  'CREATIVITY',
  'FOCUS',
  'FINE_MOTOR',
  'MEMORY',
  'LOGIC',
  'CODING',
  'SCIENCE',
  'LANGUAGE',
  'SHAPES',
] as const;
export type ActivitySkill = (typeof ACTIVITY_SKILLS)[number];

export type ActivityDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface ActivityManifest {
  slug: string;
  category: ActivityCategory;
  name: { ar: string; en: string };
  summary: { ar: string; en: string };
  /** "how to use" on the details page (§5.10) */
  howTo: { ar: string[]; en: string[] };
  ageMin: number;
  ageMax: number;
  skills: ActivitySkill[];
  difficulty: ActivityDifficulty;
  /** expected minutes per session */
  minutes: number;
  /** false: listed as "coming soon", cannot be started */
  live: boolean;
  /** shown as "new" until 60 days after this date */
  addedOn: string;
  /** a lucide icon name the web app maps to a component */
  icon: string;
}

export const ACTIVITIES: readonly ActivityManifest[] = [
  {
    slug: 'smart-coloring',
    category: 'COLORING',
    name: { ar: 'التلوين الذكي', en: 'Smart Coloring' },
    summary: {
      ar: 'اختر رسمة ولوّنها بالفرشاة أو بالتعبئة، ثم احفظها لتكملها لاحقًا.',
      en: 'Pick a drawing and colour it with the brush or the fill, then save it to finish later.',
    },
    howTo: {
      ar: [
        'اختر تصنيفًا ثم رسمة تحبها.',
        'اختر لونًا من اللوحة.',
        'استخدم التعبئة لتلوين منطقة كاملة، أو الفرشاة للتلوين بيدك.',
        'اضغط حفظ لتجد رسمتك في «أعمالي».',
      ],
      en: [
        'Choose a category, then a drawing you like.',
        'Pick a colour from the palette.',
        'Use the fill for a whole area, or the brush to colour by hand.',
        'Press save to find your drawing in "My work".',
      ],
    },
    ageMin: 4,
    ageMax: 12,
    skills: ['CREATIVITY', 'FINE_MOTOR', 'FOCUS'],
    difficulty: 'EASY',
    minutes: 15,
    live: true,
    addedOn: '2026-12-06',
    icon: 'Palette',
  },
  {
    slug: 'creativity-studio',
    category: 'CREATIVE',
    name: { ar: 'استوديو الإبداع والرسم', en: 'Creativity Studio' },
    summary: {
      ar: 'لوحة حرة للرسم وإضافة الأشكال والملصقات وتركيب صورتك الخاصة.',
      en: 'A free canvas to draw, add shapes and stickers, and build your own picture.',
    },
    howTo: {
      ar: [
        'ارسم بالفرشاة بالألوان التي تحبها.',
        'أضف أشكالًا وملصقات، ثم حرّكها بأداة التحريك.',
        'غيّر لون الخلفية متى شئت.',
        'احفظ عملك لتعود إليه لاحقًا.',
      ],
      en: [
        'Draw with the brush in any colours you like.',
        'Add shapes and stickers, then move them with the move tool.',
        'Change the background colour whenever you want.',
        'Save your work to come back to it later.',
      ],
    },
    ageMin: 4,
    ageMax: 16,
    skills: ['CREATIVITY', 'FINE_MOTOR', 'SHAPES'],
    difficulty: 'EASY',
    minutes: 20,
    live: true,
    addedOn: '2026-12-06',
    icon: 'Brush',
  },
  {
    slug: 'colors-shapes',
    category: 'COLORS_SHAPES',
    name: { ar: 'الألوان والأشكال', en: 'Colours & Shapes' },
    summary: {
      ar: 'تعرّف على الألوان والأشكال وطابقها ورتّبها.',
      en: 'Learn colours and shapes, match them and sort them.',
    },
    howTo: {
      ar: [
        'اقرأ المهمة أو استمع إليها.',
        'اختر الأشكال الصحيحة أو ضع كل شكل في مكانه.',
        'كلما أجبت بدقة حصلت على نجوم أكثر.',
        'أنهِ المستوى لتفتح المستوى التالي.',
      ],
      en: [
        'Read or listen to the task.',
        'Pick the right shapes or put each shape in its place.',
        'The fewer mistakes, the more stars you earn.',
        'Finish a level to open the next one.',
      ],
    },
    ageMin: 4,
    ageMax: 7,
    skills: ['SHAPES', 'FOCUS'],
    difficulty: 'EASY',
    minutes: 10,
    live: true,
    addedOn: '2026-12-06',
    icon: 'Shapes',
  },
  {
    slug: 'memory-match',
    category: 'THINKING',
    name: { ar: 'لعبة الذاكرة', en: 'Memory Match' },
    summary: {
      ar: 'اقلب البطاقات وتذكّر أماكنها لتجد الأزواج.',
      en: 'Flip the cards and remember where they are to find the pairs.',
    },
    howTo: {
      ar: [
        'اختر مجموعة البطاقات التي تحبها.',
        'اقلب بطاقتين في كل مرة.',
        'إذا تطابقت الصورتان بقيتا مكشوفتين.',
        'اعثر على كل الأزواج بأقل عدد من المحاولات.',
      ],
      en: [
        'Choose the card set you like.',
        'Flip two cards at a time.',
        'If the pictures match, they stay face up.',
        'Find all the pairs in as few tries as you can.',
      ],
    },
    ageMin: 5,
    ageMax: 12,
    skills: ['MEMORY', 'FOCUS'],
    difficulty: 'MEDIUM',
    minutes: 10,
    live: true,
    addedOn: '2026-12-06',
    icon: 'Brain',
  },
  {
    slug: 'maze-coding',
    category: 'CODING',
    name: { ar: 'متاهة البرمجة', en: 'Maze Coding' },
    summary: {
      ar: 'رتّب الأوامر ليصل الروبوت إلى الهدف.',
      en: 'Put commands in order to guide the robot to the goal.',
    },
    howTo: {
      ar: [
        'انظر إلى المتاهة: أين الروبوت وأين الهدف؟',
        'أضف الأوامر بالترتيب: تقدّم، انعطف يمينًا، انعطف يسارًا.',
        'اضغط «ابدأ» وشاهد الروبوت ينفّذ أوامرك.',
        'إذا أخطأ الروبوت فاقرأ التلميح وأعد المحاولة.',
      ],
      en: [
        'Look at the maze: where is the robot and where is the goal?',
        'Add commands in order: forward, turn right, turn left.',
        'Press "Run" and watch the robot follow your commands.',
        'If the robot goes wrong, read the hint and try again.',
      ],
    },
    ageMin: 6,
    ageMax: 12,
    skills: ['CODING', 'LOGIC'],
    difficulty: 'MEDIUM',
    minutes: 15,
    live: true,
    addedOn: '2026-12-06',
    icon: 'Route',
  },
  {
    slug: 'science-lab',
    category: 'SCIENCE',
    name: { ar: 'مختبر العلوم', en: 'Science Lab' },
    summary: {
      ar: 'جرّب تجارب علمية بسيطة وشاهد النتيجة وتفسيرها.',
      en: 'Try simple science experiments and see what happens and why.',
    },
    howTo: {
      ar: [
        'اختر تجربة.',
        'اقرأ السؤال أو استمع إليه وتوقّع الجواب.',
        'جرّب بنفسك وشاهد ما يحدث.',
        'اقرأ التفسير البسيط لما رأيت.',
      ],
      en: [
        'Choose an experiment.',
        'Read or listen to the question and guess the answer.',
        'Try it yourself and watch what happens.',
        'Read the simple explanation of what you saw.',
      ],
    },
    ageMin: 6,
    ageMax: 13,
    skills: ['SCIENCE', 'LOGIC'],
    difficulty: 'MEDIUM',
    minutes: 15,
    live: true,
    addedOn: '2026-12-06',
    icon: 'FlaskConical',
  },
  {
    slug: 'virtual-robotics',
    category: 'ROBOTICS',
    name: { ar: 'مختبر الروبوتات الافتراضي', en: 'Virtual Robotics Lab' },
    summary: {
      ar: 'حرّك روبوتًا افتراضيًا وتجاوز العوائق وابنِ تسلسلًا حركيًا.',
      en: 'Drive a virtual robot past obstacles and build movement sequences.',
    },
    howTo: {
      ar: [
        'اقرأ مهمة الروبوت في المختبر.',
        'ابنِ تسلسلًا من الأوامر، واستخدم «كرّر» لتختصر.',
        'اضغط «ابدأ» وتابع أثر الروبوت خطوة بخطوة.',
        'لاحظ كيف يغيّر كل أمر النتيجة، ثم حسّن برنامجك.',
      ],
      en: [
        'Read the robot’s task in the lab.',
        'Build a sequence of commands, and use "repeat" to make it shorter.',
        'Press "Run" and follow the robot’s path step by step.',
        'Notice how each command changes the result, then improve your program.',
      ],
    },
    ageMin: 7,
    ageMax: 14,
    skills: ['CODING', 'LOGIC'],
    difficulty: 'HARD',
    minutes: 20,
    live: true,
    addedOn: '2026-12-06',
    icon: 'Bot',
  },
  {
    slug: 'smart-stories',
    category: 'STORIES',
    name: { ar: 'القصص التفاعلية', en: 'Smart Stories' },
    summary: {
      ar: 'قصص مصوّرة تختار فيها ما يحدث وتجيب عن أسئلة بسيطة.',
      en: 'Picture stories where you choose what happens and answer simple questions.',
    },
    howTo: {
      ar: [
        'اختر قصة تناسب عمرك.',
        'اقرأ الصفحة أو اضغط «استمع».',
        'اختر ما يحدث بعد ذلك عندما تظهر الخيارات.',
        'أجب عن الأسئلة البسيطة في النهاية.',
      ],
      en: [
        'Choose a story for your age.',
        'Read the page or press "Listen".',
        'Choose what happens next when choices appear.',
        'Answer the simple questions at the end.',
      ],
    },
    ageMin: 4,
    ageMax: 10,
    skills: ['LANGUAGE', 'FOCUS'],
    difficulty: 'EASY',
    minutes: 10,
    live: true,
    addedOn: '2026-12-06',
    icon: 'BookOpen',
  },
  {
    slug: 'coloring-book-maker',
    category: 'COLORING',
    name: { ar: 'صانع كتاب التلوين', en: 'Coloring Book Maker' },
    summary: {
      ar: 'اكتب فكرتك ويرسم لك الذكاء الاصطناعي كتاب تلوين من 7 صفحات، ثم لوّنه واطبعه.',
      en: 'Write your idea and AI draws you a 7-page coloring book, then colour it and print it.',
    },
    howTo: {
      ar: [
        'اكتب عنوان كتابك وفكرته، أو اختر من «أفكار تساعدك».',
        'اختر نوع الرسم، وضع صورتك في القصة إن أضافها ولي أمرك.',
        'انتظر قليلًا حتى تُرسم الصفحات السبع.',
        'عدّل وصف أي صفحة وأعد رسمها، أو لوّنها على الشاشة.',
        'نزّل الكتاب PDF واطبعه.',
      ],
      en: [
        'Write your book title and idea, or pick from "Ideas to help you".',
        'Choose a drawing style, and put yourself in the story if your parent added your photo.',
        'Wait a little while the seven pages are drawn.',
        'Edit any page description and redraw it, or colour it on screen.',
        'Download the book as a PDF and print it.',
      ],
    },
    ageMin: 5,
    ageMax: 14,
    skills: ['CREATIVITY', 'LANGUAGE', 'FINE_MOTOR'],
    difficulty: 'EASY',
    minutes: 20,
    live: true,
    addedOn: '2026-12-09',
    icon: 'BookOpen',
  },
];

export const activityBySlug = (slug: string) => ACTIVITIES.find((a) => a.slug === slug);

// ---------- the Smart Center as the child sees it ----------

export interface ActivityUsage {
  sessions: number;
  minutes: number;
  lastUsedAt: string | null;
  /** the child's latest session of it did not reach the end */
  inProgress: boolean;
  completed: number;
}

export interface CenterActivity {
  slug: string;
  usage: ActivityUsage;
  isNew: boolean;
  forMyAge: boolean;
}

export interface SmartCenterHome {
  /** null when the child's age is unknown */
  age: number | null;
  activities: CenterActivity[];
  /** slugs ordered by how much all children used them in the last 30 days */
  popular: string[];
}

// ---------- sessions ----------

export interface SessionStarted {
  id: string;
}

/** the longest one session can count, whatever the browser says */
export const SESSION_MAX_SECONDS = 4 * 3600;

// ---------- coloring templates ----------

/** A drawing is stored as shapes, never as raw SVG: nothing a browser could execute. */
export type TemplateShape = (
  | { t: 'path'; d: string }
  | { t: 'circle'; cx: number; cy: number; r: number }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx?: number }
  | { t: 'polygon'; points: number[] }
) & {
  /** an SVG transform list made only of numbers (translate, scale, rotate, matrix, skew) */
  tf?: string;
};

export interface TemplateArt {
  w: number;
  h: number;
  /** closed areas the fill tool colours (index = region id); outlined too */
  regions: TemplateShape[];
  /** extra outline-only details (eyes, smiles, stripes) */
  lines: TemplateShape[];
}

export interface ColoringCategoryView {
  id: string;
  slug: string;
  name: { ar: string; en: string };
  icon: string;
  /** templates the viewer can see in it */
  count: number;
}

export interface ColoringTemplateView {
  id: string;
  categoryId: string;
  title: { ar: string; en: string };
  ageMin: number;
  ageMax: number;
  isFree: boolean;
  /** children: members-only and this child is not a member yet */
  locked: boolean;
  art: TemplateArt;
}

export interface AdminColoringTemplate extends ColoringTemplateView {
  published: boolean;
  sortOrder: number;
  createdAt: string;
}

export const TEMPLATE_SVG_MAX_BYTES = 400_000;
export const TEMPLATE_MAX_SHAPES = 400;

// ---------- artwork ----------

export const ARTWORK_KINDS = ['COLORING', 'STUDIO'] as const;
export type ArtworkKind = (typeof ARTWORK_KINDS)[number];

export const ARTWORK_IMAGE_MAX_BYTES = 2_000_000;
export const ARTWORK_STATE_MAX_BYTES = 600_000;
export const ARTWORKS_PER_CHILD = 60;

export interface Stroke {
  /** colour as #rrggbb */
  c: string;
  /** width in drawing units */
  w: number;
  /** x0, y0, x1, y1 … rounded to one decimal */
  p: number[];
}

export interface ColoringState {
  v: 1;
  /** region index → colour */
  fills: Record<string, string>;
  strokes: Stroke[];
}

export type StudioItem =
  | ({ k: 'stroke' } & Stroke)
  | {
      k: 'shape';
      shape: 'rect' | 'circle' | 'triangle' | 'star' | 'heart';
      x: number;
      y: number;
      s: number;
      c: string;
    }
  | { k: 'sticker'; sticker: string; x: number; y: number; s: number };

export interface StudioState {
  v: 1;
  bg: string;
  items: StudioItem[];
}

export const STUDIO_STICKERS = [
  'star',
  'heart',
  'sun',
  'moon',
  'cloud',
  'flower',
  'rocket',
  'robot',
  'fish',
  'tree',
] as const;

export interface ArtworkView {
  id: string;
  kind: ArtworkKind;
  title: string;
  templateId: string | null;
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface ArtworkDetail extends ArtworkView {
  state: ColoringState | StudioState;
}

// ---------- the parent's view (§5.11) ----------

export interface ChildActivityLog {
  childId: string;
  activities: {
    slug: string;
    sessions: number;
    minutes: number;
    completed: number;
    lastUsedAt: string | null;
    bestLevel: number | null;
    /** levels, experiments or stories finished at least once */
    resultsDone: number;
  }[];
  totalMinutes: number;
  artworks: ArtworkView[];
  skills: { skill: ActivitySkill; minutes: number }[];
}

/** catalog-lms → activities: which children have a place in a group (internal only) */
export interface MembershipLookup {
  members: string[];
}

// ---------- levels and results (Step 19) ----------

/** How many levels each level-based game has (level keys are "1"…"n"; each opens the next). */
export const LEVEL_COUNTS: Readonly<Record<string, number>> = {
  'colors-shapes': 6,
  'memory-match': 6,
  'maze-coding': 10,
  'virtual-robotics': 8,
};

/** The Science Lab's experiments (§5.6); a result's key is the experiment's slug. */
export const SCIENCE_EXPERIMENTS = [
  'magnets',
  'shadows',
  'float-sink',
  'motion',
  'sound',
  'energy',
] as const;
export type ScienceExperiment = (typeof SCIENCE_EXPERIMENTS)[number];

/** A finished level, experiment or story. Saved as the child's best: stars and score only grow. */
export interface ActivityResultInput {
  activity: string;
  /** "1"…"n" for levels, an experiment slug, or a story id */
  key: string;
  /** 1–3 */
  stars: number;
  score: number;
}

export interface ActivityResultView {
  key: string;
  stars: number;
  bestScore: number;
  plays: number;
  firstCompletedAt: string;
}

export interface ActivityProgress {
  activity: string;
  results: ActivityResultView[];
}

// ---------- Smart Stories (§5.8) ----------

export const SCENE_BACKDROPS = [
  'meadow',
  'sea',
  'space',
  'city',
  'night',
  'lab',
  'desert',
  'classroom',
] as const;
export type SceneBackdrop = (typeof SCENE_BACKDROPS)[number];

/** Characters and things a scene can show: the studio stickers and a few more. */
export const SCENE_ACTORS = [
  ...STUDIO_STICKERS,
  'cat',
  'bird',
  'house',
  'planet',
  'car',
  'bulb',
  'book',
  'kid',
] as const;
export type SceneActor = (typeof SCENE_ACTORS)[number];

/** A picture built from a backdrop and up to 6 actors (x, y: centre in % of the frame; s: size in %). */
export interface StoryScene {
  bg: SceneBackdrop;
  actors: { a: SceneActor; x: number; y: number; s: number }[];
}

export interface StoryPage {
  id: string;
  text: { ar: string; en: string };
  scene: StoryScene;
  /** what the child can choose; without choices the page leads to the next one, or ends the story */
  choices?: { label: { ar: string; en: string }; to: string }[];
  end?: boolean;
}

export interface StoryQuestion {
  q: { ar: string; en: string };
  options: { ar: string; en: string }[];
  /** index of the right option */
  answer: number;
}

export interface StoryContent {
  v: 1;
  pages: StoryPage[];
  questions: StoryQuestion[];
}

export const STORY_MAX_PAGES = 30;
export const STORY_MAX_QUESTIONS = 6;
export const STORY_TEXT_MAX = 600;

export interface StorySummary {
  id: string;
  slug: string;
  title: { ar: string; en: string };
  summary: { ar: string; en: string };
  ageMin: number;
  ageMax: number;
  isFree: boolean;
  locked: boolean;
  cover: StoryScene;
  pages: number;
  /** the child's best result, if they finished it */
  result: ActivityResultView | null;
}

export interface StoryView extends StorySummary {
  content: StoryContent;
}

export interface AdminStory extends Omit<StoryView, 'locked' | 'result'> {
  published: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
