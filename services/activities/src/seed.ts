import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from './common';
import { importSvg } from './svg';
import { STORIES } from './stories-seed';
import { checkContent } from './stories.service';

/**
 * Starter content for Smart Coloring (requirements §5.2): the eight suggested categories and a
 * first set of drawings, drawn for this project (400×400, white shapes, black outlines).
 * Categories are kept in step on every start; drawings are added only to an empty library, so
 * nothing staff changed is ever overwritten.
 */

export const CATEGORIES = [
  { slug: 'animals', nameAr: 'الحيوانات', nameEn: 'Animals', icon: 'Cat' },
  { slug: 'vehicles', nameAr: 'المركبات', nameEn: 'Vehicles', icon: 'Car' },
  { slug: 'space', nameAr: 'الفضاء والكواكب', nameEn: 'Space & planets', icon: 'Rocket' },
  { slug: 'robots', nameAr: 'الروبوتات', nameEn: 'Robots', icon: 'Bot' },
  { slug: 'nature', nameAr: 'الطبيعة', nameEn: 'Nature', icon: 'Flower2' },
  { slug: 'shapes', nameAr: 'الأشكال الهندسية', nameEn: 'Shapes', icon: 'Shapes' },
  { slug: 'professions', nameAr: 'المهن', nameEn: 'Professions', icon: 'BriefcaseMedical' },
  { slug: 'science', nameAr: 'العلوم', nameEn: 'Science', icon: 'FlaskConical' },
] as const;

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${body}</svg>`;

interface SeedTemplate {
  category: (typeof CATEGORIES)[number]['slug'];
  titleAr: string;
  titleEn: string;
  ageMin: number;
  ageMax: number;
  isFree: boolean;
  svg: string;
}

export const TEMPLATES: SeedTemplate[] = [
  {
    category: 'animals',
    titleAr: 'القطة اللطيفة',
    titleEn: 'Friendly cat',
    ageMin: 4,
    ageMax: 9,
    isFree: true,
    svg: svg(`
      <polygon points="95,180 110,70 175,140"/><polygon points="305,180 290,70 225,140"/>
      <polygon points="115,160 122,100 158,138"/><polygon points="285,160 278,100 242,138"/>
      <ellipse cx="200" cy="225" rx="125" ry="105"/>
      <ellipse cx="155" cy="205" rx="20" ry="26"/><ellipse cx="245" cy="205" rx="20" ry="26"/>
      <circle cx="160" cy="200" r="7"/><circle cx="250" cy="200" r="7"/>
      <polygon points="186,248 214,248 200,264"/>
      <path fill="none" d="M200 264 Q186 290 164 280 M200 264 Q214 290 236 280"/>
      <path fill="none" d="M120 250 L60 238 M120 262 L58 268 M280 250 L340 238 M280 262 L342 268"/>`),
  },
  {
    category: 'animals',
    titleAr: 'السمكة الملوّنة',
    titleEn: 'Colourful fish',
    ageMin: 4,
    ageMax: 8,
    isFree: true,
    svg: svg(`
      <polygon points="295,200 370,135 370,265"/>
      <polygon points="185,140 225,92 255,145"/><polygon points="200,262 230,300 245,258"/>
      <ellipse cx="205" cy="200" rx="115" ry="72"/>
      <path d="M225 133 Q205 200 225 267 L255 260 Q238 200 255 140 Z"/>
      <circle cx="145" cy="185" r="16"/><circle cx="145" cy="185" r="7"/>
      <path fill="none" d="M110 225 Q130 240 150 228"/>
      <circle cx="90" cy="110" r="11"/><circle cx="70" cy="78" r="7"/><circle cx="92" cy="55" r="5"/>`),
  },
  {
    category: 'vehicles',
    titleAr: 'سيارة السباق',
    titleEn: 'Race car',
    ageMin: 4,
    ageMax: 10,
    isFree: true,
    svg: svg(`
      <path d="M120 205 L162 145 L262 145 L302 205 Z"/>
      <rect x="55" y="200" width="290" height="85" rx="22"/>
      <polygon points="137,200 170,155 207,155 207,200"/><polygon points="220,200 220,155 254,155 286,200"/>
      <rect x="320" y="220" width="20" height="16" rx="5"/><rect x="60" y="222" width="18" height="14" rx="5"/>
      <circle cx="122" cy="288" r="36"/><circle cx="282" cy="288" r="36"/>
      <circle cx="122" cy="288" r="14"/><circle cx="282" cy="288" r="14"/>
      <path fill="none" d="M25 330 L375 330 M200 215 L200 270"/>`),
  },
  {
    category: 'vehicles',
    titleAr: 'المركب الشراعي',
    titleEn: 'Sailing boat',
    ageMin: 5,
    ageMax: 10,
    isFree: false,
    svg: svg(`
      <rect x="195" y="85" width="10" height="170"/>
      <polygon points="210,100 210,240 318,240"/><polygon points="190,125 190,240 105,240"/>
      <polygon points="205,85 248,96 205,108"/>
      <polygon points="62,255 338,255 292,318 108,318"/>
      <circle cx="150" cy="285" r="10"/><circle cx="200" cy="285" r="10"/><circle cx="250" cy="285" r="10"/>
      <path fill="none" d="M30 345 Q60 330 90 345 T150 345 T210 345 T270 345 T330 345 T390 345"/>`),
  },
  {
    category: 'space',
    titleAr: 'الصاروخ المنطلق',
    titleEn: 'Rocket launch',
    ageMin: 4,
    ageMax: 12,
    isFree: true,
    svg: svg(`
      <path d="M165 280 L200 365 L235 280 Z"/>
      <polygon points="152,215 98,300 152,282"/><polygon points="248,215 302,300 248,282"/>
      <path d="M200 45 C252 98 262 182 250 282 L150 282 C138 182 148 98 200 45 Z"/>
      <path d="M163 100 L237 100 C228 80 216 62 200 47 C184 62 172 80 163 100 Z"/>
      <circle cx="200" cy="160" r="30"/><circle cx="200" cy="160" r="18"/>
      <rect x="175" y="225" width="50" height="18" rx="6"/>
      <polygon points="70,80 76,96 92,96 79,106 84,122 70,112 56,122 61,106 48,96 64,96"/>
      <polygon points="330,140 335,152 348,152 338,160 342,173 330,165 318,173 322,160 312,152 325,152"/>`),
  },
  {
    category: 'space',
    titleAr: 'كوكب زحل',
    titleEn: 'Ringed planet',
    ageMin: 6,
    ageMax: 12,
    isFree: true,
    svg: svg(`
      <ellipse cx="200" cy="205" rx="175" ry="48"/>
      <circle cx="200" cy="200" r="98"/>
      <circle cx="165" cy="165" r="16"/><circle cx="235" cy="235" r="12"/><circle cx="240" cy="160" r="9"/>
      <path fill="none" d="M27 205 Q200 290 373 205"/>
      <circle cx="335" cy="70" r="24"/>
      <polygon points="60,320 65,333 79,333 68,341 72,355 60,347 48,355 52,341 41,333 55,333"/>`),
  },
  {
    category: 'robots',
    titleAr: 'روبوت مساقي',
    titleEn: 'MASAQY robot',
    ageMin: 5,
    ageMax: 12,
    isFree: true,
    svg: svg(`
      <circle cx="200" cy="55" r="12"/>
      <rect x="75" y="218" width="40" height="92" rx="16"/><rect x="285" y="218" width="40" height="92" rx="16"/>
      <rect x="140" y="328" width="42" height="48" rx="10"/><rect x="218" y="328" width="42" height="48" rx="10"/>
      <rect x="130" y="95" width="140" height="100" rx="20"/>
      <rect x="185" y="194" width="30" height="16"/>
      <rect x="115" y="208" width="170" height="124" rx="18"/>
      <circle cx="170" cy="140" r="17"/><circle cx="230" cy="140" r="17"/>
      <rect x="165" y="170" width="70" height="12" rx="6"/>
      <rect x="158" y="235" width="84" height="52" rx="10"/>
      <circle cx="180" cy="308" r="9"/><circle cx="220" cy="308" r="9"/>
      <path fill="none" d="M200 67 L200 95"/>`),
  },
  {
    category: 'nature',
    titleAr: 'زهرة وشمس',
    titleEn: 'Flower and sun',
    ageMin: 4,
    ageMax: 8,
    isFree: true,
    svg: svg(`
      <rect x="193" y="210" width="14" height="150" rx="6"/>
      <ellipse cx="160" cy="292" rx="38" ry="16" transform="rotate(-30 160 292)"/>
      <ellipse cx="240" cy="292" rx="38" ry="16" transform="rotate(30 240 292)"/>
      <circle cx="252" cy="165" r="36"/><circle cx="226" cy="210" r="36"/><circle cx="174" cy="210" r="36"/>
      <circle cx="148" cy="165" r="36"/><circle cx="174" cy="120" r="36"/><circle cx="226" cy="120" r="36"/>
      <circle cx="200" cy="165" r="32"/>
      <circle cx="62" cy="62" r="30"/>
      <path fill="none" d="M62 18 L62 6 M62 106 L62 118 M18 62 L6 62 M106 62 L118 62 M31 31 L22 22 M93 93 L102 102 M31 93 L22 102 M93 31 L102 22"/>
      <path fill="none" d="M20 360 Q40 345 60 360 T100 360 T140 360 T180 360 T220 360 T260 360 T300 360 T340 360 T380 360"/>`),
  },
  {
    category: 'nature',
    titleAr: 'شجرة التفاح',
    titleEn: 'Apple tree',
    ageMin: 4,
    ageMax: 10,
    isFree: true,
    svg: svg(`
      <path d="M178 375 L184 245 L216 245 L222 375 Z"/>
      <circle cx="140" cy="210" r="58"/><circle cx="260" cy="210" r="58"/><circle cx="200" cy="160" r="85"/>
      <circle cx="160" cy="150" r="11"/><circle cx="235" cy="125" r="11"/><circle cx="250" cy="200" r="11"/>
      <circle cx="140" cy="220" r="11"/><circle cx="200" cy="200" r="11"/><circle cx="280" cy="235" r="11"/>
      <path fill="none" d="M200 300 L230 280 M30 375 L370 375"/>`),
  },
  {
    category: 'shapes',
    titleAr: 'عالم الأشكال',
    titleEn: 'Shape world',
    ageMin: 4,
    ageMax: 7,
    isFree: true,
    svg: svg(`
      <circle cx="95" cy="100" r="62"/>
      <rect x="230" y="40" width="125" height="125" rx="10"/>
      <polygon points="95,215 30,335 160,335"/>
      <polygon points="290,205 304,247 348,247 313,273 326,315 290,290 254,315 267,273 232,247 276,247"/>
      <path d="M200 380 C150 340 160 300 185 300 C195 300 200 310 200 316 C200 310 205 300 215 300 C240 300 250 340 200 380 Z"/>`),
  },
  {
    category: 'professions',
    titleAr: 'حقيبة الطبيب',
    titleEn: "Doctor's bag",
    ageMin: 5,
    ageMax: 10,
    isFree: true,
    svg: svg(`
      <rect x="182" y="118" width="36" height="20" rx="5"/>
      <rect x="85" y="130" width="230" height="180" rx="24"/>
      <rect x="85" y="130" width="230" height="46" rx="20"/>
      <polygon points="184,198 216,198 216,220 238,220 238,252 216,252 216,274 184,274 184,252 162,252 162,220 184,220"/>
      <path fill="none" d="M150 130 Q150 80 200 80 Q250 80 250 130"/>`),
  },
  {
    category: 'science',
    titleAr: 'دورق التجارب',
    titleEn: 'Lab flask',
    ageMin: 6,
    ageMax: 12,
    isFree: true,
    svg: svg(`
      <path d="M172 62 L228 62 L228 152 L308 318 Q318 345 288 345 L112 345 Q82 345 92 318 L172 152 Z"/>
      <path d="M134 238 L266 238 L308 318 Q318 345 288 345 L112 345 Q82 345 92 318 Z"/>
      <rect x="160" y="48" width="80" height="20" rx="7"/>
      <circle cx="178" cy="292" r="13"/><circle cx="228" cy="306" r="9"/><circle cx="206" cy="264" r="7"/>
      <circle cx="250" cy="120" r="10"/><circle cx="270" cy="90" r="7"/>`),
  },
  {
    category: 'science',
    titleAr: 'الذرّة',
    titleEn: 'The atom',
    ageMin: 7,
    ageMax: 12,
    isFree: false,
    svg: svg(`
      <ellipse fill="none" cx="200" cy="200" rx="155" ry="56"/>
      <ellipse fill="none" cx="200" cy="200" rx="155" ry="56" transform="rotate(60 200 200)"/>
      <ellipse fill="none" cx="200" cy="200" rx="155" ry="56" transform="rotate(120 200 200)"/>
      <circle cx="200" cy="200" r="30"/>
      <circle cx="355" cy="200" r="13"/><circle cx="277.5" cy="334.2" r="13"/><circle cx="122.5" cy="334.2" r="13"/>`),
  },
];

@Injectable()
export class Seeder implements OnModuleInit {
  private readonly logger = new Logger(Seeder.name);
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    const ids = new Map<string, string>();
    for (const [i, c] of CATEGORIES.entries()) {
      const row = await this.prisma.coloringCategory.upsert({
        where: { slug: c.slug },
        create: { ...c, sortOrder: i },
        update: {},
        select: { id: true },
      });
      ids.set(c.slug, row.id);
    }
    await this.seedStories();
    if (await this.prisma.coloringTemplate.count()) return;
    await this.prisma.coloringTemplate.createMany({
      data: TEMPLATES.map((t, i) => ({
        categoryId: ids.get(t.category)!,
        titleAr: t.titleAr,
        titleEn: t.titleEn,
        ageMin: t.ageMin,
        ageMax: t.ageMax,
        isFree: t.isFree,
        published: true,
        sortOrder: i,
        art: importSvg(t.svg).art as object,
      })),
    });
    this.logger.log(`seeded ${TEMPLATES.length} coloring templates`);
  }

  /** The starter stories (Step 19), once, when there are none. */
  private async seedStories(): Promise<void> {
    if (await this.prisma.story.count()) return;
    await this.prisma.story.createMany({
      data: STORIES.map((s) => ({ ...s, content: checkContent(s.content) as object })),
    });
    this.logger.log(`seeded ${STORIES.length} stories`);
  }
}
