import { existsSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';

/** assets/ sits next to src/ and dist/: three levels above this file in both. */
const ASSETS = [
  join(__dirname, '..', '..', 'assets'),
  join(__dirname, '..', '..', '..', 'assets'),
  join(process.cwd(), 'assets'),
].find((p) => existsSync(join(p, 'logo.png')))!;
const FONTS = {
  display: join(ASSETS, 'fonts', 'Cairo-Bold.ttf'),
  body: join(ASSETS, 'fonts', 'Tajawal-Regular.ttf'),
};

const PLUM = '#7E2A86';
const BLUE = '#2384C6';
const SKY = '#9AD2F2';
const INK = '#2B2340';
const MUTED = '#6B6380';

const span = (from: number, to: number) =>
  `${String.fromCharCode(from)}-${String.fromCharCode(to)}`;
const ARABIC = new RegExp(
  `[${span(0x0600, 0x06ff)}${span(0x0750, 0x077f)}${span(0xfb50, 0xfdff)}${span(0xfe70, 0xfeff)}]`,
);
const STRONG_LTR = /[A-Za-z0-9]/;

/**
 * Splits a line into runs for right-to-left drawing (same approach as the certificates in
 * catalog-lms): Arabic words one by one, Latin words and numbers kept together left to right.
 */
export function bidiRuns(text: string): { text: string; ltr: boolean }[] {
  const runs: { text: string; ltr: boolean }[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const ltr = !ARABIC.test(word) && STRONG_LTR.test(word);
    const last = runs[runs.length - 1];
    if (ltr && last?.ltr) last.text += ` ${word}`;
    else runs.push({ text: word, ltr });
  }
  return runs;
}

export interface BookPdfContent {
  title: string;
  /** PNG pictures in page order; the first one is also the cover picture */
  pages: Buffer[];
}

/** A4 portrait: a cover, then one full page per picture, ready to print and colour. */
export function renderBookPdf(book: BookPdfContent): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    autoFirstPage: true,
    info: { Title: book.title, Author: 'MASAQY Kids', Subject: 'Coloring book' },
  });
  doc.registerFont('display', FONTS.display);
  doc.registerFont('body', FONTS.body);
  const chunks: Buffer[] = [];
  doc.on('data', (b: Buffer) => chunks.push(b));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const W = doc.page.width;
  const H = doc.page.height;
  const cx = W / 2;

  /** one centred line; Arabic goes right to left run by run; long lines shrink to fit */
  const line = (
    text: string,
    y: number,
    font: string,
    size: number,
    color = INK,
    maxWidth = W - 120,
  ) => {
    doc.font(font).fontSize(size).fillColor(color);
    const natural = doc.widthOfString(text);
    if (natural > maxWidth) doc.fontSize(Math.max(10, (size * maxWidth) / natural));
    if (!ARABIC.test(text)) {
      doc.text(text, 0, y, { width: W, align: 'center', lineBreak: false });
      return;
    }
    const runs = bidiRuns(text);
    const space = doc.widthOfString(' ');
    const widths = runs.map((r) => doc.widthOfString(r.text));
    const total = widths.reduce((a, b) => a + b, 0) + space * (runs.length - 1);
    let x = cx + total / 2;
    runs.forEach((r, i) => {
      x -= widths[i]!;
      doc.text(r.text, x, y, { lineBreak: false });
      x -= space;
    });
  };

  // ----- cover -----
  doc.rect(0, 0, W, H).fill('#FFFFFF');
  doc
    .lineWidth(10)
    .strokeColor(PLUM)
    .rect(18, 18, W - 36, H - 36)
    .stroke();
  doc
    .lineWidth(1.5)
    .strokeColor(SKY)
    .rect(34, 34, W - 68, H - 68)
    .stroke();
  doc.polygon([18, 18], [130, 18], [18, 130]).fill(BLUE);
  doc.polygon([18, 18], [84, 18], [18, 84]).fill(PLUM);
  doc.polygon([W - 18, H - 18], [W - 130, H - 18], [W - 18, H - 130]).fill(SKY);
  doc.polygon([W - 18, H - 18], [W - 84, H - 18], [W - 18, H - 84]).fill(PLUM);

  line('كتاب تلوين · Coloring Book', 62, 'body', 15, MUTED);
  line(book.title, 88, 'display', 34, PLUM);
  const cover = { x: 70, y: 150, w: W - 140, h: H - 150 - 130 };
  doc.image(book.pages[0]!, cover.x, cover.y, {
    fit: [cover.w, cover.h],
    align: 'center',
    valign: 'center',
  });
  doc.image(join(ASSETS, 'logo.png'), cx - 70, H - 112, { width: 140 });

  // ----- the pages -----
  const M = 28;
  book.pages.forEach((png, i) => {
    doc.addPage({ size: 'A4', margin: 0 });
    doc.image(png, M, M, { fit: [W - 2 * M, H - 2 * M - 18], align: 'center', valign: 'center' });
    doc
      .font('body')
      .fontSize(9)
      .fillColor(MUTED)
      .text(String(i + 1), 0, H - M - 10, { width: W, align: 'center', lineBreak: false });
  });

  doc.end();
  return done;
}
