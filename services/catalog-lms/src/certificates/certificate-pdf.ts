import { existsSync } from 'node:fs';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { ACADEMY_TIME_ZONE } from '@masaqy/contracts';

/** assets/ sits next to src/ and dist/, two levels above this file in both. */
const ASSETS = [join(__dirname, '..', '..', 'assets'), join(process.cwd(), 'assets')].find((p) =>
  existsSync(join(p, 'logo.png')),
)!;
const FONTS = {
  display: join(ASSETS, 'fonts', 'Cairo-Bold.ttf'),
  body: join(ASSETS, 'fonts', 'Tajawal-Regular.ttf'),
  bodyBold: join(ASSETS, 'fonts', 'Tajawal-Bold.ttf'),
};

const PLUM = '#7E2A86';
const BLUE = '#2384C6';
const SKY = '#9AD2F2';
const INK = '#2B2340';
const MUTED = '#6B6380';

export interface CertificateContent {
  code: string;
  childName: string;
  courseNameAr: string;
  courseNameEn: string;
  programNameAr: string;
  programNameEn: string;
  hours: number;
  completedAt: Date;
  verifyUrl: string;
}

const span = (from: number, to: number) =>
  `${String.fromCharCode(from)}-${String.fromCharCode(to)}`;
/** Arabic, Arabic supplement, and the two Arabic presentation-form blocks */
const ARABIC = new RegExp(
  `[${span(0x0600, 0x06ff)}${span(0x0750, 0x077f)}${span(0xfb50, 0xfdff)}${span(0xfe70, 0xfeff)}]`,
);
const STRONG_LTR = /[A-Za-z0-9]/;

/**
 * Splits a line into runs for right-to-left drawing. Arabic words are drawn one by one (fontkit
 * shapes each word correctly; pdfkit's own line layout loses spaces between Arabic words). A run of
 * Latin words and numbers stays together, left to right. Punctuation on its own stays its own run.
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

const day = (d: Date, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    timeZone: ACADEMY_TIME_ZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);

/** Renders one certificate (A4 landscape, Arabic first, English below) into a PDF buffer. */
export function renderCertificatePdf(c: CertificateContent): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    info: {
      Title: `MASAQY Kids certificate ${c.code}`,
      Author: 'MASAQY Kids',
      Subject: c.courseNameEn || c.courseNameAr,
    },
  });
  doc.registerFont('display', FONTS.display);
  doc.registerFont('body', FONTS.body);
  doc.registerFont('bodyBold', FONTS.bodyBold);
  const chunks: Buffer[] = [];
  doc.on('data', (b: Buffer) => chunks.push(b));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const W = doc.page.width;
  const H = doc.page.height;
  const cx = W / 2;

  /** draws a line centred on cx; Arabic lines go right to left run by run */
  const maxWidth = W - 180;
  const line = (text: string, y: number, font: string, size: number, color = INK) => {
    doc.font(font).fontSize(size).fillColor(color);
    // long names and course titles shrink to fit instead of running off the page
    const natural = doc.widthOfString(text);
    if (natural > maxWidth) doc.fontSize(Math.max(8, (size * maxWidth) / natural));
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

  // frame: a plum border, a thin sky inner line, and the logo's triangle motif in two corners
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
  doc.polygon([18, 18], [150, 18], [18, 150]).fill(BLUE);
  doc.polygon([18, 18], [96, 18], [18, 96]).fill(PLUM);
  doc.polygon([W - 18, H - 18], [W - 150, H - 18], [W - 18, H - 150]).fill(SKY);
  doc.polygon([W - 18, H - 18], [W - 96, H - 18], [W - 18, H - 96]).fill(PLUM);

  doc.image(join(ASSETS, 'logo.png'), cx - 95, 56, { width: 190 });

  line('شهادة إتمام', 118, 'display', 38, PLUM);
  line('Certificate of Completion', 188, 'body', 15, MUTED);
  line('تشهد أكاديمية مساقي كيدز بإتمام', 222, 'body', 17);
  line(c.childName, 246, 'display', 34, INK);
  // a short rule under the name
  doc
    .lineWidth(1.5)
    .strokeColor(SKY)
    .moveTo(cx - 140, 302)
    .lineTo(cx + 140, 302)
    .stroke();
  line(`جميع متطلبات دورة ${c.courseNameAr}`, 314, 'bodyBold', 19, PLUM);
  if (c.programNameAr) line(`ضمن ${c.programNameAr}`, 344, 'body', 15, MUTED);
  if (c.courseNameEn) line(`has successfully completed ${c.courseNameEn}`, 372, 'body', 13, MUTED);

  // the facts: one Arabic line, one English line
  line(
    `تاريخ الإتمام: ${day(c.completedAt, 'ar-SA-u-ca-gregory-nu-latn')}   ·   عدد الساعات التدريبية: ${c.hours}`,
    410,
    'body',
    13,
  );
  line(
    `Completed on ${day(c.completedAt, 'en-GB')}   ·   ${c.hours} training hours`,
    434,
    'body',
    12,
    MUTED,
  );

  // verification
  doc
    .lineWidth(1)
    .strokeColor('#E6E1EE')
    .moveTo(120, H - 112)
    .lineTo(W - 120, H - 112)
    .stroke();
  line(`رمز التحقق: ${c.code}`, H - 100, 'bodyBold', 14, PLUM);
  line(`Verify at ${c.verifyUrl}`, H - 78, 'body', 10.5, MUTED);

  doc.end();
  return done;
}
