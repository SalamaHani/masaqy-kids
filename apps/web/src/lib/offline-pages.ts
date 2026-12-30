import type { CmsPage, CmsSection, Localized, PageKey } from '@masaqy/contracts';

type OfflineSection = Pick<CmsSection, 'key' | 'type' | 'content'>;

const l = (ar: string, en: string): Localized => ({ ar, en });

function hero(
  key: string,
  heading: Localized,
  body: Localized,
  primary?: { label: Localized; href: string },
  secondary?: { label: Localized; href: string },
): OfflineSection {
  return { key, type: 'HERO', content: { heading, body, primary, secondary } };
}

function text(key: string, heading: Localized, body: Localized): OfflineSection {
  return { key, type: 'TEXT', content: { heading, body } };
}

function cards(
  key: string,
  heading: Localized,
  items: { title: Localized; body: Localized }[],
  intro?: Localized,
): OfflineSection {
  return { key, type: 'CARDS', content: { heading, items, intro } };
}

function cta(
  key: string,
  heading: Localized,
  body: Localized,
  label: Localized,
  href: string,
): OfflineSection {
  return { key, type: 'CTA', content: { heading, body, link: { label, href } } };
}

function page(
  key: PageKey,
  title: Localized,
  description: Localized,
  sections: OfflineSection[],
): CmsPage {
  return {
    key,
    title,
    description,
    published: true,
    updatedAt: new Date().toISOString(),
    sections: sections.map((section, position) => ({
      ...section,
      id: `offline-${key}-${section.key}`,
      position,
      visible: true,
    })),
  };
}

const pages: Partial<Record<PageKey, CmsPage>> = {
  home: page(
    'home',
    l('مساقي كيدز | أكاديمية مبتكري المستقبل', 'MASAQY Kids | Future Innovators Academy'),
    l(
      'أكاديمية للأطفال من 4 إلى 16 سنة: برامج ودورات في الذكاء الاصطناعي والروبوتات والبرمجة، ومركز تعلم ذكي تفاعلي.',
      'An academy for children aged 4 to 16: programs and courses in AI, robotics and coding, plus an interactive Smart Learning Center.',
    ),
    [
      hero(
        'hero',
        l('نصنع مبتكري المستقبل', "Raising tomorrow's innovators"),
        l(
          'يكتشف طفلك قدراته ويطوّر مهارات المستقبل بالتجربة والممارسة والابتكار، من الفكرة الأولى حتى المشروع الكامل.',
          'Your child discovers their talents and builds future skills by experimenting, practicing and inventing, from the first idea to a finished project.',
        ),
        { label: l('اكتشف برامجنا', 'Explore our programs'), href: '/programs' },
        { label: l('سجّل طفلك', 'Register your child'), href: '/register' },
      ),
      cards('stats', l('مساقي كيدز بالأرقام', 'MASAQY Kids in numbers'), [
        { title: l('17', '17'), body: l('مدرسة تخصصية', 'specialized schools') },
        {
          title: l('4', '4'),
          body: l('مراحل تعلّم تكبر مع العمر', 'learning stages that grow with age'),
        },
        {
          title: l('6–16', '6–16'),
          body: l('سنة للمسارات التقنية', 'years old, on the tech tracks'),
        },
      ]),
      cards('about', l('ما الذي يميز مساقي كيدز؟', 'What makes MASAQY Kids different?'), [
        {
          title: l('التعلم بالتجربة', 'Learning by doing'),
          body: l(
            'يتعلم الطفل بتنفيذ الأنشطة والمشاريع، لا بالحفظ.',
            'Children learn by building activities and projects, not by memorizing.',
          ),
        },
        {
          title: l('مهارات المستقبل', 'Future skills'),
          body: l(
            'التفكير المنطقي والإبداع وحل المشكلات والعمل الجماعي.',
            'Logical thinking, creativity, problem solving and teamwork.',
          ),
        },
        {
          title: l('رحلة متكاملة', 'A complete journey'),
          body: l(
            'من اكتشاف المعرفة إلى التفاعل والتجربة ثم بناء الابتكارات.',
            'From discovering knowledge, to interacting and experimenting, to building inventions.',
          ),
        },
      ]),
      cards(
        'journey',
        l('من الفكرة إلى أول نموذج', 'From an idea to a first model'),
        [
          {
            title: l('يرسم فكرته', 'Sketches the idea'),
            body: l(
              'يبدأ من مشكلة يلاحظها حوله ويرسم حلًا لها.',
              'Starts from a problem around them and sketches a fix.',
            ),
          },
          {
            title: l('يبني نموذجًا بيديه', 'Builds a model by hand'),
            body: l(
              'يجمع القطع والأوامر ويصنع نموذجه الأول.',
              'Puts parts and commands together into a first model.',
            ),
          },
          {
            title: l('يختبر ويطوّر', 'Tests and improves'),
            body: l(
              'يجرّب النموذج ويلاحظ ما ينجح وما يحتاج تعديلًا.',
              'Tries the model and sees what works and what to change.',
            ),
          },
          {
            title: l('يشرح كيف يعمل', 'Explains how it works'),
            body: l(
              'يعرض مشروعه ويشرح فكرته أمام زملائه وأسرته.',
              'Presents the project to classmates and family.',
            ),
          },
        ],
        l(
          'يرسم الطالب فكرته، ويبني نموذجًا بيديه، ثم يختبر ما صنعه ويشرح كيف يعمل.',
          'Students sketch their idea, build a model with their own hands, then test it and explain how it works.',
        ),
      ),
      cards('fields', l('مجالاتنا التعليمية', 'Our learning fields'), [
        { title: l('الذكاء الاصطناعي', 'Artificial intelligence'), body: l('', '') },
        { title: l('الروبوتات', 'Robotics'), body: l('', '') },
        { title: l('البرمجة', 'Coding'), body: l('', '') },
        { title: l('الهندسة والاختراع', 'Engineering and invention'), body: l('', '') },
        { title: l('العلوم والتجارب', 'Science and experiments'), body: l('', '') },
        { title: l('صناعة الألعاب', 'Game making'), body: l('', '') },
        { title: l('ريادة الأعمال', 'Entrepreneurship'), body: l('', '') },
        { title: l('التقنيات المستقبلية', 'Future technologies'), body: l('', '') },
      ]),
      cards('age-groups', l('برامج حسب عمر طفلك', "Programs for your child's age"), [
        {
          title: l('من 4 إلى 6 سنوات', 'Ages 4 to 6'),
          body: l(
            'اكتشاف الألوان والأشكال والقصص والتفكير بالتجربة.',
            'Colors, shapes, stories and learning by playing.',
          ),
        },
        {
          title: l('من 7 إلى 9 سنوات', 'Ages 7 to 9'),
          body: l(
            'أساسيات البرمجة المرئية والتجارب العلمية الأولى.',
            'Visual coding basics and first science experiments.',
          ),
        },
        {
          title: l('من 10 إلى 12 سنة', 'Ages 10 to 12'),
          body: l(
            'الروبوتات وصناعة الألعاب والمشاريع الصغيرة.',
            'Robotics, game making and small projects.',
          ),
        },
        {
          title: l('من 13 إلى 16 سنة', 'Ages 13 to 16'),
          body: l(
            'الذكاء الاصطناعي وريادة الأعمال والمشاريع الكاملة.',
            'AI, entrepreneurship and complete projects.',
          ),
        },
      ]),
      cta(
        'english',
        l('الإنجليزية في الحياة اليومية', 'English for everyday life'),
        l(
          'للأعمار من 7 إلى 14 سنة: محادثة مع معلم أجنبي، ومهام تفاعلية في منصة Pearson Connectivity، ونشاط حقيقي خارج الفصل كل أسبوع، في مجموعات صغيرة من 5 إلى 7 طلاب.',
          'For ages 7 to 14: conversation with a native-speaking teacher, interactive tasks on Pearson Connectivity, and a real-life outing every week, in small groups of 5 to 7.',
        ),
        l('اسأل عن البرنامج', 'Ask about the program'),
        '/contact#form',
      ),
      cta(
        'smart-center',
        l('مركز التعلم الذكي', 'Smart Learning Center'),
        l(
          'تطبيقات تعليمية تعمل داخل المنصة: التلوين الرقمي، ألعاب الذاكرة، الألوان والأشكال، متاهات البرمجة، القصص التفاعلية ومختبر العلوم.',
          'Learning apps that run inside the platform: digital coloring, memory games, colors and shapes, coding mazes, interactive stories and a science lab.',
        ),
        l('ادخل مركز التعلم الذكي', 'Enter the Smart Learning Center'),
        '/smart-center',
      ),
      cta(
        'schools',
        l('للمدارس والحضانات', 'For schools and nurseries'),
        l(
          'نقدم برامجنا داخل المدارس والحضانات بشراكات مرنة تناسب كل جهة.',
          'We bring our programs into schools and nurseries through flexible partnerships.',
        ),
        l('اطلب شراكة', 'Request a partnership'),
        '/schools#form',
      ),
    ],
  ),
  about: page(
    'about',
    l('من نحن', 'About us'),
    l(
      'رؤية مساقي كيدز ورسالتها ومنهجيتها في تعليم الأطفال.',
      "MASAQY Kids' vision, mission and teaching approach.",
    ),
    [
      text(
        'intro',
        l('نبذة عن مساقي كيدز', 'About MASAQY Kids'),
        l(
          'مساقي كيدز أكاديمية تساعد الأطفال من 4 إلى 16 سنة على اكتشاف قدراتهم وتطوير مهارات المستقبل من خلال التعلم بالتجربة والممارسة والابتكار.',
          'MASAQY Kids is an academy that helps children aged 4 to 16 discover their talents and build future skills through hands-on learning, practice and invention.',
        ),
      ),
      text(
        'vision',
        l('رؤيتنا', 'Our vision'),
        l(
          'بيئة رقمية وتعليمية تصنع جيلًا من المبتكرين القادرين على بناء المستقبل.',
          'A digital learning environment that raises a generation of innovators ready to build the future.',
        ),
      ),
      text(
        'mission',
        l('رسالتنا', 'Our mission'),
        l(
          'تقديم رحلة تعليمية متكاملة تبدأ باكتشاف المعرفة، ثم التفاعل والتجربة، ثم بناء المشاريع والابتكارات.',
          'To offer a complete learning journey: discovering knowledge, then interacting and experimenting, then building projects and inventions.',
        ),
      ),
      cards('methodology', l('منهجية التعليم', 'How we teach'), [
        {
          title: l('نكتشف', 'Discover'),
          body: l('أنشطة قصيرة تفتح فضول الطفل.', 'Short activities that spark curiosity.'),
        },
        {
          title: l('نجرّب', 'Experiment'),
          body: l(
            'تطبيقات ومختبرات تفاعلية يتعلم فيها بالتجربة.',
            'Interactive apps and labs to learn by trying.',
          ),
        },
        {
          title: l('نبتكر', 'Invent'),
          body: l(
            'مشروع يبنيه الطفل ويعرضه بثقة.',
            'A project the child builds and presents with confidence.',
          ),
        },
      ]),
      cards('fields', l('المجالات والتخصصات', 'Fields and specialties'), [
        { title: l('الذكاء الاصطناعي', 'Artificial intelligence'), body: l('', '') },
        { title: l('الروبوتات', 'Robotics'), body: l('', '') },
        { title: l('البرمجة', 'Coding'), body: l('', '') },
        { title: l('الهندسة والاختراع', 'Engineering and invention'), body: l('', '') },
        { title: l('العلوم والتجارب', 'Science and experiments'), body: l('', '') },
        { title: l('صناعة الألعاب', 'Game making'), body: l('', '') },
        { title: l('ريادة الأعمال', 'Entrepreneurship'), body: l('', '') },
        { title: l('التقنيات المستقبلية', 'Future technologies'), body: l('', '') },
      ]),
    ],
  ),
  schools: page(
    'schools',
    l('المدارس والحضانات', 'Schools and nurseries'),
    l(
      'شراكات تعليمية مع المدارس والحضانات لتقديم برامج مساقي كيدز.',
      'Learning partnerships that bring MASAQY Kids programs to schools and nurseries.',
    ),
    [
      hero(
        'intro',
        l('شراكات تعليمية مع المدارس والحضانات', 'Learning partnerships for schools and nurseries'),
        l(
          'نصمم مع كل جهة برنامجًا يناسب أعمار الأطفال وجدول المدرسة وأهدافها.',
          "With each school we design a program that fits the children's ages, the timetable and the school's goals.",
        ),
        { label: l('اطلب شراكة', 'Request a partnership'), href: '/schools#form' },
      ),
      cards('services', l('ماذا نقدم؟', 'What we offer'), [
        {
          title: l('برامج داخل المدرسة', 'In-school programs'),
          body: l(
            'دورات أسبوعية في الروبوتات والبرمجة والعلوم.',
            'Weekly courses in robotics, coding and science.',
          ),
        },
        {
          title: l('ورش عمل وفعاليات', 'Workshops and events'),
          body: l(
            'أيام ابتكار ومعارض لمشاريع الطلاب.',
            'Innovation days and student project fairs.',
          ),
        },
        {
          title: l('مركز التعلم الذكي', 'Smart Learning Center'),
          body: l(
            'وصول الطلاب إلى التطبيقات التعليمية التفاعلية.',
            'Student access to the interactive learning apps.',
          ),
        },
      ]),
      cards('process', l('كيف نبدأ؟', 'How it works'), [
        {
          title: l('أرسل الطلب', 'Send the request'),
          body: l('املأ النموذج أدناه.', 'Fill in the form below.'),
        },
        {
          title: l('نتواصل معك', 'We get in touch'),
          body: l('نحدد الأعمار والأهداف والجدول.', 'We agree on ages, goals and schedule.'),
        },
        {
          title: l('نبدأ البرنامج', 'We start'),
          body: l(
            'مدربونا يقدمون البرنامج ويتابعون تقدم الأطفال.',
            "Our trainers run the program and follow the children's progress.",
          ),
        },
      ]),
    ],
  ),
  'smart-center': page(
    'smart-center',
    l('مركز التعلم الذكي', 'Smart Learning Center'),
    l(
      'تطبيقات وألعاب تعليمية تفاعلية للأطفال داخل منصة مساقي كيدز.',
      'Interactive learning apps and games for children inside MASAQY Kids.',
    ),
    [
      hero(
        'intro',
        l('تعلّم بالتفاعل', 'Learn by interacting'),
        l(
          'تطبيقات تعليمية آمنة تعمل مباشرة داخل المنصة، مصنفة حسب العمر والمهارة.',
          'Safe learning apps that run right inside the platform, sorted by age and skill.',
        ),
      ),
    ],
  ),
  contact: page(
    'contact',
    l('تواصل معنا', 'Contact us'),
    l('تواصل مع فريق مساقي كيدز.', 'Get in touch with the MASAQY Kids team.'),
    [
      text(
        'intro',
        l('يسعدنا تواصلك', "We'd love to hear from you"),
        l(
          'اكتب رسالتك واختر نوع الاستفسار، وسيرد عليك فريقنا في أقرب وقت.',
          'Write your message and choose the topic. Our team will reply as soon as possible.',
        ),
      ),
    ],
  ),
};

export function getOfflineCmsPage(key: PageKey): CmsPage | null {
  return pages[key] ?? null;
}
