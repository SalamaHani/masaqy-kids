import { BOOK_PAGE_BEATS, BOOK_PAGES, type BookStyle } from '@masaqy/contracts';

export type BookLang = 'ar' | 'en';

export function pagePrompts(lang: BookLang): string[] {
  return BOOK_PAGE_BEATS[lang].slice(0, BOOK_PAGES);
}

const STYLES: Record<BookStyle, string> = {
  cartoon: 'cute, friendly cartoon style with rounded shapes and medium-sized areas to colour',
  simple:
    'very simple style for young children: a few big, bold shapes, large areas to colour, almost no small details',
  detailed:
    'detailed illustration for older children: many small areas, patterns and background details to colour',
  manga: 'manga / anime style with expressive faces, clean lines and medium detail',
};

/** The rules every page follows: it must be a real coloring page, printable and full-page. */
const PAGE_RULES = [
  "A full-page children's coloring book page, portrait orientation.",
  'Pure black line art on a plain white background only.',
  'Clean, bold, smooth, closed outlines so every area can be filled with colour.',
  'No colour, no grey, no shading, no hatching, no gradients, no filled black areas.',
  'No text, no letters, no numbers, no signature, no watermark, no page border or frame.',
  'The drawing fills the whole page edge to edge with a clear main subject.',
  'Wholesome, safe and joyful for children.',
].join(' ');

export interface DrawInput {
  idea: string;
  style: BookStyle;
  page: string;
  n: number;
  /** a photo of the child is attached as a reference */
  withFace: boolean;
  /** the first page is attached as a reference (pages 2…7) */
  withFirstPage: boolean;
}

/** The full prompt sent to the image model for one page. */
export function drawPrompt(d: DrawInput): string {
  const refs: string[] = [];
  if (d.withFirstPage)
    refs.push(
      'Keep the main character exactly the same as in the first reference picture: same face, hair, body and clothes, and the same line style and line thickness.',
    );
  if (d.withFace)
    refs.push(
      `The main character is the child in the ${d.withFirstPage ? 'second reference picture' : 'reference photo'}, drawn as a cartoon child with the same face shape, hairstyle and features, clearly recognisable. Turn the photo into line art only; do not copy the photo's colours or background.`,
    );
  return [
    PAGE_RULES,
    `Style: ${STYLES[d.style]}.`,
    ...refs,
    `The story of the book: ${d.idea}.`,
    `This page (${d.n} of ${BOOK_PAGES}): ${d.page}.`,
  ].join('\n');
}
