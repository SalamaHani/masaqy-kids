import type { StoryInput } from './stories.service';

/** Starter stories (§5.8), seeded once; staff add more from the admin panel. */
export const STORIES: StoryInput[] = [
  {
    slug: 'robot-learns-colours',
    titleAr: 'روبوت مساقي يتعلّم الألوان',
    titleEn: 'Masaqy Robot Learns Colours',
    summaryAr: 'يخرج الروبوت الصغير في نزهة ليتعرّف على الألوان من حوله. ساعده في اختيار طريقه!',
    summaryEn:
      'The little robot goes for a walk to discover the colours around him. Help him choose his way!',
    ageMin: 4,
    ageMax: 7,
    isFree: true,
    published: true,
    sortOrder: 0,
    content: {
      v: 1,
      pages: [
        {
          id: 'p1',
          text: {
            ar: 'في صباح مشمس استيقظ روبوت مساقي الصغير وقال: «أريد أن أتعلّم الألوان اليوم!»',
            en: 'One sunny morning, little Masaqy Robot woke up and said: "I want to learn colours today!"',
          },
          scene: {
            bg: 'meadow',
            actors: [
              { a: 'robot', x: 45, y: 62, s: 30 },
              { a: 'sun', x: 82, y: 18, s: 22 },
            ],
          },
        },
        {
          id: 'p2',
          text: {
            ar: 'نظر الروبوت إلى السماء فرأى الشمس صفراء ساطعة. قال: «الأصفر لون الشمس!» إلى أين يذهب الآن؟',
            en: 'The robot looked at the sky and saw the bright yellow sun. "Yellow is the colour of the sun!" Where should he go now?',
          },
          scene: {
            bg: 'meadow',
            actors: [
              { a: 'robot', x: 40, y: 62, s: 28 },
              { a: 'sun', x: 70, y: 22, s: 30 },
            ],
          },
          choices: [
            { label: { ar: 'إلى الحديقة', en: 'To the garden' }, to: 'garden' },
            { label: { ar: 'إلى البحر', en: 'To the sea' }, to: 'sea' },
          ],
        },
        {
          id: 'garden',
          text: {
            ar: 'في الحديقة وجد زهرة وردية وشجرة خضراء. قال الروبوت: «الأخضر لون الأوراق، والوردي لون الزهرة!»',
            en: 'In the garden he found a pink flower and a green tree. "Green is the colour of leaves, and pink is the flower!"',
          },
          scene: {
            bg: 'meadow',
            actors: [
              { a: 'tree', x: 22, y: 55, s: 40 },
              { a: 'flower', x: 70, y: 68, s: 22 },
              { a: 'robot', x: 48, y: 64, s: 26 },
            ],
          },
          choices: [{ label: { ar: 'هيا نعود إلى البيت', en: 'Let’s go home' }, to: 'home' }],
        },
        {
          id: 'sea',
          text: {
            ar: 'عند البحر رأى الماء أزرق جميلًا وسمكة برتقالية تسبح. قال: «الأزرق لون البحر، والبرتقالي لون السمكة!»',
            en: 'At the sea he saw beautiful blue water and an orange fish swimming. "Blue is the sea, and orange is the fish!"',
          },
          scene: {
            bg: 'sea',
            actors: [
              { a: 'fish', x: 60, y: 62, s: 24 },
              { a: 'robot', x: 22, y: 30, s: 22 },
            ],
          },
          choices: [{ label: { ar: 'هيا نعود إلى البيت', en: 'Let’s go home' }, to: 'home' }],
        },
        {
          id: 'home',
          text: {
            ar: 'عاد الروبوت إلى بيته سعيدًا. لقد تعلّم ألوانًا كثيرة، وقرّر أن يرسمها كلها غدًا!',
            en: 'The robot went home happy. He had learned so many colours, and decided to draw them all tomorrow!',
          },
          scene: {
            bg: 'meadow',
            actors: [
              { a: 'house', x: 62, y: 55, s: 40 },
              { a: 'robot', x: 28, y: 64, s: 26 },
              { a: 'heart', x: 45, y: 25, s: 14 },
            ],
          },
          end: true,
        },
      ],
      questions: [
        {
          q: { ar: 'ما لون الشمس في القصة؟', en: 'What colour was the sun in the story?' },
          options: [
            { ar: 'أصفر', en: 'Yellow' },
            { ar: 'أزرق', en: 'Blue' },
            { ar: 'أسود', en: 'Black' },
          ],
          answer: 0,
        },
        {
          q: { ar: 'ماذا أراد الروبوت أن يتعلّم؟', en: 'What did the robot want to learn?' },
          options: [
            { ar: 'السباحة', en: 'Swimming' },
            { ar: 'الألوان', en: 'Colours' },
            { ar: 'الطبخ', en: 'Cooking' },
          ],
          answer: 1,
        },
      ],
    },
  },
  {
    slug: 'trip-to-the-moon',
    titleAr: 'رحلة إلى القمر',
    titleEn: 'A Trip to the Moon',
    summaryAr: 'تركب ليان صاروخها الصغير وتنطلق في مغامرة فضائية. أين ستهبط؟',
    summaryEn:
      'Lian climbs into her little rocket and sets off on a space adventure. Where will she land?',
    ageMin: 6,
    ageMax: 10,
    isFree: true,
    published: true,
    sortOrder: 1,
    content: {
      v: 1,
      pages: [
        {
          id: 'p1',
          text: {
            ar: 'كانت ليان تحب النظر إلى النجوم كل ليلة. وفي إحدى الليالي بنت صاروخًا صغيرًا من الكرتون والأحلام.',
            en: 'Lian loved looking at the stars every night. One night she built a little rocket out of cardboard and dreams.',
          },
          scene: {
            bg: 'night',
            actors: [
              { a: 'kid', x: 35, y: 66, s: 26 },
              { a: 'rocket', x: 65, y: 58, s: 34 },
              { a: 'star', x: 20, y: 18, s: 10 },
              { a: 'star', x: 78, y: 14, s: 8 },
            ],
          },
        },
        {
          id: 'p2',
          text: {
            ar: 'ثلاثة، اثنان، واحد… انطلق! ارتفع الصاروخ فوق الغيوم حتى صار الفضاء أسود مليئًا بالنجوم.',
            en: 'Three, two, one… lift-off! The rocket rose above the clouds until space turned black and full of stars.',
          },
          scene: {
            bg: 'space',
            actors: [
              { a: 'rocket', x: 50, y: 50, s: 36 },
              { a: 'star', x: 18, y: 20, s: 10 },
              { a: 'star', x: 82, y: 70, s: 8 },
            ],
          },
          choices: [
            { label: { ar: 'اهبطي على القمر', en: 'Land on the Moon' }, to: 'moon' },
            {
              label: { ar: 'زوري الكوكب ذا الحلقات', en: 'Visit the ringed planet' },
              to: 'planet',
            },
          ],
        },
        {
          id: 'moon',
          text: {
            ar: 'هبطت ليان على القمر. كانت قفزاتها عالية جدًا لأن الجاذبية على القمر أضعف من الأرض!',
            en: 'Lian landed on the Moon. Her jumps were very high, because gravity on the Moon is weaker than on Earth!',
          },
          scene: {
            bg: 'space',
            actors: [
              { a: 'moon', x: 50, y: 78, s: 60 },
              { a: 'kid', x: 50, y: 38, s: 22 },
            ],
          },
          choices: [{ label: { ar: 'حان وقت العودة', en: 'Time to go back' }, to: 'home' }],
        },
        {
          id: 'planet',
          text: {
            ar: 'اقتربت ليان من كوكب تحيط به حلقات من الجليد والصخور، مثل كوكب زحل. يا له من منظر رائع!',
            en: 'Lian flew close to a planet circled by rings of ice and rock, like Saturn. What an amazing view!',
          },
          scene: {
            bg: 'space',
            actors: [
              { a: 'planet', x: 60, y: 50, s: 50 },
              { a: 'rocket', x: 22, y: 30, s: 22 },
            ],
          },
          choices: [{ label: { ar: 'حان وقت العودة', en: 'Time to go back' }, to: 'home' }],
        },
        {
          id: 'home',
          text: {
            ar: 'عادت ليان إلى سريرها، وكتبت في دفترها كل ما رأت. ربما تصبح عالمة فضاء يومًا ما!',
            en: 'Lian returned to her bed and wrote down everything she saw. Maybe one day she will be a space scientist!',
          },
          scene: {
            bg: 'night',
            actors: [
              { a: 'house', x: 50, y: 58, s: 40 },
              { a: 'book', x: 80, y: 72, s: 16 },
              { a: 'moon', x: 18, y: 18, s: 16 },
            ],
          },
          end: true,
        },
      ],
      questions: [
        {
          q: { ar: 'ممّ بنت ليان صاروخها؟', en: 'What did Lian build her rocket from?' },
          options: [
            { ar: 'من الحديد', en: 'Iron' },
            { ar: 'من الكرتون والأحلام', en: 'Cardboard and dreams' },
            { ar: 'من الماء', en: 'Water' },
          ],
          answer: 1,
        },
        {
          q: { ar: 'لماذا تكون القفزات عالية على القمر؟', en: 'Why are jumps high on the Moon?' },
          options: [
            { ar: 'لأن الجاذبية أضعف', en: 'Because gravity is weaker' },
            { ar: 'لأن القمر ساخن', en: 'Because the Moon is hot' },
            { ar: 'لأن فيه ماء كثير', en: 'Because it has a lot of water' },
          ],
          answer: 0,
        },
        {
          q: { ar: 'ماذا فعلت ليان عندما عادت؟', en: 'What did Lian do when she got back?' },
          options: [
            { ar: 'نامت فورًا', en: 'Fell asleep at once' },
            { ar: 'كتبت ما رأت في دفترها', en: 'Wrote what she saw in her notebook' },
            { ar: 'لعبت بالكرة', en: 'Played ball' },
          ],
          answer: 1,
        },
      ],
    },
  },
  {
    slug: 'brave-little-fish',
    titleAr: 'السمكة الصغيرة الشجاعة',
    titleEn: 'The Brave Little Fish',
    summaryAr: 'سمكة صغيرة تجد صديقًا تائهًا في البحر. هل ستساعده؟',
    summaryEn: 'A little fish finds a lost friend in the sea. Will she help?',
    ageMin: 4,
    ageMax: 8,
    isFree: true,
    published: true,
    sortOrder: 2,
    content: {
      v: 1,
      pages: [
        {
          id: 'p1',
          text: {
            ar: 'كانت «لؤلؤة» سمكة صغيرة برتقالية تعيش قرب الشعاب الملوّنة. كانت تحب السباحة واستكشاف البحر.',
            en: '"Pearl" was a little orange fish who lived near the colourful reef. She loved swimming and exploring the sea.',
          },
          scene: { bg: 'sea', actors: [{ a: 'fish', x: 45, y: 55, s: 26 }] },
        },
        {
          id: 'p2',
          text: {
            ar: 'رأت لؤلؤة سمكة صغيرة تبكي وحدها. قالت السمكة: «لقد ضعت ولا أجد أمي!» ماذا تفعل لؤلؤة؟',
            en: 'Pearl saw a small fish crying alone. "I am lost and I can’t find my mum!" What should Pearl do?',
          },
          scene: {
            bg: 'sea',
            actors: [
              { a: 'fish', x: 30, y: 55, s: 24 },
              { a: 'fish', x: 70, y: 60, s: 16 },
            ],
          },
          choices: [
            { label: { ar: 'تساعدها في البحث عن أمها', en: 'Help her find her mum' }, to: 'help' },
            {
              label: { ar: 'تذهب لتطلب المساعدة من الكبار', en: 'Go and ask a grown-up for help' },
              to: 'ask',
            },
          ],
        },
        {
          id: 'help',
          text: {
            ar: 'سبحت لؤلؤة مع صديقتها الجديدة بين الأعشاب، ونادتا معًا بصوت عالٍ حتى سمعتهما الأم.',
            en: 'Pearl swam with her new friend through the seaweed, and they called out together until the mum heard them.',
          },
          scene: {
            bg: 'sea',
            actors: [
              { a: 'fish', x: 35, y: 50, s: 22 },
              { a: 'fish', x: 55, y: 58, s: 16 },
              { a: 'tree', x: 85, y: 70, s: 30 },
            ],
          },
          choices: [{ label: { ar: 'ماذا حدث بعد ذلك؟', en: 'What happened next?' }, to: 'end' }],
        },
        {
          id: 'ask',
          text: {
            ar: 'أسرعت لؤلؤة إلى السلحفاة الحكيمة، فعرفت السلحفاة أين تعيش عائلة السمكة الصغيرة ودلّتهما على الطريق.',
            en: 'Pearl hurried to the wise old turtle, who knew where the little fish’s family lived and showed them the way.',
          },
          scene: {
            bg: 'sea',
            actors: [
              { a: 'fish', x: 30, y: 50, s: 22 },
              { a: 'fish', x: 48, y: 58, s: 16 },
              { a: 'star', x: 75, y: 75, s: 14 },
            ],
          },
          choices: [{ label: { ar: 'ماذا حدث بعد ذلك؟', en: 'What happened next?' }, to: 'end' }],
        },
        {
          id: 'end',
          text: {
            ar: 'فرحت الأم كثيرًا وشكرت لؤلؤة. تعلّمت لؤلؤة أن مساعدة الآخرين تجعل القلب سعيدًا.',
            en: 'The mum was so happy and thanked Pearl. Pearl learned that helping others makes your heart happy.',
          },
          scene: {
            bg: 'sea',
            actors: [
              { a: 'fish', x: 30, y: 55, s: 22 },
              { a: 'fish', x: 55, y: 50, s: 30 },
              { a: 'fish', x: 72, y: 62, s: 16 },
              { a: 'heart', x: 50, y: 22, s: 14 },
            ],
          },
          end: true,
        },
      ],
      questions: [
        {
          q: { ar: 'ما اسم السمكة البرتقالية؟', en: 'What was the orange fish called?' },
          options: [
            { ar: 'لؤلؤة', en: 'Pearl' },
            { ar: 'نجمة', en: 'Star' },
            { ar: 'قمر', en: 'Moon' },
          ],
          answer: 0,
        },
        {
          q: { ar: 'ماذا تعلّمت لؤلؤة؟', en: 'What did Pearl learn?' },
          options: [
            { ar: 'أن السباحة متعبة', en: 'That swimming is tiring' },
            {
              ar: 'أن مساعدة الآخرين تسعد القلب',
              en: 'That helping others makes your heart happy',
            },
            { ar: 'أن البحر صغير', en: 'That the sea is small' },
          ],
          answer: 1,
        },
      ],
    },
  },
  {
    slug: 'little-inventors-lamp',
    titleAr: 'مصباح المخترع الصغير',
    titleEn: 'The Little Inventor’s Lamp',
    summaryAr: 'انقطعت الكهرباء! هل يستطيع آدم وروبوته صنع مصباح يضيء الغرفة؟',
    summaryEn: 'The power went out! Can Adam and his robot build a lamp to light up the room?',
    ageMin: 7,
    ageMax: 12,
    isFree: false,
    published: true,
    sortOrder: 3,
    content: {
      v: 1,
      pages: [
        {
          id: 'p1',
          text: {
            ar: 'في ليلة عاصفة انقطعت الكهرباء عن بيت آدم. قال روبوته: «لنصنع مصباحًا بأنفسنا!»',
            en: 'On a stormy night the power went out at Adam’s house. His robot said: "Let’s make a lamp ourselves!"',
          },
          scene: {
            bg: 'night',
            actors: [
              { a: 'kid', x: 35, y: 64, s: 26 },
              { a: 'robot', x: 65, y: 64, s: 26 },
              { a: 'cloud', x: 50, y: 18, s: 26 },
            ],
          },
        },
        {
          id: 'p2',
          text: {
            ar: 'جمعا بطارية وأسلاكًا ومصباحًا صغيرًا. لكن المصباح لم يضئ! ما المشكلة برأيك؟',
            en: 'They gathered a battery, wires and a small bulb. But the bulb did not light! What do you think is wrong?',
          },
          scene: {
            bg: 'lab',
            actors: [
              { a: 'bulb', x: 50, y: 45, s: 26 },
              { a: 'robot', x: 20, y: 66, s: 22 },
            ],
          },
          choices: [
            {
              label: { ar: 'الدائرة الكهربائية غير مغلقة', en: 'The circuit is not closed' },
              to: 'closed',
            },
            { label: { ar: 'المصباح يحتاج إلى ماء', en: 'The bulb needs water' }, to: 'water' },
          ],
        },
        {
          id: 'water',
          text: {
            ar: 'قال الروبوت: «لا، الماء والكهرباء خطر معًا!» ثم لاحظ آدم أن أحد الأسلاك غير موصول.',
            en: 'The robot said: "No, water and electricity are dangerous together!" Then Adam noticed one wire was not connected.',
          },
          scene: {
            bg: 'lab',
            actors: [
              { a: 'robot', x: 40, y: 60, s: 28 },
              { a: 'bulb', x: 70, y: 45, s: 20 },
            ],
          },
          choices: [{ label: { ar: 'صِل السلك', en: 'Connect the wire' }, to: 'closed' }],
        },
        {
          id: 'closed',
          text: {
            ar: 'وصل آدم السلك فأصبحت الدائرة مغلقة، وسرت الكهرباء من البطارية إلى المصباح… فأضاء!',
            en: 'Adam connected the wire, the circuit was closed, and electricity flowed from the battery to the bulb… it lit up!',
          },
          scene: {
            bg: 'lab',
            actors: [
              { a: 'bulb', x: 50, y: 40, s: 34 },
              { a: 'star', x: 30, y: 25, s: 10 },
              { a: 'star', x: 70, y: 25, s: 10 },
            ],
          },
          end: true,
        },
      ],
      questions: [
        {
          q: { ar: 'ماذا يحتاج المصباح ليضيء؟', en: 'What does the bulb need to light up?' },
          options: [
            { ar: 'دائرة كهربائية مغلقة', en: 'A closed circuit' },
            { ar: 'ماء', en: 'Water' },
            { ar: 'رمل', en: 'Sand' },
          ],
          answer: 0,
        },
        {
          q: {
            ar: 'لماذا لا نضع الماء قرب الكهرباء؟',
            en: 'Why do we keep water away from electricity?',
          },
          options: [
            { ar: 'لأنه خطر', en: 'Because it is dangerous' },
            { ar: 'لأن الماء بارد', en: 'Because water is cold' },
          ],
          answer: 0,
        },
      ],
    },
  },
];
