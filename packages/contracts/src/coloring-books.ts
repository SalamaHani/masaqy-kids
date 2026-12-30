/**
 * The coloring book maker (Smart Center): a child writes an idea and AI draws a book of
 * full-page line-art pages in one style, with the same main character on every page
 * (optionally the child's own face, from a photo the parent added).
 */

export const BOOK_PAGES = 7;
export const BOOK_TITLE_MAX = 60;
export const BOOK_IDEA_MAX = 400;
export const BOOK_PAGE_PROMPT_MAX = 300;
/** books a child can keep at once */
export const BOOKS_PER_CHILD = 20;
/** new books a child can start per day (each one is 7 AI pictures) */
export const BOOKS_PER_DAY = 3;
/** page redraws a child can ask for per day */
export const REDRAWS_PER_DAY = 15;
/** the parent's photo of the child: JPEG, PNG or WebP */
export const FACE_PHOTO_MAX_BYTES = 5_000_000;
/** a coloured page saved from the canvas */
export const BOOK_COLORED_MAX_BYTES = 3_000_000;

export const BOOK_STYLES = ['cartoon', 'simple', 'detailed', 'manga'] as const;
export type BookStyle = (typeof BOOK_STYLES)[number];

export const BOOK_STATUSES = ['DRAWING', 'READY', 'PARTIAL'] as const;
export type BookStatus = (typeof BOOK_STATUSES)[number];

export const BOOK_PAGE_STATUSES = ['PENDING', 'DRAWING', 'READY', 'FAILED'] as const;
export type BookPageStatus = (typeof BOOK_PAGE_STATUSES)[number];

export interface BookPageView {
  /** 1…BOOK_PAGES; page 1 is the cover picture */
  n: number;
  prompt: string;
  status: BookPageStatus;
  /** bumps whenever the picture changes, for cache-busting image URLs */
  version: number;
  hasColored: boolean;
  /** a short reason when status is FAILED */
  error: string | null;
}

export interface BookView {
  id: string;
  title: string;
  idea: string;
  style: BookStyle;
  useFace: boolean;
  status: BookStatus;
  pages: BookPageView[];
  createdAt: string;
  updatedAt: string;
}

export interface BookSummary {
  id: string;
  title: string;
  status: BookStatus;
  readyPages: number;
  /** version of page 1, for the cover thumbnail */
  coverVersion: number;
  createdAt: string;
}

export interface BookHome {
  books: BookSummary[];
  /** an OpenAI key is configured: drawing is possible */
  aiReady: boolean;
  /** the parent has added a photo of this child */
  hasFace: boolean;
  booksLeftToday: number;
  redrawsLeftToday: number;
}

/** the parent's view of the face photo */
export interface FacePhotoStatus {
  hasFace: boolean;
  updatedAt: string | null;
}

/**
 * What happens on each page by default, as a little story arc. The child sees these and can
 * rewrite any of them; the book's idea is added to every page when drawing.
 */
export const BOOK_PAGE_BEATS: Record<'ar' | 'en', readonly string[]> = {
  ar: [
    'صفحة الغلاف: البطل في وسط الصفحة مبتسمًا، ومن حوله أشياء من الفكرة',
    'البداية: البطل يستعد للمغامرة',
    'البطل يكتشف شيئًا مدهشًا',
    'البطل يلتقي بصديق جديد',
    'تحدٍّ أو مشكلة تحتاج إلى حل',
    'البطل وأصدقاؤه يحلّون المشكلة معًا',
    'النهاية السعيدة: الجميع يحتفلون',
  ],
  en: [
    'Cover: the hero in the middle of the page, smiling, with things from the idea all around',
    'The start: the hero gets ready for the adventure',
    'The hero discovers something amazing',
    'The hero meets a new friend',
    'A challenge or a problem to solve',
    'The hero and friends solve the problem together',
    'Happy ending: everyone celebrates',
  ],
};
