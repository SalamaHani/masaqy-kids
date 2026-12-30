import { writeFileSync } from 'node:fs';
import { bidiRuns, renderCertificatePdf } from './certificate-pdf';

describe('certificate PDF', () => {
  it('keeps Latin words and numbers together, Arabic words and punctuation apart', () => {
    expect(bidiRuns('رمز التحقق: MK-7F3K-9QPX')).toEqual([
      { text: 'رمز', ltr: false },
      { text: 'التحقق:', ltr: false },
      { text: 'MK-7F3K-9QPX', ltr: true },
    ]);
    expect(bidiRuns('دورة Little robots 2 للأطفال · 3')).toEqual([
      { text: 'دورة', ltr: false },
      { text: 'Little robots 2', ltr: true },
      { text: 'للأطفال', ltr: false },
      { text: '·', ltr: false },
      { text: '3', ltr: true },
    ]);
  });

  it('renders a one-page PDF', async () => {
    const pdf = await renderCertificatePdf({
      code: 'MK-7F3K-9QPX',
      childName: 'ليان عبدالله',
      courseNameAr: 'روبوتات صغيرة',
      courseNameEn: 'Little robots',
      programNameAr: 'مدرسة الروبوتات الذكية',
      programNameEn: 'Smart Robotics School',
      hours: 12,
      completedAt: new Date('2026-12-03T10:00:00Z'),
      verifyUrl: 'http://localhost:3100/ar/verify/MK-7F3K-9QPX',
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(10_000);
    expect((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length).toBe(1);
    // CERT_PDF_OUT=path saves the file to look at it
    if (process.env.CERT_PDF_OUT) writeFileSync(process.env.CERT_PDF_OUT, pdf);
  });
});
