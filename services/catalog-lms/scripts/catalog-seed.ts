/**
 * The 17 schools from the client brochure (Masaqy_Kids_Profile_Complet_38.pdf, pages 4–20).
 * Arabic text follows the brochure; English is our translation. Every school covers ages 6–16
 * in four stages (brochure p.34). Courses are NOT seeded: prices and schedules must come from the academy.
 */
import type { Interest } from '@masaqy/contracts';

type L = { ar: string; en: string };
const l = (ar: string, en: string): L => ({ ar, en });

const STAGES = [
  { title: l('المستكشف', 'Explorer'), ageMin: 6, ageMax: 8 },
  { title: l('البنّاء', 'Builder'), ageMin: 9, ageMax: 11 },
  { title: l('المهندس', 'Engineer'), ageMin: 12, ageMax: 14 },
  { title: l('المبتكر', 'Innovator'), ageMin: 15, ageMax: 16 },
];

export interface SeedProgram {
  slug: string;
  field: Interest;
  name: L;
  summary: L;
  stages: [L, L, L, L];
  projects: L[];
  tools: string[];
  featured?: boolean;
}

export const PROGRAMS: SeedProgram[] = [
  {
    slug: 'ai-school',
    field: 'AI',
    featured: true,
    name: l('مدرسة الذكاء الاصطناعي', 'AI School'),
    summary: l(
      'المدخل الرئيس إلى التفكير الذكي؛ يتدرّج الطالب من فهم كيف تتعلّم الآلة إلى بناء مساعد رقمي وتطبيق يستخدم الذكاء الاصطناعي في حل مشكلة واقعية.',
      'The main door to intelligent thinking: students move from understanding how machines learn to building a digital assistant and an app that uses AI to solve a real problem.',
    ),
    stages: [
      l(
        'يتعرّف على الصور والأصوات ويصمم قصة تفاعلية باستخدام البرمجة البصرية.',
        'Explores images and sounds and designs an interactive story with visual coding.',
      ),
      l(
        'ينشئ روبوت محادثة بسيطًا ومساعدًا دراسيًا باستخدام أدوات منخفضة البرمجة.',
        'Builds a simple chatbot and a study helper with low-code tools.',
      ),
      l(
        'يستخدم Python ومبادئ هندسة الأوامر وتحليل البيانات لبناء حل ذكي.',
        'Uses Python, prompt engineering and data analysis to build a smart solution.',
      ),
      l(
        'يطور نموذجًا أوليًا لتطبيق أو وكيل ذكاء اصطناعي ويعرض قيمته للمستخدم.',
        'Develops a prototype app or AI agent and presents its value to users.',
      ),
    ],
    projects: [
      l('مساعد دراسي ذكي', 'Smart study assistant'),
      l('روبوت محادثة للمكتبة', 'Library chatbot'),
      l('تطبيق لتنظيم الواجبات', 'Homework organizer app'),
    ],
    tools: ['Scratch', 'Teachable Machine', 'MIT App Inventor', 'Python', 'Google AI Studio'],
  },
  {
    slug: 'smart-robotics-school',
    field: 'ROBOTICS',
    featured: true,
    name: l('مدرسة الروبوتات الذكية', 'Smart Robotics School'),
    summary: l(
      'تجمع بين البرمجة والميكانيكا والإلكترونيات لبناء روبوت يستشعر بيئته ويتفاعل معها، بدل الاكتفاء بتجميع القطع الجاهزة.',
      'Combines coding, mechanics and electronics to build a robot that senses and reacts to its surroundings, beyond assembling ready-made kits.',
    ),
    stages: [
      l(
        'يبرمج روبوتًا تعليميًا ليتحرك ويتبع مسارًا بسيطًا.',
        'Programs a learning robot to move and follow a simple path.',
      ),
      l(
        'يربط الحساسات والمحركات بالمتحكمات ويبني روبوتًا يؤدي مهمة محددة.',
        'Connects sensors and motors to controllers and builds a robot for a specific task.',
      ),
      l(
        'يدمج الرؤية الحاسوبية والتحكم الذكي في مهام الحركة والتقاط الأجسام.',
        'Adds computer vision and smart control for moving and picking up objects.',
      ),
      l(
        'يطور نموذج روبوت متكامل يجمع الاستشعار واتخاذ القرار والتفاعل.',
        'Develops a complete robot combining sensing, decision-making and interaction.',
      ),
    ],
    projects: [
      l('روبوت يتجنب العوائق', 'Obstacle-avoiding robot'),
      l('روبوت ينقل جسمًا صغيرًا', 'Robot that carries a small object'),
      l('روبوت يقيس حرارة المكان ورطوبته', 'Robot that measures temperature and humidity'),
    ],
    tools: ['LEGO', 'mBot', 'Arduino'],
  },
  {
    slug: 'young-inventors-lab',
    field: 'ENGINEERING',
    featured: true,
    name: l('مدرسة الاختراع والهندسة', 'Young Inventors Lab'),
    summary: l(
      'تنمّي عقلية المخترع: ملاحظة مشكلة يومية، وتصميم حل عملي، ثم تصنيع نموذج أولي وتجربته وتعديله.',
      "Grows an inventor's mindset: spot an everyday problem, design a practical fix, then build, test and improve a prototype.",
    ),
    stages: [
      l(
        'ينشئ مجسمًا أو لعبة هندسية ويتعلم الأشكال والقياس والسلامة.',
        'Builds a model or engineering game and learns shapes, measuring and safety.',
      ),
      l(
        'يصمم منتجًا بسيطًا باستخدام النمذجة والطباعة ثلاثية الأبعاد.',
        'Designs a simple product with 3D modeling and printing.',
      ),
      l(
        'يربط المجسمات بالحساسات والدوائر لتطوير منتج ذكي.',
        'Connects models to sensors and circuits to make a smart product.',
      ),
      l(
        'يبني نموذج منتج قابلًا للعرض مع وصف الاحتياج والتكلفة وأثر الاستخدام.',
        'Builds a presentable product prototype with its need, cost and impact.',
      ),
    ],
    projects: [
      l('منظم مكتب مبتكر', 'Inventive desk organizer'),
      l('صندوق أمان ذكي', 'Smart safe box'),
      l('نموذج نظام ري تلقائي', 'Automatic irrigation model'),
    ],
    tools: ['Tinkercad', 'Fusion 360', 'Arduino', 'ESP32'],
  },
  {
    slug: 'drone-engineering-school',
    field: 'FUTURE_TECH',
    name: l('مدرسة هندسة الطائرات دون طيار', 'Drone Engineering School'),
    summary: l(
      'تعليم مبادئ الطيران والبرمجة والتحكم والملاحة عبر محاكاة ونماذج تعليمية مناسبة للعمر، تمهيدًا لفهم الأنظمة الجوية الذكية.',
      'Flight, coding, control and navigation through age-appropriate simulators and training models, as a first step into smart aerial systems.',
    ),
    stages: [
      l(
        'يتعرف على أجزاء الطائرة والاتزان ويتعلم ضمن محاكاة آمنة.',
        'Learns the parts of a drone and balance in a safe simulator.',
      ),
      l(
        'يجمع نموذجًا تدريبيًا ويبرمج مسارات وحركات أساسية بإشراف مختص.',
        'Assembles a training model and programs basic routes, supervised by a specialist.',
      ),
      l(
        'يتعامل مع بيانات التصوير والحساسات والخرائط والرؤية الحاسوبية.',
        'Works with imaging data, sensors, maps and computer vision.',
      ),
      l(
        'يطور سيناريو ملاحة ذكية ضمن محاكاة أو بيئة معتمدة وتحت إشراف.',
        'Develops a smart navigation scenario in a simulator or approved setting, supervised.',
      ),
    ],
    projects: [
      l('محاكاة رحلة ذاتية', 'Autonomous flight simulation'),
      l('نموذج مراقبة زراعية', 'Farm monitoring model'),
      l('محاكاة مهمة بحث وإنقاذ', 'Search-and-rescue simulation'),
    ],
    tools: ['Scratch', 'Arduino', 'Python', 'OpenCV'],
  },
  {
    slug: 'cyber-security-school',
    field: 'FUTURE_TECH',
    name: l('مدرسة الأمن السيبراني', 'Cyber Security School'),
    summary: l(
      'تبني الوعي الرقمي وحماية الخصوصية، وتنتقل تدريجيًا إلى مبادئ الشبكات واكتشاف المخاطر في مختبرات تدريبية مصرّح بها.',
      'Builds digital awareness and privacy protection, then moves step by step to networking basics and spotting risks in authorized training labs.',
    ),
    stages: [
      l(
        'يميز كلمات المرور الآمنة والروابط المضللة ووسائل الحماية.',
        'Tells safe passwords from weak ones, and spots misleading links.',
      ),
      l(
        'يتعلم حماية الحسابات والأجهزة ويفهم أساسيات الشبكات.',
        'Learns to protect accounts and devices, and the basics of networks.',
      ),
      l(
        'يحلل سيناريوهات أمنية في بيئة افتراضية معزولة دون استهداف أنظمة حقيقية.',
        'Analyzes security scenarios in an isolated virtual lab, never real systems.',
      ),
      l(
        'يصمم خطة دفاع رقمية ويعرض نتائج اختبار مشروع تعليمي مصرّح به.',
        'Designs a digital defense plan and presents results from an authorized learning project.',
      ),
    ],
    projects: [
      l('دليل أمان للأسرة', 'Family safety guide'),
      l('لعبة توعية عن الاحتيال', 'Anti-fraud awareness game'),
      l('مختبر كشف رسالة تصيد افتراضية', 'Virtual phishing-detection lab'),
    ],
    tools: [],
  },
  {
    slug: 'game-development-xr-school',
    field: 'GAMES',
    featured: true,
    name: l('مدرسة تطوير الألعاب والواقع الافتراضي', 'Game Development & XR School'),
    summary: l(
      'يبدأ الطالب لاعبًا محبًا للتقنية، ثم يصبح مصممًا لقصة وشخصيات وقواعد لعبة وعالم ثلاثي الأبعاد أو تجربة واقع افتراضي.',
      'Students start as tech-loving players and become designers of a story, characters, game rules and a 3D world or VR experience.',
    ),
    stages: [
      l(
        'يطور لعبة بسيطة وقصة تفاعلية بالبرمجة البصرية.',
        'Makes a simple game and interactive story with visual coding.',
      ),
      l(
        'يبني لعبة ثلاثية الأبعاد على Roblox ويتعرف على منطق الأحداث.',
        'Builds a 3D game in Roblox and learns event logic.',
      ),
      l(
        'يستخدم Unity وC# لتصميم تجربة تفاعلية مهيأة للواقع الافتراضي.',
        'Uses Unity and C# to design an interactive experience ready for VR.',
      ),
      l(
        'ينشئ نموذج لعبة أو تجربة واقع ممتد ويعرض مراحل تطويرها.',
        'Creates a game or XR prototype and presents how it was developed.',
      ),
    ],
    projects: [
      l('لعبة تعليمية', 'Educational game'),
      l('متحف افتراضي', 'Virtual museum'),
      l('تجربة واقع معزز لدرس مدرسي', 'AR experience for a school lesson'),
    ],
    tools: ['Scratch', 'Roblox Studio', 'Unity', 'Blender', 'Meta Quest'],
  },
  {
    slug: 'space-ai-school',
    field: 'SCIENCE',
    featured: true,
    name: l('مدرسة الفضاء والذكاء الاصطناعي', 'Space & AI School'),
    summary: l(
      'تمزج علوم الفضاء بالبرمجة والنمذجة والتحليل؛ ليفهم الطالب مهمة القمر الصناعي والروبوت الاستكشافي وقيمة البيانات الفضائية.',
      'Blends space science with coding, modeling and analysis, so students understand satellite missions, exploration robots and the value of space data.',
    ),
    stages: [
      l(
        'يستكشف النظام الشمسي ويصمم مجسمًا مبسطًا للقمر الصناعي.',
        'Explores the solar system and builds a simple satellite model.',
      ),
      l(
        'يبرمج نموذجًا لمحاكاة الاستكشاف والاتصال والقياس.',
        'Programs a model that simulates exploration, communication and measurement.',
      ),
      l(
        'يحلل صورًا وبيانات افتراضية لسيناريوهات علمية فضائية.',
        'Analyzes images and simulated data from space science scenarios.',
      ),
      l(
        'يطور نموذج مهمة متكاملة ويعرض قرارًا ذكيًا مبنيًا على بيانات.',
        'Develops a full mission model and presents a data-based decision.',
      ),
    ],
    projects: [
      l('نموذج قمر صناعي', 'Satellite model'),
      l('روبوت استكشاف مصغر', 'Mini exploration rover'),
      l('محاكاة مهمة فضائية', 'Space mission simulation'),
    ],
    tools: ['Scratch', 'Tinkercad', 'Arduino', 'Python', 'Blender'],
  },
  {
    slug: 'electronics-engineering-school',
    field: 'ENGINEERING',
    name: l('مدرسة الهندسة الإلكترونية', 'Electronics Engineering School'),
    summary: l(
      'تعلّم كيف تصبح الإشارات والدوائر والمتحكمات أجهزة نافعة؛ بدءًا من الإضاءة والحساسات وصولًا إلى المنتجات المتصلة.',
      'How signals, circuits and controllers become useful devices: from lights and sensors to connected products.',
    ),
    stages: [
      l(
        'يبني دائرة إضاءة آمنة ويفهم وظيفة الحساس والمفتاح.',
        'Builds a safe lighting circuit and learns what sensors and switches do.',
      ),
      l(
        'يبرمج متحكمًا دقيقًا لقراءة الحرارة والحركة والمسافة.',
        'Programs a microcontroller to read temperature, motion and distance.',
      ),
      l(
        'يربط الأجهزة بواجهة رقمية ويتعلم مبادئ إنترنت الأشياء.',
        'Connects devices to a digital interface and learns IoT basics.',
      ),
      l(
        'يطور نظامًا إلكترونيًا متكاملًا مع اختبار الاستقرار والدقة.',
        'Develops a complete electronic system and tests its stability and accuracy.',
      ),
    ],
    projects: [
      l('إنذار منزلي مصغر', 'Mini home alarm'),
      l('حساس قياس الماء', 'Water-level sensor'),
      l('نظام إضاءة ذكي', 'Smart lighting system'),
    ],
    tools: [],
  },
  {
    slug: 'smart-vehicles-school',
    field: 'ROBOTICS',
    name: l('مدرسة هندسة السيارات الذكية', 'Smart Autonomous Vehicles School'),
    summary: l(
      'من مركبة تتبع خطًا إلى نموذج يفهم المسار والعوائق؛ يطبق الطالب مبادئ الاستشعار والتحكم والرؤية الحاسوبية في مضمار تدريبي.',
      'From a line-following car to a model that understands the road and obstacles: sensing, control and computer vision on a training track.',
    ),
    stages: [
      l(
        'يصمم مركبة LEGO أو mBot تتبع خطًا وتتجنب عائقًا.',
        'Builds a LEGO or mBot vehicle that follows a line and avoids an obstacle.',
      ),
      l(
        'يبني مركبة باستخدام Arduino والحساسات ويتحكم بها لاسلكيًا.',
        'Builds an Arduino vehicle with sensors and drives it wirelessly.',
      ),
      l(
        'يجرب التعرف على العلامات والمسارات بكاميرا وبرمجيات رؤية حاسوبية.',
        'Recognizes signs and lanes with a camera and computer vision.',
      ),
      l(
        'يطور نموذج قيادة ذاتية مصغرًا ويختبره على مضمار آمن.',
        'Develops a mini self-driving model and tests it on a safe track.',
      ),
    ],
    projects: [
      l('سيارة تتجنب العوائق', 'Obstacle-avoiding car'),
      l('نظام ركن ذكي مصغر', 'Mini smart parking'),
      l('مركبة تقرأ إشارات المرور', 'Car that reads traffic signs'),
    ],
    tools: ['LEGO SPIKE', 'mBot', 'Arduino', 'Python', 'OpenCV', 'LiDAR', 'ROS2'],
  },
  {
    slug: 'professional-coding-school',
    field: 'CODING',
    featured: true,
    name: l('مدرسة البرمجة الاحترافية', 'Professional Coding School'),
    summary: l(
      'تؤسس لمهارات كتابة الشيفرة وفهم الخوارزميات ثم تطوير برمجيات حقيقية، بصورة متدرجة من البرمجة المرئية إلى التطبيقات المتقدمة.',
      'Builds real coding and algorithm skills, then real software, step by step from visual coding to advanced applications.',
    ),
    stages: [
      l(
        'يتعلم الأوامر والتكرار والشروط عبر ألعاب البرمجة.',
        'Learns commands, loops and conditions through coding games.',
      ),
      l(
        'يكتب برامج Python صغيرة لحل مسائل حياتية.',
        'Writes small Python programs that solve everyday problems.',
      ),
      l(
        'يبني واجهة ويب بسيطة ويتعامل مع البيانات وقواعدها.',
        'Builds a simple web interface and works with data and databases.',
      ),
      l(
        'يطور مشروعًا برمجيًا متكاملًا مستخدمًا الاختبار وإدارة الإصدارات.',
        'Develops a complete software project with testing and version control.',
      ),
    ],
    projects: [
      l('لعبة أسئلة وأجوبة', 'Quiz game'),
      l('منظم مهام', 'Task organizer'),
      l('نظام مكتبة مدرسية مبسط', 'Simple school library system'),
    ],
    tools: ['Scratch', 'Code.org', 'Python', 'HTML/CSS', 'JavaScript', 'GitHub'],
  },
  {
    slug: 'smart-apps-school',
    field: 'CODING',
    name: l('مدرسة تطوير التطبيقات الذكية', 'Smart App Development School'),
    summary: l(
      'تعلّم الطالب كيف يتحول احتياج المستخدم إلى تطبيق هاتف: دراسة الفكرة، وتصميم الواجهات، وبرمجة الوظائف، وتجربة الاستخدام.',
      "How a user's need becomes a phone app: studying the idea, designing screens, programming features and testing with users.",
    ),
    stages: [
      l(
        'يصمم شاشات تطبيق وقصة استخدام دون كتابة كود معقد.',
        'Designs app screens and a user story without complex code.',
      ),
      l(
        'يبني تطبيقًا أوليًا باستخدام أدوات تطوير مرئية.',
        'Builds a first app with visual development tools.',
      ),
      l(
        'يطور وظائف وربطًا للبيانات ويضيف خاصية ذكية مناسبة.',
        'Develops features, connects data and adds a fitting smart feature.',
      ),
      l(
        'يختبر التطبيق على أجهزة مختلفة ويهيئ نسخة أولية للعرض.',
        'Tests the app on different devices and prepares a demo version.',
      ),
    ],
    projects: [
      l('تطبيق للمدرسة', 'School app'),
      l('تطبيق لتنظيم الواجبات', 'Homework organizer app'),
      l('تطبيق دليل سياحي', 'Tourist guide app'),
    ],
    tools: [],
  },
  {
    slug: 'young-entrepreneurs-school',
    field: 'ENTREPRENEURSHIP',
    name: l('مدرسة ريادة الأعمال التقنية', 'Young Entrepreneurs School'),
    summary: l(
      'تربط الابتكار بقيمة اجتماعية أو اقتصادية؛ ليفهم الطالب العميل والسوق والتسويق وتكاليف الحل وطريقة تقديم المشروع للممولين.',
      'Links innovation to social or economic value: customers, markets, marketing, costs, and pitching a project to funders.',
    ),
    stages: [
      l(
        'يدير نشاط بيع تعليميًا ويجرب فكرة منتج بسيط.',
        'Runs a learning sale and tests a simple product idea.',
      ),
      l(
        'يصمم هوية لمشروع صغير ويحسب التكاليف والإيرادات.',
        'Designs a brand for a small project and calculates costs and revenue.',
      ),
      l(
        'يعد نموذج عمل ويختبر منتجًا أوليًا مع مستخدمين.',
        'Prepares a business model and tests a prototype with users.',
      ),
      l(
        'يبني عرضًا استثماريًا أوليًا ويقدم مشروعًا تقنيًا أمام لجنة.',
        'Builds a first investment pitch and presents a tech project to a panel.',
      ),
    ],
    projects: [
      l('متجر إلكتروني مصغر', 'Mini online store'),
      l('علامة تجارية لمشروع', 'Brand for a project'),
      l('عرض فكرة تطبيق مبتكر', 'Pitch for an innovative app'),
    ],
    tools: ['Business Model Canvas', 'Figma', 'Canva'],
  },
  {
    slug: 'smart-medicine-school',
    field: 'SCIENCE',
    name: l('مدرسة الطب والعلوم الذكية', 'Smart Medicine & Biotechnology School'),
    summary: l(
      'تعرّف الطلاب إلى العلوم الحيوية والتقنيات الصحية من منظور تعليمي آمن، وتستخدم أدوات القياس والمحاكاة لفهم البيانات الطبية.',
      'Introduces life sciences and health technology in a safe learning setting, using measurement and simulation tools to understand medical data.',
    ),
    stages: [
      l(
        'يتعرف على أعضاء الجسم ووظائفها باستخدام محاكاة تعليمية.',
        'Learns body organs and their functions with a learning simulator.',
      ),
      l(
        'يجمع بيانات من مجسات آمنة ويصمم نموذج مراقبة مبسطًا.',
        'Collects data from safe sensors and designs a simple monitoring model.',
      ),
      l(
        'يحلل مجموعات بيانات تعليمية وصورًا اصطناعية للتعلّم.',
        'Analyzes learning datasets and synthetic images.',
      ),
      l(
        'يبني نموذج جهاز أو تطبيق توعوي ويعرض حدوده العلمية بوضوح.',
        'Builds a device or awareness app prototype and clearly explains its scientific limits.',
      ),
    ],
    projects: [
      l('تطبيق توعوي صحي', 'Health awareness app'),
      l('جهاز قياس تعليمي', 'Learning measurement device'),
      l('نظام متابعة مؤشر حيوي تجريبي', 'Experimental vital-sign tracker'),
    ],
    tools: ['BioDigital Human', 'Micro:bit', 'Arduino', 'Python', 'Google Colab'],
  },
  {
    slug: 'smart-cities-school',
    field: 'FUTURE_TECH',
    name: l('مدرسة المدن الذكية', 'Smart Cities School'),
    summary: l(
      'تجمع بين هندسة الخدمات والطاقة والبيانات والتصميم الحضري، عبر مدينة مصغرة تتعاون أنظمتها لتحسين الكفاءة وجودة الحياة.',
      'Combines service engineering, energy, data and urban design through a mini city whose systems work together to improve efficiency and quality of life.',
    ),
    stages: [
      l(
        'يبني نموذج حي أو شارع ذكي ويكتشف خدمات المدينة.',
        'Builds a smart street or neighborhood model and discovers city services.',
      ),
      l(
        'يربط الإضاءة والمرور والحساسات في نموذج مصغر.',
        'Connects lighting, traffic and sensors in a mini model.',
      ),
      l(
        'يتعلم تحليل بيانات استهلاك الطاقة والحركة والبيئة.',
        'Learns to analyze energy, traffic and environment data.',
      ),
      l(
        'يطور لوحة إدارة لمدينة مصغرة ويربط المكونات الذكية.',
        'Develops a dashboard for a mini city and connects its smart parts.',
      ),
    ],
    projects: [
      l('موقف سيارات ذكي', 'Smart parking lot'),
      l('نظام ري للحدائق', 'Park irrigation system'),
      l('منظومة إنارة تستجيب للحركة', 'Motion-responsive street lighting'),
    ],
    tools: [],
  },
  {
    slug: 'xr-lab',
    field: 'GAMES',
    name: l('مدرسة الواقع الممتد', 'XR Lab'),
    summary: l(
      'مسار متخصّص في الواقع الافتراضي والمعزز والمختلط؛ ينقل الطالب من بناء مشهد ثلاثي الأبعاد إلى تجربة تعليمية غامرة.',
      'A specialized track in virtual, augmented and mixed reality: from building a 3D scene to an immersive learning experience.',
    ),
    stages: [
      l(
        'يستكشف مشاهد ثلاثية الأبعاد وينشئ قصة افتراضية بسيطة.',
        'Explores 3D scenes and creates a simple virtual story.',
      ),
      l(
        'يصمم متحفًا رقميًا أو درسًا تفاعليًا بتقنيات AR وVR.',
        'Designs a digital museum or interactive lesson with AR and VR.',
      ),
      l(
        'يستخدم Unity لتطوير تفاعل أكثر عمقًا داخل البيئة.',
        'Uses Unity to build deeper interaction in the scene.',
      ),
      l(
        'ينشئ تجربة متقدمة قابلة للعرض والاختبار مع مستخدمين.',
        'Creates an advanced experience ready to demo and test with users.',
      ),
    ],
    projects: [
      l('متحف تاريخي افتراضي', 'Virtual history museum'),
      l('مختبر علوم افتراضي', 'Virtual science lab'),
      l('تطبيق واقع معزز للكواكب', 'AR planets app'),
    ],
    tools: ['Blender', 'Unity', 'Delightex', 'Meta Quest', 'OpenXR'],
  },
  {
    slug: 'humanoid-lab',
    field: 'ROBOTICS',
    name: l('مدرسة صناعة الإنسان الآلي', 'Humanoid Lab'),
    summary: l(
      'يبني الطالب روبوتًا بشري الشكل على مراحل: اليد والذراع والرأس، ثم الحركة والصوت والرؤية والحوار؛ ليختبر تكامل العتاد والبرمجيات.',
      'Students build a humanoid robot in stages, hand, arm and head, then motion, voice, vision and conversation, testing how hardware and software fit together.',
    ),
    stages: [
      l(
        'يصمم روبوتًا تعبيريًا يتحرك ويضيء ويستجيب للمس.',
        'Designs an expressive robot that moves, lights up and responds to touch.',
      ),
      l(
        'يجمع ذراعًا ورأسًا متحركين ويبرمج أوامر صوتية مبسطة.',
        'Assembles a moving arm and head and programs simple voice commands.',
      ),
      l(
        'يدمج الكاميرا والتعرف على الأشياء والتفاعل باللغة العربية.',
        'Adds a camera, object recognition and interaction in Arabic.',
      ),
      l(
        'يطور نموذج إنسان آلي تفاعليًا ويعرض مهامه أمام الحضور.',
        'Develops an interactive humanoid and demonstrates it to an audience.',
      ),
    ],
    projects: [
      l('يد آلية قابضة', 'Robotic gripping hand'),
      l('رأس روبوت يتتبع الوجوه', 'Face-tracking robot head'),
      l('روبوت يجيب باللغة العربية', 'Robot that answers in Arabic'),
    ],
    tools: ['LEGO SPIKE', 'Arduino', 'Micro:bit', 'Raspberry Pi', 'Python', 'OpenCV', 'ROS2'],
  },
  {
    slug: 'smart-home-school',
    field: 'ENGINEERING',
    name: l('مدرسة المنازل الذكية', 'Smart Home Engineering School'),
    summary: l(
      'تحوّل نموذج المنزل إلى مختبر للأتمتة وإنترنت الأشياء والتحكم في الطاقة والأمان والراحة عبر حساسات وأجهزة مترابطة.',
      'Turns a model house into a lab for automation, IoT, energy, safety and comfort, using connected sensors and devices.',
    ),
    stages: [
      l(
        'يبني نموذج منزل بإضاءة آلية بسيطة.',
        'Builds a model house with simple automatic lighting.',
      ),
      l(
        'يربط حساس حركة أو حرارة بمتحكم مصغر.',
        'Connects a motion or temperature sensor to a microcontroller.',
      ),
      l(
        'يطور نظام مراقبة وتحكم من الهاتف ويفهم لوحات البيانات.',
        'Develops monitoring and control from a phone and reads data dashboards.',
      ),
      l(
        'ينشئ منزلًا ذكيًا مصغرًا يجمع الأتمتة وتحليل الاستهلاك.',
        'Creates a mini smart home combining automation and usage analysis.',
      ),
    ],
    projects: [
      l('نظام إضاءة ذكية', 'Smart lighting'),
      l('باب تحكم إلكتروني', 'Electronic door control'),
      l('منزل يراقب الحرارة والرطوبة', 'House that monitors temperature and humidity'),
    ],
    tools: [],
  },
];

/** Shapes a brochure school into the Program create body. */
export function toProgramBody(p: SeedProgram, position: number) {
  return {
    slug: p.slug,
    field: p.field,
    level: 'ALL_LEVELS' as const,
    ageMin: 6,
    ageMax: 16,
    name: p.name,
    summary: p.summary,
    pathway: STAGES.map((s, i) => ({
      title: s.title,
      body: p.stages[i]!,
      ageMin: s.ageMin,
      ageMax: s.ageMax,
    })),
    projects: p.projects,
    tools: p.tools,
    featured: Boolean(p.featured),
    published: true,
    position,
  };
}
