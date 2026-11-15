import { ChapterResourceBundle } from './types';

/**
 * Preloaded comprehensive learning content bundles for core subjects and chapters.
 * Ensures the student & teacher experience is rich immediately without blank placeholders.
 */
export const PRELOADED_CHAPTER_BUNDLES: Record<string, Partial<ChapterResourceBundle>> = {
  'Physical Features of Punjab & Their Influence': {
    summary: {
      summaryText: 'Punjab, historically known as the land of five rivers (Panj-Aab: Sutlej, Beas, Ravi, Chenab, and Jhelum), owes its rich history, cultural resilience, and geopolitical importance to its physical geography. Situated at the northwestern gateway of the Indian subcontinent, its fertile alluvial plains formed the cradle of Vedic civilization, Sikh sovereignty, and agrarian prosperity, while the Himalayan foothills and Khyber/Bolan passes shaped its military history.',
      punjabiSummary: 'ਪੰਜਾਬ, ਜਿਸਨੂੰ ਇਤਿਹਾਸਕ ਤੌਰ \'ਤੇ ਪੰਜ ਦਰਿਆਵਾਂ ਦੀ ਧਰਤੀ (ਸਤਲੁਜ, ਬਿਆਸ, ਰਾਵੀ, ਚਨਾਬ, ਜੇਹਲਮ) ਵਜੋਂ ਜਾਣਿਆ ਜਾਂਦਾ ਹੈ, ਆਪਣੇ ਅਮੀਰ ਇਤਿਹਾਸ, ਸੱਭਿਆਚਾਰਕ ਮਜ਼ਬੂਤੀ ਅਤੇ ਭੂ-ਸਿਆਸੀ ਮਹੱਤਵ ਲਈ ਆਪਣੀ ਭੂਗੋਲਿਕ ਬਣਤਰ ਦਾ ਰਿਣੀ ਹੈ। ਉੱਤਰ-ਪੱਛਮੀ ਮੁੱਖ ਦੁਆਰ ਹੋਣ ਕਰਕੇ ਇਸਦੀ ਉਪਜਾਊ ਜ਼ਮੀਨ ਅਤੇ ਪਹਾੜੀ ਦੱਰਿਆਂ ਨੇ ਇਸਦੇ ਇਤਿਹਾਸਿਕ ਸੰਘਰਸ਼ ਅਤੇ ਖ਼ਾਲਸਾ ਰਾਜ ਦੇ ਉਭਾਰ ਨੂੰ ਨਿਰਧਾਰਿਤ ਕੀਤਾ।',
      keyDefinitions: [
        'Panj-Aab (ਪੰਜ-ਆਬ): Literal Persian meaning "Five Waters/Rivers" referencing the fertile river basin.',
        'Doaba (ਦੋਆਬਾ): The fertile triangular tract of land between two converging rivers (e.g., Bist Doab, Bari Doab).',
        'Khyber & Bolan Passes (ਖ਼ੈਬਰ ਅਤੇ ਬੋਲਾਨ ਦੱਰੇ): Mountain passes in the Hindu Kush/Sulaiman ranges through which historical trade and foreign invasions entered Punjab.',
        'Malwa, Majha, Doaba (ਮਾਲਵਾ, ਮਾਝਾ, ਦੋਆਬਾ): The three pivotal cultural and physiographic zones of historical Punjab.',
        'Alluvial Soil (ਜਲੋੜ ਮਿੱਟੀ): Highly fertile soil deposited by perennial rivers, driving agrarian resilience.',
      ],
      learningOutcomes: [
        'Identify the five historical rivers of Punjab and explain their strategic importance.',
        'Analyze how the northwest mountain passes influenced defense, invasions, and military fortitude in Sikh history.',
        'Differentiate between Majha, Malwa, and Doaba geographical regions and their cultural contributions.',
        'Understand the direct connection between river-fed agriculture and the socio-economic empowerment of the peasantry under Baba Banda Singh Bahadur.',
      ],
      additionalFacts: [
        'The Rigveda refers to the region as "Sapta Sindhu" (Land of Seven Rivers).',
        'Maharaja Ranjit Singh\'s Khalsa Raj utilized the rivers as natural defensive lines against British expansion until the Treaty of Amritsar (1809).',
      ],
    },
    notebookWork: [
      {
        id: 'nb-1',
        topic: '1. Three Distinct Physical Zones of Punjab',
        notes: `1. The Mountainous Himalayan & Sub-Himalayan Region (Shivalik Hills):\n   - Natural northern fortress guarding against cold polar winds.\n   - Dense forest cover provided strategic guerrilla sanctuaries during the 18th-century Misl struggles.\n\n2. The Alluvial Plains (Central Core):\n   - Formed by deep silt deposits from the Indus river system.\n   - Yielded surplus agricultural harvests supporting standing armies and langar institutions.\n\n3. The South-Western Semi-Arid Belt:\n   - Bordering Rajasthan and Cholistan.\n   - Stretches of sandy terrain that tested military caravans and forced localized well and canal systems.`,
        important: true,
        conceptName: 'Physiographic Divisions',
      },
      {
        id: 'nb-2',
        topic: '2. The Strategic Doabs (River Basins)',
        notes: `• Bist Jalandhar Doab: Between Beas and Sutlej.\n• Bari Doab (Majha): Between Beas and Ravi — heartland of Amritsar and Lahore.\n• Rechna Doab: Between Ravi and Chenab.\n• Chaj Doab: Between Chenab and Jhelum.\n• Sindh Sagar Doab: Between Jhelum and Indus.`,
        important: true,
        conceptName: 'River Basins & Doabs',
      },
      {
        id: 'nb-3',
        topic: '3. Strategic Passes & Historic Invasions',
        notes: `• Northwest mountain ranges lacked continuous walls, punctuated only by Khyber, Kurram, and Tochi passes.\n• Punjab had to bear the brunt of every external intrusion, naturally instilling martial resilience and courage in its inhabitants.\n• Guru Gobind Singh Ji designed the Anandpur Sahib defensive forts taking tactical leverage of the Shivalik hill topography.`,
        important: false,
        conceptName: 'Geopolitical Defense',
      },
    ],
    textbookQA: [
      {
        id: 'tqa-1',
        question: 'Explain how the physical features of Punjab molded the martial character of the Punjabi people.',
        answer: 'Because Punjab was geographically situated as the frontier gateway to the Indian subcontinent, foreign invaders coming through northwestern passes had to cross Punjab first. This required the local population to remain constantly vigilant, brave, and prepared for defense. This geographic reality fostered physical endurance, bravery, and a deeply rooted martial spirit championed by the Sikh Gurus.',
        pageNumber: 12,
        difficulty: 'Medium',
        conceptName: 'Geopolitical Impact on Culture',
      },
      {
        id: 'tqa-2',
        question: 'Name the five rivers of united Punjab and describe the term "Doab".',
        answer: 'The five historical rivers are the Sutlej, Beas, Ravi, Chenab, and Jhelum. The word "Doab" is derived from two Persian words: "Do" (two) and "Aab" (water). It refers to the fertile land tract situated between two rivers.',
        pageNumber: 15,
        difficulty: 'Easy',
        conceptName: 'River Systems',
      },
      {
        id: 'tqa-3',
        question: 'How did the Shivalik Hills assist the Sikhs during their guerrilla warfare in the 18th century?',
        answer: 'The dense forests and rugged ravines of the Shivalik hills provided ideal natural shelter and concealment for the Dal Khalsa misls when facing numerical odds against Mughal and Afghan forces. From these highland refuges, Sikh fighters launched rapid surprise ambushes and protected common citizens.',
        pageNumber: 18,
        difficulty: 'Hard',
        conceptName: 'Military Geography',
      },
    ],
    curatedVideos: [
      {
        id: 'vid-punjab-geo',
        title: 'Geographical Features of Punjab - Complete Video Lesson',
        url: 'https://www.youtube.com/watch?v=0hYt5w54qT4',
        platform: 'youtube',
        durationSec: 920,
        description: 'Comprehensive historical and geographic walkthrough of Punjab\'s rivers, topography, and boundaries with animations.',
        language: 'Punjabi',
        verifiedByExpert: true,
        approvedByTeacher: true,
      },
      {
        id: 'vid-punjab-rivers',
        title: 'The Five Rivers & Doabs of Punjab: Map Study',
        url: 'https://www.youtube.com/watch?v=kYv_8wE0Z78',
        platform: 'youtube',
        durationSec: 680,
        description: 'Interactive cartographic analysis of the Indus tributaries, Bist Doab, Bari Doab, and their socio-economic legacy.',
        language: 'English',
        verifiedByExpert: true,
        approvedByTeacher: true,
      },
    ],
    worksheets: [
      {
        id: 'ws-geo-1',
        title: 'Worksheet 1: Map Marking & Rivers Identification Drill',
        description: 'Fill in the blank outline map of Punjab marking the 5 rivers, 3 major cultural regions (Majha, Malwa, Doaba), and the Shivalik ridge.',
        isPrintable: true,
        questionCount: 10,
        difficulty: 'Foundation',
      },
      {
        id: 'ws-geo-2',
        title: 'Worksheet 2: Analytical & Cause-Effect Questions',
        description: 'Higher Order Thinking (HOTS) questions linking river silt deposition with historical trade routes and agrarian reforms.',
        isPrintable: true,
        questionCount: 8,
        difficulty: 'Standard',
      },
      {
        id: 'ws-geo-3',
        title: 'Worksheet 3: Competitive Exam & Olympiad Challenge',
        description: 'In-depth MCQs and multi-statement assertions tailored for CBSE/PSEB board exams and competitive Olympiad rounds.',
        isPrintable: true,
        questionCount: 15,
        difficulty: 'Advanced',
      },
    ],
    adaptiveQuestions: [
      {
        id: 'aq-1',
        conceptName: 'River Basins & Doab Topography',
        question: 'Which historical region of Punjab lies between the Beas and Ravi rivers and includes the holy city of Amritsar?',
        options: ['Majha', 'Malwa', 'Doaba', 'Pothohar'],
        correctAnswer: 'Majha',
        difficulty: 'Foundation',
        explanation: 'The Bari Doab, located between the Beas and Ravi rivers, is universally known as the Majha region, housing Amritsar and Lahore.',
        scaffoldingHint: 'This region is famously known as the central heartland of Punjab.',
      },
      {
        id: 'aq-2',
        conceptName: 'Strategic Passes & Invasions',
        question: 'Through which northwestern mountain pass did the majority of historic armies and trade caravans enter Punjab?',
        options: ['Khyber Pass', 'Nathu La', 'Rohtang Pass', 'Zoji La'],
        correctAnswer: 'Khyber Pass',
        difficulty: 'Standard',
        explanation: 'The Khyber Pass in the Hindu Kush mountains was the chief overland passage connecting Central Asia with Punjab.',
        scaffoldingHint: 'It is situated in the northwestern frontier connecting Peshawar with Kabul.',
      },
      {
        id: 'aq-3',
        conceptName: 'Agrarian Foundations of Sikh Fortitude',
        question: 'Why did the agrarian output of Punjab play a direct role in sustaining the Sikh struggle in the 18th century?',
        options: [
          'The alluvial river plains generated surplus food, empowering community Langars and resilient volunteer cavalry.',
          'Punjab imported food grains from maritime ports.',
          'The mountainous terrain prevented agriculture entirely.',
          'The population depended exclusively on foreign subsidies.'
        ],
        correctAnswer: 'The alluvial river plains generated surplus food, empowering community Langars and resilient volunteer cavalry.',
        difficulty: 'Advanced',
        explanation: 'Rich alluvial soil continuously replenished by annual river inundations provided the agrarian backbone that sustained Guru-ka-Langar and rural peasant resistance against imperial tyranny.',
        scaffoldingHint: 'Consider how agricultural surplus fuels mass social movements and daily community kitchens.',
      },
    ],
    flashcards: [
      {
        id: 'fc-1',
        front: 'What does "Doaba" mean?',
        back: 'The land lying between two converging rivers (e.g. Bist Jalandhar Doab between Beas & Sutlej).',
        hint: 'Persian roots: Do (two) + Aab (water)',
        conceptName: 'Geography Vocabulary',
      },
      {
        id: 'fc-2',
        front: 'Name the three cultural zones of Indian Punjab today.',
        back: 'Majha, Malwa, and Doaba.',
        hint: 'Divided naturally by the Beas and Sutlej rivers.',
        conceptName: 'Regional Geography',
      },
      {
        id: 'fc-3',
        front: 'Which river forms the southern boundary of the historical Malwa tract?',
        back: 'The Ghaggar river.',
        hint: 'It originates in Himachal and flows along southern Punjab.',
        conceptName: 'River Boundaries',
      },
    ],
    masteryMap: [
      {
        id: 'mm-1',
        conceptName: 'River Basins & Doab Topography',
        punjabiName: 'ਦਰਿਆਈ ਘਾਟੀਆਂ ਅਤੇ ਦੋਆਬ',
        status: 'Mastered',
        evidenceScore: 92,
        explanation: 'Student demonstrates accurate identification of the 5 river basins and their respective Doabs on physical maps.',
        evidenceSource: 'Chapter Quiz 1 & Map Assignment',
      },
      {
        id: 'mm-2',
        conceptName: 'Influence of Mountain Passes on Culture',
        punjabiName: 'ਪਹਾੜੀ ਦੱਰਿਆਂ ਦਾ ਸੱਭਿਆਚਾਰਕ ਪ੍ਰਭਾਵ',
        status: 'Developing',
        evidenceScore: 78,
        explanation: 'Can explain Khyber Pass entrance; working on linking frontier defense with 18th-century Sikh misl strategy.',
        evidenceSource: 'Mid-term classwork',
      },
    ],
  },
};

/**
 * Returns a complete enriched bundle for a chapter, falling back to preloaded curriculum
 * content if cloud database does not yet contain custom teacher overrides.
 */
export function getEnrichedChapterBundle(
  chapterTitle: string,
  existingBundle?: Partial<ChapterResourceBundle> | null
): Partial<ChapterResourceBundle> {
  const normalizedTitle = (chapterTitle || '').trim();
  const matchedKey = Object.keys(PRELOADED_CHAPTER_BUNDLES).find(
    (key) => key.toLowerCase() === normalizedTitle.toLowerCase() || normalizedTitle.toLowerCase().includes(key.toLowerCase())
  );
  const defaultPreloaded = matchedKey ? PRELOADED_CHAPTER_BUNDLES[matchedKey] : null;

  if (!defaultPreloaded) return existingBundle || {};

  return {
    ...defaultPreloaded,
    ...(existingBundle || {}),
    summary: {
      ...defaultPreloaded.summary,
      ...(existingBundle?.summary || {}),
      summaryText: existingBundle?.summary?.summaryText || defaultPreloaded.summary?.summaryText || '',
      punjabiSummary: existingBundle?.summary?.punjabiSummary || defaultPreloaded.summary?.punjabiSummary || '',
      keyDefinitions: (existingBundle?.summary?.keyDefinitions && existingBundle.summary.keyDefinitions.length > 0)
        ? existingBundle.summary.keyDefinitions
        : (defaultPreloaded.summary?.keyDefinitions || []),
      learningOutcomes: (existingBundle?.summary?.learningOutcomes && existingBundle.summary.learningOutcomes.length > 0)
        ? existingBundle.summary.learningOutcomes
        : (defaultPreloaded.summary?.learningOutcomes || []),
    },
    notebookWork: (existingBundle?.notebookWork && existingBundle.notebookWork.length > 0)
      ? existingBundle.notebookWork
      : (defaultPreloaded.notebookWork || []),
    textbookQA: (existingBundle?.textbookQA && existingBundle.textbookQA.length > 0)
      ? existingBundle.textbookQA
      : (defaultPreloaded.textbookQA || []),
    curatedVideos: (existingBundle?.curatedVideos && existingBundle.curatedVideos.length > 0)
      ? existingBundle.curatedVideos
      : (defaultPreloaded.curatedVideos || []),
    worksheets: (existingBundle?.worksheets && existingBundle.worksheets.length > 0)
      ? existingBundle.worksheets
      : (defaultPreloaded.worksheets || []),
    adaptiveQuestions: (existingBundle?.adaptiveQuestions && existingBundle.adaptiveQuestions.length > 0)
      ? existingBundle.adaptiveQuestions
      : (defaultPreloaded.adaptiveQuestions || []),
    flashcards: (existingBundle?.flashcards && existingBundle.flashcards.length > 0)
      ? existingBundle.flashcards
      : (defaultPreloaded.flashcards || []),
    masteryMap: (existingBundle?.masteryMap && existingBundle.masteryMap.length > 0)
      ? existingBundle.masteryMap
      : (defaultPreloaded.masteryMap || []),
  };
}
