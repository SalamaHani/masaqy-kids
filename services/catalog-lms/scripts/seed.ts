/**
 * Starting website content, taken from the requirements document (MASAQY_Kids_Platform_Analysis_AR).
 * Idempotent: a page that already exists is left untouched, so admin edits are never overwritten.
 * Privacy and terms are seeded UNPUBLISHED drafts: their final text must come from the academy (PDPL review).
 * Run: pnpm db:seed
 */
import 'dotenv/config';
import type { FaqCategory, PageKey, SectionContent, SectionType } from '@masaqy/contracts';
import { Prisma, PrismaClient } from '../generated/prisma';
import { createProgramSchema } from '../src/catalog/catalog.schemas';
import { PROGRAMS, toProgramBody } from './catalog-seed';

type L = { ar: string; en: string };
const l = (ar: string, en: string): L => ({ ar, en });
const card = (title: L, body: L = l('', '')) => ({ title, body });

interface SeedPage {
  key: PageKey;
  title: L;
  description: L;
  published: boolean;
  sections: { key: string; type: SectionType; content: SectionContent }[];
}

const FIELDS = [
  l('الذكاء الاصطناعي', 'Artificial intelligence'),
  l('الروبوتات', 'Robotics'),
  l('البرمجة', 'Coding'),
  l('الهندسة والاختراع', 'Engineering and invention'),
  l('العلوم والتجارب', 'Science and experiments'),
  l('صناعة الألعاب', 'Game making'),
  l('ريادة الأعمال', 'Entrepreneurship'),
  l('التقنيات المستقبلية', 'Future technologies'),
];

const AGES = [
  card(
    l('من 4 إلى 6 سنوات', 'Ages 4 to 6'),
    l(
      'اكتشاف الألوان والأشكال والقصص والتفكير بالتجربة.',
      'Colors, shapes, stories and learning by playing.',
    ),
  ),
  card(
    l('من 7 إلى 9 سنوات', 'Ages 7 to 9'),
    l(
      'أساسيات البرمجة المرئية والتجارب العلمية الأولى.',
      'Visual coding basics and first science experiments.',
    ),
  ),
  card(
    l('من 10 إلى 12 سنة', 'Ages 10 to 12'),
    l('الروبوتات وصناعة الألعاب والمشاريع الصغيرة.', 'Robotics, game making and small projects.'),
  ),
  card(
    l('من 13 إلى 16 سنة', 'Ages 13 to 16'),
    l(
      'الذكاء الاصطناعي وريادة الأعمال والمشاريع الكاملة.',
      'AI, entrepreneurship and complete projects.',
    ),
  ),
];

export const PAGES: SeedPage[] = [
  {
    key: 'home',
    title: l('مساقي كيدز | أكاديمية مبتكري المستقبل', 'MASAQY Kids | Future Innovators Academy'),
    description: l(
      'أكاديمية للأطفال من 4 إلى 16 سنة: برامج ودورات في الذكاء الاصطناعي والروبوتات والبرمجة، ومركز تعلم ذكي تفاعلي.',
      'An academy for children aged 4 to 16: programs and courses in AI, robotics and coding, plus an interactive Smart Learning Center.',
    ),
    published: true,
    sections: [
      {
        key: 'hero',
        type: 'HERO',
        content: {
          heading: l('نصنع مبتكري المستقبل', "Raising tomorrow's innovators"),
          body: l(
            'يكتشف طفلك قدراته ويطوّر مهارات المستقبل بالتجربة والممارسة والابتكار، من الفكرة الأولى حتى المشروع الكامل.',
            'Your child discovers their talents and builds future skills by experimenting, practicing and inventing, from the first idea to a finished project.',
          ),
          primary: { label: l('اكتشف برامجنا', 'Explore our programs'), href: '/programs' },
          secondary: { label: l('سجّل طفلك', 'Register your child'), href: '/register' },
        },
      },
      {
        key: 'stats',
        type: 'CARDS',
        content: {
          heading: l('مساقي كيدز بالأرقام', 'MASAQY Kids in numbers'),
          items: [
            card(l('17', '17'), l('مدرسة تخصصية', 'specialized schools')),
            card(l('4', '4'), l('مراحل تعلّم تكبر مع العمر', 'learning stages that grow with age')),
            card(l('6–16', '6–16'), l('سنة للمسارات التقنية', 'years old, on the tech tracks')),
          ],
        },
      },
      {
        key: 'about',
        type: 'CARDS',
        content: {
          heading: l('ما الذي يميز مساقي كيدز؟', 'What makes MASAQY Kids different?'),
          items: [
            card(
              l('التعلم بالتجربة', 'Learning by doing'),
              l(
                'يتعلم الطفل بتنفيذ الأنشطة والمشاريع، لا بالحفظ.',
                'Children learn by building activities and projects, not by memorizing.',
              ),
            ),
            card(
              l('مهارات المستقبل', 'Future skills'),
              l(
                'التفكير المنطقي والإبداع وحل المشكلات والعمل الجماعي.',
                'Logical thinking, creativity, problem solving and teamwork.',
              ),
            ),
            card(
              l('رحلة متكاملة', 'A complete journey'),
              l(
                'من اكتشاف المعرفة إلى التفاعل والتجربة ثم بناء الابتكارات.',
                'From discovering knowledge, to interacting and experimenting, to building inventions.',
              ),
            ),
          ],
        },
      },
      {
        key: 'journey',
        type: 'CARDS',
        content: {
          heading: l('من الفكرة إلى أول نموذج', 'From an idea to a first model'),
          intro: l(
            'يرسم الطالب فكرته، ويبني نموذجًا بيديه، ثم يختبر ما صنعه ويشرح كيف يعمل.',
            'Students sketch their idea, build a model with their own hands, then test it and explain how it works.',
          ),
          items: [
            card(
              l('يرسم فكرته', 'Sketches the idea'),
              l(
                'يبدأ من مشكلة يلاحظها حوله ويرسم حلًا لها.',
                'Starts from a problem around them and sketches a fix.',
              ),
            ),
            card(
              l('يبني نموذجًا بيديه', 'Builds a model by hand'),
              l(
                'يجمع القطع والأوامر ويصنع نموذجه الأول.',
                'Puts parts and commands together into a first model.',
              ),
            ),
            card(
              l('يختبر ويطوّر', 'Tests and improves'),
              l(
                'يجرّب النموذج ويلاحظ ما ينجح وما يحتاج تعديلًا.',
                'Tries the model and sees what works and what to change.',
              ),
            ),
            card(
              l('يشرح كيف يعمل', 'Explains how it works'),
              l(
                'يعرض مشروعه ويشرح فكرته أمام زملائه وأسرته.',
                'Presents the project to classmates and family.',
              ),
            ),
          ],
        },
      },
      {
        key: 'fields',
        type: 'CARDS',
        content: {
          heading: l('مجالاتنا التعليمية', 'Our learning fields'),
          items: FIELDS.map((f) => card(f)),
        },
      },
      {
        key: 'age-groups',
        type: 'CARDS',
        content: { heading: l('برامج حسب عمر طفلك', "Programs for your child's age"), items: AGES },
      },
      {
        key: 'english',
        type: 'CTA',
        content: {
          heading: l('الإنجليزية في الحياة اليومية', 'English for everyday life'),
          body: l(
            'للأعمار من 7 إلى 14 سنة: محادثة مع معلم أجنبي، ومهام تفاعلية في منصة Pearson Connectivity، ونشاط حقيقي خارج الفصل كل أسبوع، في مجموعات صغيرة من 5 إلى 7 طلاب.',
            'For ages 7 to 14: conversation with a native-speaking teacher, interactive tasks on Pearson Connectivity, and a real-life outing every week, in small groups of 5 to 7.',
          ),
          link: { label: l('اسأل عن البرنامج', 'Ask about the program'), href: '/contact#form' },
        },
      },
      {
        key: 'smart-center',
        type: 'CTA',
        content: {
          heading: l('مركز التعلم الذكي', 'Smart Learning Center'),
          body: l(
            'تطبيقات تعليمية تعمل داخل المنصة: التلوين الرقمي، ألعاب الذاكرة، الألوان والأشكال، متاهات البرمجة، القصص التفاعلية ومختبر العلوم.',
            'Learning apps that run inside the platform: digital coloring, memory games, colors and shapes, coding mazes, interactive stories and a science lab.',
          ),
          link: {
            label: l('ادخل مركز التعلم الذكي', 'Enter the Smart Learning Center'),
            href: '/smart-center',
          },
        },
      },
      {
        key: 'schools',
        type: 'CTA',
        content: {
          heading: l('للمدارس والحضانات', 'For schools and nurseries'),
          body: l(
            'نقدم برامجنا داخل المدارس والحضانات بشراكات مرنة تناسب كل جهة.',
            'We bring our programs into schools and nurseries through flexible partnerships.',
          ),
          link: { label: l('اطلب شراكة', 'Request a partnership'), href: '/schools#form' },
        },
      },
    ],
  },
  {
    key: 'about',
    title: l('من نحن', 'About us'),
    description: l(
      'رؤية مساقي كيدز ورسالتها ومنهجيتها في تعليم الأطفال.',
      "MASAQY Kids' vision, mission and teaching approach.",
    ),
    published: true,
    sections: [
      {
        key: 'intro',
        type: 'TEXT',
        content: {
          heading: l('نبذة عن مساقي كيدز', 'About MASAQY Kids'),
          body: l(
            'مساقي كيدز أكاديمية تساعد الأطفال من 4 إلى 16 سنة على اكتشاف قدراتهم وتطوير مهارات المستقبل من خلال التعلم بالتجربة والممارسة والابتكار.',
            'MASAQY Kids is an academy that helps children aged 4 to 16 discover their talents and build future skills through hands-on learning, practice and invention.',
          ),
        },
      },
      {
        key: 'vision',
        type: 'TEXT',
        content: {
          heading: l('رؤيتنا', 'Our vision'),
          body: l(
            'بيئة رقمية وتعليمية تصنع جيلًا من المبتكرين القادرين على بناء المستقبل.',
            'A digital learning environment that raises a generation of innovators ready to build the future.',
          ),
        },
      },
      {
        key: 'mission',
        type: 'TEXT',
        content: {
          heading: l('رسالتنا', 'Our mission'),
          body: l(
            'تقديم رحلة تعليمية متكاملة تبدأ باكتشاف المعرفة، ثم التفاعل والتجربة، ثم بناء المشاريع والابتكارات.',
            'To offer a complete learning journey: discovering knowledge, then interacting and experimenting, then building projects and inventions.',
          ),
        },
      },
      {
        key: 'methodology',
        type: 'CARDS',
        content: {
          heading: l('منهجية التعليم', 'How we teach'),
          items: [
            card(
              l('نكتشف', 'Discover'),
              l('أنشطة قصيرة تفتح فضول الطفل.', 'Short activities that spark curiosity.'),
            ),
            card(
              l('نجرّب', 'Experiment'),
              l(
                'تطبيقات ومختبرات تفاعلية يتعلم فيها بالتجربة.',
                'Interactive apps and labs to learn by trying.',
              ),
            ),
            card(
              l('نبتكر', 'Invent'),
              l(
                'مشروع يبنيه الطفل ويعرضه بثقة.',
                'A project the child builds and presents with confidence.',
              ),
            ),
          ],
        },
      },
      {
        key: 'fields',
        type: 'CARDS',
        content: {
          heading: l('المجالات والتخصصات', 'Fields and specialties'),
          items: FIELDS.map((f) => card(f)),
        },
      },
    ],
  },
  {
    key: 'schools',
    title: l('المدارس والحضانات', 'Schools and nurseries'),
    description: l(
      'شراكات تعليمية مع المدارس والحضانات لتقديم برامج مساقي كيدز.',
      'Learning partnerships that bring MASAQY Kids programs to schools and nurseries.',
    ),
    published: true,
    sections: [
      {
        key: 'intro',
        type: 'HERO',
        content: {
          heading: l(
            'شراكات تعليمية مع المدارس والحضانات',
            'Learning partnerships for schools and nurseries',
          ),
          body: l(
            'نصمم مع كل جهة برنامجًا يناسب أعمار الأطفال وجدول المدرسة وأهدافها.',
            "With each school we design a program that fits the children's ages, the timetable and the school's goals.",
          ),
          primary: { label: l('اطلب شراكة', 'Request a partnership'), href: '/schools#form' },
        },
      },
      {
        key: 'services',
        type: 'CARDS',
        content: {
          heading: l('ماذا نقدم؟', 'What we offer'),
          items: [
            card(
              l('برامج داخل المدرسة', 'In-school programs'),
              l(
                'دورات أسبوعية في الروبوتات والبرمجة والعلوم.',
                'Weekly courses in robotics, coding and science.',
              ),
            ),
            card(
              l('ورش عمل وفعاليات', 'Workshops and events'),
              l('أيام ابتكار ومعارض لمشاريع الطلاب.', 'Innovation days and student project fairs.'),
            ),
            card(
              l('مركز التعلم الذكي', 'Smart Learning Center'),
              l(
                'وصول الطلاب إلى التطبيقات التعليمية التفاعلية.',
                'Student access to the interactive learning apps.',
              ),
            ),
          ],
        },
      },
      {
        key: 'process',
        type: 'CARDS',
        content: {
          heading: l('كيف نبدأ؟', 'How it works'),
          items: [
            card(
              l('أرسل الطلب', 'Send the request'),
              l('املأ النموذج أدناه.', 'Fill in the form below.'),
            ),
            card(
              l('نتواصل معك', 'We get in touch'),
              l('نحدد الأعمار والأهداف والجدول.', 'We agree on ages, goals and schedule.'),
            ),
            card(
              l('نبدأ البرنامج', 'We start'),
              l(
                'مدربونا يقدمون البرنامج ويتابعون تقدم الأطفال.',
                "Our trainers run the program and follow the children's progress.",
              ),
            ),
          ],
        },
      },
    ],
  },
  {
    key: 'smart-center',
    title: l('مركز التعلم الذكي', 'Smart Learning Center'),
    description: l(
      'تطبيقات وألعاب تعليمية تفاعلية للأطفال داخل منصة مساقي كيدز.',
      'Interactive learning apps and games for children inside MASAQY Kids.',
    ),
    published: true,
    sections: [
      {
        key: 'intro',
        type: 'HERO',
        content: {
          heading: l('تعلّم بالتفاعل', 'Learn by interacting'),
          body: l(
            'تطبيقات تعليمية آمنة تعمل مباشرة داخل المنصة، مصنفة حسب العمر والمهارة.',
            'Safe learning apps that run right inside the platform, sorted by age and skill.',
          ),
        },
      },
    ],
  },
  {
    key: 'contact',
    title: l('تواصل معنا', 'Contact us'),
    description: l('تواصل مع فريق مساقي كيدز.', 'Get in touch with the MASAQY Kids team.'),
    published: true,
    sections: [
      {
        key: 'intro',
        type: 'TEXT',
        content: {
          heading: l('يسعدنا تواصلك', "We'd love to hear from you"),
          body: l(
            'اكتب رسالتك واختر نوع الاستفسار، وسيرد عليك فريقنا في أقرب وقت.',
            'Write your message and choose the topic. Our team will reply as soon as possible.',
          ),
        },
      },
    ],
  },
  {
    key: 'privacy',
    title: l('سياسة الخصوصية', 'Privacy policy'),
    description: l(
      'كيف نحمي بيانات الأطفال وأولياء الأمور.',
      'How we protect the data of children and parents.',
    ),
    published: false,
    sections: [
      {
        key: 'draft',
        type: 'TEXT',
        content: {
          heading: l(
            'مسودة: تنتظر النص النهائي من الأكاديمية',
            'Draft: waiting for the final text from the academy',
          ),
          body: l(
            'هذه الصفحة غير منشورة. يجب أن يغطي النص النهائي:\n\n- البيانات التي نجمعها عن ولي الأمر والطفل ولماذا\n- موافقات النشر المنفصلة وكيفية سحبها\n- مدة الاحتفاظ بالبيانات وطريقة حذفها\n- حقوق صاحب البيانات وفق نظام حماية البيانات الشخصية السعودي\n- وسيلة التواصل بشأن الخصوصية',
            'This page is not published. The final text must cover:\n\n- what data we collect about the parent and the child, and why\n- the separate publishing consents and how to withdraw them\n- how long data is kept and how it is deleted\n- data-subject rights under the Saudi PDPL\n- how to contact us about privacy',
          ),
        },
      },
    ],
  },
  {
    key: 'terms',
    title: l('شروط الاستخدام', 'Terms of use'),
    description: l('شروط استخدام منصة مساقي كيدز.', 'Terms of use of the MASAQY Kids platform.'),
    published: false,
    sections: [
      {
        key: 'draft',
        type: 'TEXT',
        content: {
          heading: l(
            'مسودة: تنتظر النص النهائي من الأكاديمية',
            'Draft: waiting for the final text from the academy',
          ),
          body: l(
            'هذه الصفحة غير منشورة. يجب أن يغطي النص النهائي: التسجيل والدفع، سياسة الإلغاء والاسترداد، استخدام مساحة الطفل، والملكية الفكرية لأعمال الأطفال.',
            'This page is not published. The final text must cover: enrollment and payment, the cancellation and refund policy, use of the kids space, and ownership of children’s work.',
          ),
        },
      },
    ],
  },
];

/** The questions listed in the requirements (section 4.9). Answers come from the academy, so they start unpublished. */
const FAQ: { category: FaqCategory; q: L }[] = [
  {
    category: 'GENERAL',
    q: l(
      'ما الفئات العمرية التي تستقبلها الأكاديمية؟',
      'Which age groups does the academy accept?',
    ),
  },
  { category: 'REGISTRATION', q: l('كيف يمكن تسجيل الطفل؟', 'How do I register my child?') },
  { category: 'COURSES', q: l('هل الدورات حضورية أم عن بعد؟', 'Are courses in person or online?') },
  {
    category: 'PROGRESS',
    q: l('كيف تتم متابعة تقدم الطفل؟', "How is my child's progress tracked?"),
  },
  {
    category: 'CERTIFICATES',
    q: l('هل يحصل الطفل على شهادة؟', 'Does my child get a certificate?'),
  },
  {
    category: 'CONTACT',
    q: l('كيف يمكن التواصل مع الأكاديمية؟', 'How can I contact the academy?'),
  },
];

/**
 * Adds sections that the seed defines but the page does not have yet (new in a later release).
 * Each one goes right after the section that precedes it in the seed. Existing sections,
 * including everything edited in the admin, are never changed, only renumbered.
 */
async function addMissingSections(prisma: PrismaClient, p: SeedPage): Promise<string[]> {
  const current = await prisma.section.findMany({
    where: { pageKey: p.key },
    orderBy: { position: 'asc' },
  });
  const have = new Set(current.map((x) => x.key));
  const missing = p.sections.filter((x) => !have.has(x.key));
  if (!missing.length) return [];
  const order: string[] = current.map((x) => x.key);
  for (const sec of missing) {
    const i = p.sections.findIndex((x) => x.key === sec.key);
    const before = p.sections
      .slice(0, i)
      .reverse()
      .find((x) => order.includes(x.key));
    order.splice(before ? order.indexOf(before.key) + 1 : 0, 0, sec.key);
  }
  await prisma.$transaction([
    ...missing.map((sec) =>
      prisma.section.create({
        data: {
          pageKey: p.key,
          key: sec.key,
          type: sec.type,
          position: 1000 + order.indexOf(sec.key),
          content: sec.content as unknown as Prisma.InputJsonObject,
        },
      }),
    ),
    ...order.map((key, position) =>
      prisma.section.update({
        where: { pageKey_key: { pageKey: p.key, key } },
        data: { position },
      }),
    ),
  ]);
  return missing.map((x) => x.key);
}

export async function seedContent(prisma: PrismaClient): Promise<string[]> {
  const log: string[] = [];
  for (const p of PAGES) {
    const exists = await prisma.page.findUnique({ where: { key: p.key }, select: { key: true } });
    if (exists) {
      const added = await addMissingSections(prisma, p);
      log.push(
        added.length
          ? `page ${p.key}: exists, added new sections ${added.join(', ')}`
          : `page ${p.key}: exists, left untouched`,
      );
      continue;
    }
    await prisma.page.create({
      data: {
        key: p.key,
        titleAr: p.title.ar,
        titleEn: p.title.en,
        descriptionAr: p.description.ar,
        descriptionEn: p.description.en,
        published: p.published,
        sections: {
          create: p.sections.map((s, position) => ({
            key: s.key,
            type: s.type,
            position,
            content: s.content as unknown as Prisma.InputJsonObject,
          })),
        },
      },
    });
    log.push(
      `page ${p.key}: created (${p.sections.length} sections${p.published ? '' : ', unpublished draft'})`,
    );
  }
  if ((await prisma.faqItem.count()) === 0) {
    await prisma.faqItem.createMany({
      data: FAQ.map((f, position) => ({
        category: f.category,
        questionAr: f.q.ar,
        questionEn: f.q.en,
        answerAr: 'تُكتب الإجابة من لوحة الإدارة.',
        answerEn: 'The answer is written from the admin dashboard.',
        position,
        published: false,
      })),
    });
    log.push(`faq: ${FAQ.length} questions created as unpublished drafts`);
  }
  return log;
}

/** The 17 brochure schools as published programs. Existing programs (same slug) are left untouched. */
export async function seedCatalog(prisma: PrismaClient): Promise<string[]> {
  let created = 0;
  for (const [i, p] of PROGRAMS.entries()) {
    if (await prisma.program.findUnique({ where: { slug: p.slug }, select: { id: true } }))
      continue;
    // same strict validation as the admin API
    const input = createProgramSchema.parse(toProgramBody(p, i));
    await prisma.program.create({
      data: {
        slug: input.slug,
        field: input.field,
        level: input.level,
        ageMin: input.ageMin,
        ageMax: input.ageMax,
        nameAr: input.name.ar,
        nameEn: input.name.en,
        summaryAr: input.summary.ar,
        summaryEn: input.summary.en,
        pathway: input.pathway as unknown as Prisma.InputJsonValue,
        projects: input.projects as unknown as Prisma.InputJsonValue,
        tools: input.tools,
        featured: input.featured,
        published: input.published,
        position: input.position,
        publishedAt: new Date(),
      },
    });
    created++;
  }
  return [
    `programs: ${created} created (${PROGRAMS.length - created} already existed); no courses seeded`,
  ];
}

async function main() {
  const prisma = new PrismaClient();
  try {
    for (const line of await seedContent(prisma)) console.warn(line);
    for (const line of await seedCatalog(prisma)) console.warn(line);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
