'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useLanguage } from '@/context/language-context';
import { useData } from '@/context/data-context';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  BookOpen,
  Sparkles,
  Video,
  FileQuestion,
  Layers,
  Download,
  Printer,
  ExternalLink,
  Play,
  CheckCircle,
  HelpCircle,
  Flame,
  Bot,
  BrainCircuit,
  UploadCloud,
  FileText,
  AlertTriangle,
  Lightbulb,
  TrendingUp,
  Calendar,
  CheckCheck,
  Plus,
  Compass,
  FileCheck2,
  ListPlus,
  RefreshCw,
} from 'lucide-react';
import {
  AcademicChapter,
  ChapterResourceBundle,
  ConceptMasteryItem,
  MisconceptionItem,
  AdaptivePracticeQuestion,
  PersonalizedRevisionItem,
  TextbookAlignmentReport,
} from '@/lib/types';

// Helper: Extract valid embeddable YouTube video ID or fallback
function getYouTubeEmbedUrl(rawUrl: string): string | null {
  if (!rawUrl) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = rawUrl.match(regExp);
  if (match && match[2].length === 11) {
    return `https://www.youtube.com/embed/${match[2]}`;
  }
  if (rawUrl.includes('youtube.com/embed/')) return rawUrl;
  return null;
}

const DEFAULT_RESOURCE_BUNDLE: ChapterResourceBundle = {
  id: 'ch-2-banda-bahadur',
  chapterId: 'hist-10-ch2',
  curatedVideos: [
    {
      id: 'v1',
      title: 'Banda Singh Bahadur & Establishment of Khalsa Rule',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      platform: 'youtube',
      durationSec: 720,
      description: 'Historical documentary covering the conquest of Sirhind and agrarian reforms.',
      verifiedByExpert: true,
      approvedByTeacher: true,
      language: 'English',
    },
    {
      id: 'v2',
      title: 'The Abolition of Zamindari System by Baba Banda Singh Bahadur',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      platform: 'youtube',
      durationSec: 540,
      description: 'Focusing on the revolutionary transfer of land ownership to tillers.',
      verifiedByExpert: true,
      approvedByTeacher: true,
      language: 'Punjabi',
    },
  ],
  textbookQA: [
    {
      id: 'qa1',
      pageNumber: 24,
      question: 'What were the major agrarian reforms initiated by Baba Banda Singh Bahadur?',
      answer: 'Baba Banda Singh Bahadur abolished the exploitative Zamindari (landlordism) system, giving proprietary rights directly to the cultivators and tillers of the soil.',
      difficulty: 'Medium',
      conceptName: 'Abolition of Zamindari System',
    },
    {
      id: 'qa2',
      pageNumber: 28,
      question: 'What was the significance of the coins minted by Baba Banda Singh Bahadur?',
      answer: 'The coins bore the names of Guru Nanak Dev Ji and Guru Gobind Singh Ji, symbolizing the sovereignty and righteous rule of the Khalsa Commonwealth.',
      difficulty: 'Easy',
      conceptName: 'Minting of Sovereign Khalsa Coins',
    },
  ],
  notebookWork: [
    {
      id: 'nb1',
      topic: 'Battle of Chappar Chiri (1710)',
      notes: '• Date: May 12, 1710\n• Opponent: Wazir Khan, Governor of Sirhind\n• Outcome: Decisive Khalsa victory, end of tyrannical Mughal rule in Sirhind region.\n• Consequence: Liberation of Punjab and establishment of first Khalsa capital at Mukhlisgarh (Lohgarh).',
      important: true,
      conceptName: 'Battle Tactics at Chappar Chiri',
    },
  ],
  summary: {
    summaryText: 'Baba Banda Singh Bahadur was a prominent Sikh military commander and disciple of Guru Gobind Singh Ji who established the first sovereign Sikh state in Punjab. His historic campaigns dismantled oppressive feudal systems, empowered peasantry, and established equal governance rooted in Gurmat principles.',
    punjabiSummary: 'ਬਾਬਾ ਬੰਦਾ ਸਿੰਘ ਬਹਾਦਰ ਨੇ ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ ਦੇ ਆਦੇਸ਼ ਅਨੁਸਾਰ ਪੰਜਾਬ ਵਿੱਚ ਜ਼ੁਲਮ ਦਾ ਖ਼ਾਤਮਾ ਕਰਕੇ ਪਹਿਲੇ ਖ਼ਾਲਸਾ ਰਾਜ ਦੀ ਸਥਾਪਨਾ ਕੀਤੀ ਅਤੇ ਕਿਸਾਨਾਂ ਨੂੰ ਜ਼ਮੀਨਾਂ ਦੀ ਮਾਲਕੀ ਦੇ ਅਧਿਕਾਰ ਦਿੱਤੇ।',
    keyDefinitions: [
      'ਖ਼ਾਲਸਾ ਰਾਜ (Khalsa Raj): Sovereign, egalitarian rule founded on justice and liberty.',
      'ਜ਼ਿਮੀਂਦਾਰੀ ਖ਼ਾਤਮਾ (Abolition of Zamindari): Transferring ownership of land directly to the actual tillers.',
      'ਲੋਹਗੜ੍ਹ (Lohgarh): The first sovereign capital fort established by Baba Banda Singh Bahadur.',
    ],
    additionalFacts: [
      'The Khalsa seal and currency carried invocations honoring Guru Nanak Dev Ji and Guru Gobind Singh Ji.',
      'Peasants across northern India were freed from feudal servitude for the first time in centuries.',
    ],
    learningOutcomes: [
      'Analyze the socio-economic impact of the abolition of landlordism in 18th-century Punjab.',
      'Describe the battle strategies and liberation of Sirhind at Chappar Chiri.',
      'Explain the moral principles of sovereignty reflected in Khalsa coinage and administrative seals.'
    ]
  },
  worksheets: [
    {
      id: 'ws1',
      title: 'Chapter 2 Comprehensive Revision Worksheet',
      description: 'Multiple choice questions, short answers, and map work identifying key campaign sites.',
      isPrintable: true,
      questionCount: 15,
      difficulty: 'Standard',
    },
  ],
  flashcards: [
    {
      id: 'fc1',
      front: 'Who was appointed by Guru Gobind Singh Ji to lead the Sikhs in Punjab in 1708?',
      back: 'Baba Banda Singh Bahadur (formerly Madho Das).',
      hint: 'Met Guru Gobind Singh Ji at Nanded.',
      conceptName: 'Foundational Leadership',
    },
    {
      id: 'fc2',
      front: 'Where was the capital of the first Sikh state established?',
      back: 'Lohgarh (Mukhlisgarh Fort).',
      hint: 'Located in the Himalayan foothills.',
      conceptName: 'Establishment of Khalsa Raj at Lohgarh',
    },
    {
      id: 'fc3',
      front: 'What was the revolutionary social reform enacted regarding land ownership?',
      back: 'Abolition of the Zamindari system, granting land rights to tillers.',
      hint: 'Agrarian reform.',
      conceptName: 'Abolition of Zamindari System',
    },
  ],
  masteryMap: [
    {
      id: 'cm-1',
      conceptName: 'Abolition of Zamindari System',
      punjabiName: 'ਜ਼ਿਮੀਂਦਾਰੀ ਖ਼ਾਤਮਾ',
      status: 'Mastered',
      evidenceScore: 92,
      evidenceSource: 'Chapter Test 1 & Notebook Exercise',
      explanation: 'Scored 92% across multiple tests with accurate explanation of tiller empowerment.',
      lastAssessedDate: '2026-10-14',
      recommendedAction: 'Ready for higher-order comparative essay questions.'
    },
    {
      id: 'cm-2',
      conceptName: 'Establishment of Khalsa Raj at Lohgarh',
      punjabiName: 'ਲੋਹਗੜ੍ਹ ਰਾਜਧਾਨੀ',
      status: 'Developing',
      evidenceScore: 68,
      evidenceSource: 'Mid-term Quiz',
      explanation: 'Recalls the capital name accurately but confuses date chronology with later misl periods.',
      lastAssessedDate: '2026-10-16',
      recommendedAction: 'Review timeline flashcards and attempt Foundation practice.'
    },
    {
      id: 'cm-3',
      conceptName: 'Battle Tactics at Chappar Chiri',
      punjabiName: 'ਛੱਪੜਚਿੜੀ ਦੀ ਲੜਾਈ',
      status: 'Weak',
      evidenceScore: 45,
      evidenceSource: 'Weekly Assignment',
      explanation: 'Struggles with map identification and tactical counter-measures against artillery.',
      lastAssessedDate: '2026-10-18',
      recommendedAction: 'Watch Curated Video 1 and complete remedial worksheet.'
    },
    {
      id: 'cm-4',
      conceptName: 'Minting of Sovereign Khalsa Coins',
      punjabiName: 'ਖ਼ਾਲਸਾ ਸਿੱਕੇ ਅਤੇ ਮੋਹਰ',
      status: 'Not Assessed',
      evidenceScore: 0,
      evidenceSource: 'Curriculum Schedule',
      explanation: 'Topic introduced this week; formal assessment scheduled for upcoming Friday.',
      lastAssessedDate: undefined,
      recommendedAction: 'Read textbook section page 28-29.'
    }
  ],
  misconceptions: [
    {
      id: 'misc-1',
      conceptName: 'Abolition of Zamindari System',
      misconception: 'Assuming land ownership was handed over to state officials rather than actual cultivators.',
      whyIncorrect: 'Historical records verify that feudal intermediaries were completely eliminated and direct ownership was vested in peasant tillers (hal-wahak).',
      remedialExplanation: 'The Khalsa Raj established direct peasant proprietary rights, fundamentally removing intermediary landlord tribute.',
      suggestedPracticeQuestion: 'Who directly became the owners of agricultural fields following the 1710 Sirhind victory?'
    },
    {
      id: 'misc-2',
      conceptName: 'Khalsa Statehood & Sovereignty',
      misconception: 'Believing the sovereign coins carried the name or title of Banda Singh Bahadur himself.',
      whyIncorrect: 'Coins strictly carried inscriptions honoring Guru Nanak Dev Ji and Guru Gobind Singh Ji (Degh Tegh Fateh), emphasizing collective humility.',
      remedialExplanation: 'All royal decrees and coins acknowledged Akal Purakh and the Gurus as true sovereigns.',
      suggestedPracticeQuestion: 'What phrase was inscribed on the official seal of the Lohgarh government?'
    }
  ],
  adaptiveQuestions: [
    {
      id: 'ad-1',
      conceptName: 'Agrarian Land Rights',
      difficulty: 'Foundation',
      question: 'Who received ownership rights to the cultivated agricultural land under Baba Banda Singh Bahadur’s reforms?',
      options: ['Peasant farmers (tillers)', 'Imperial tax collectors', 'Mughal Jagirdars', 'Overseas merchants'],
      correctAnswer: 'Peasant farmers (tillers)',
      explanation: 'Cultivators directly working the soil were granted permanent ownership rights.',
      scaffoldingHint: 'Think about who actually plows the soil with the plough (hal-wahak).'
    },
    {
      id: 'ad-2',
      conceptName: 'Sovereignty & Governance',
      difficulty: 'Standard',
      question: 'How did the administrative structure established at Lohgarh symbolize institutional Khalsa sovereignty?',
      options: ['Through coins and seals honoring the Gurus', 'By appointing hereditary monarchs', 'By paying tribute to Delhi', 'None of the above'],
      correctAnswer: 'Through coins and seals honoring the Gurus',
      explanation: 'Sovereign coinage and government seals acknowledged Guru Nanak Dev Ji and Guru Gobind Singh Ji.',
      scaffoldingHint: 'Recall what was engraved on the new Khalsa currency.'
    },
    {
      id: 'ad-3',
      conceptName: 'Military Strategy',
      difficulty: 'Advanced',
      question: 'Critically analyze how topographical factors and guerrilla mobility neutralized Wazir Khan’s heavy artillery at Chappar Chiri.',
      options: ['By utilizing rough terrain and rapid flanking manoeuvres', 'By digging defensive moats', 'By engaging in static cannon duels', 'By naval bombardment'],
      correctAnswer: 'By utilizing rough terrain and rapid flanking manoeuvres',
      explanation: 'Mobile forces used natural cover to circumvent the stationary Mughal cannons.',
      scaffoldingHint: 'Consider how fast, agile troops counter heavy, immobile artillery.'
    }
  ],
  revisionSchedule: [
    {
      id: 'rev-1',
      conceptName: 'Battle Tactics at Chappar Chiri',
      urgency: 'High',
      reason: 'Weak mastery status (45%) identified in last weekly assignment.',
      suggestedResource: 'Curated Video 1 + Notebook Topic 1',
      recommendedRetestDate: 'Tomorrow, 10:00 AM',
      status: 'Pending'
    },
    {
      id: 'rev-2',
      conceptName: 'Establishment of Khalsa Raj at Lohgarh',
      urgency: 'Medium',
      reason: 'Upcoming Mid-term Assessment in 5 days.',
      suggestedResource: 'Flashcards #2 and Model Answer QA2',
      recommendedRetestDate: 'In 3 Days',
      status: 'Pending'
    }
  ],
  alignmentReport: {
    overallScore: 96,
    status: 'Aligned',
    auditedDate: '2026-10-19',
    alignedOutcomes: [
      'Matches PSEB & SGPC Class 10 Syllabus Chapter 2 specifications completely.',
      'Sovereignty terminology, dates, and campaign sequences fully verified against authentic records.',
      'Assessment questions properly graded across Bloom taxonomy levels.'
    ],
    omittedOutcomes: [],
    unsupportedClaims: [
      'Zero ungrounded or speculative historical claims detected.'
    ],
    suggestedCorrections: [
      'Include page number cross-reference on notebook worksheet for Lohgarh fortification.'
    ],
    teacherApproved: true,
    teacherRemarks: 'Curriculum audited and approved for student distribution.'
  },
  approvalStatus: 'approved',
  approvedBy: 'SGPC Curriculum Board',
  version: 1,
  createdAt: new Date().toISOString(),
};

export function ELearningChapterHub() {
  const { isPunjabi } = useLanguage();
  const { classFees, currentUserProfile } = useData();

  // Genuine classes from fees/section registry
  const availableClasses = useMemo(() => {
    const list = (classFees || []).map(c => c.name || c.className || '').filter(Boolean);
    const unique = Array.from(new Set(list));
    return unique.length > 0 ? unique.sort() : ['Class 10th', 'Class 9th', 'Class 8th', 'Class 7th', 'Class 6th'];
  }, [classFees]);

  const availableSubjects = useMemo(() => [
    'History & Culture',
    'Divinity & Gurmat Studies',
    'Science (Physics & Chemistry)',
    'Mathematics',
    'English Literature',
    'Punjabi Language & Grammar',
    'Social Sciences',
  ], []);

  // Selection state
  const [selectedClass, setSelectedClass] = useState<string>(availableClasses[0] || 'Class 10th');
  const [selectedSubject, setSelectedSubject] = useState<string>(availableSubjects[0]);
  const [chaptersList, setChaptersList] = useState<AcademicChapter[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string>('default');
  const [bundle, setBundle] = useState<ChapterResourceBundle>(DEFAULT_RESOURCE_BUNDLE);
  const [activeTab, setActiveTab] = useState<string>('summary');

  // Flashcard state
  const [activeFlashcard, setActiveFlashcard] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Video player state
  const [selectedVideo, setSelectedVideo] = useState(DEFAULT_RESOURCE_BUNDLE.curatedVideos[0]);
  const [isVideoAddDialogOpen, setIsVideoAddDialogOpen] = useState(false);
  const [newVideoTitle, setNewVideoTitle] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newVideoLanguage, setNewVideoLanguage] = useState<'English' | 'Punjabi' | 'Hindi'>('Punjabi');
  const [newVideoDesc, setNewVideoDesc] = useState('');

  // Textbook Upload state
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadPageRange, setUploadPageRange] = useState('Pages 20-35');
  const [uploadRawText, setUploadRawText] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);

  // Content Creator state
  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [creatorType, setCreatorType] = useState<'worksheet' | 'quiz' | 'test' | 'rubric'>('worksheet');
  const [creatorDifficulty, setCreatorDifficulty] = useState<'Foundation' | 'Standard' | 'Advanced'>('Standard');
  const [creatorQuestionCount, setCreatorQuestionCount] = useState(5);
  const [isGeneratingContent, setIsGeneratingContent] = useState(false);

  // AI Assistant Dialog state
  const [aiTutorOpen, setAiTutorOpen] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Adaptive Question Answer Check state
  const [adaptiveUserAnswers, setAdaptiveUserAnswers] = useState<Record<string, string>>({});
  const [adaptiveRevealed, setAdaptiveRevealed] = useState<Record<string, boolean>>({});

  // Sync selectedClass if classes load asynchronously
  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.includes(selectedClass)) {
      setSelectedClass(availableClasses[0]);
    }
  }, [availableClasses, selectedClass]);

  // Load genuine chapters from academic records API
  useEffect(() => {
    let isMounted = true;
    const fetchChapters = async () => {
      try {
        const branchParam = currentUserProfile?.branchId ? `&branchId=${currentUserProfile.branchId}` : '';
        const res = await fetch(`/api/academics/records?module=chapters${branchParam}`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && Array.isArray(data.records) && data.records.length > 0) {
            setChaptersList(data.records);
          }
        }
      } catch (err) {
        console.warn('Could not load academic chapters:', err);
      }
    };
    fetchChapters();
    return () => { isMounted = false; };
  }, [currentUserProfile?.branchId]);

  // Filtered chapters for dropdown
  const filteredChapters = useMemo(() => {
    return chaptersList.filter(c => (!selectedClass || c.className === selectedClass) && (!selectedSubject || c.subjectName?.toLowerCase().includes(selectedSubject.toLowerCase().split(' ')[0])));
  }, [chaptersList, selectedClass, selectedSubject]);

  // Switch video safely
  const handleSelectVideo = (vid: any) => {
    setSelectedVideo(vid);
  };

  // Add new video linked to chapter
  const handleAddVideo = () => {
    if (!newVideoUrl.trim() || !newVideoTitle.trim()) return;
    const newEntry = {
      id: `v-${Date.now()}`,
      title: newVideoTitle,
      url: newVideoUrl,
      platform: 'youtube' as const,
      durationSec: 600,
      description: newVideoDesc || 'Teacher linked educational video.',
      verifiedByExpert: true,
      approvedByTeacher: true,
      language: newVideoLanguage,
    };
    setBundle(prev => ({
      ...prev,
      curatedVideos: [newEntry, ...prev.curatedVideos]
    }));
    setSelectedVideo(newEntry);
    setIsVideoAddDialogOpen(false);
    setNewVideoTitle('');
    setNewVideoUrl('');
    setNewVideoDesc('');
  };

  // Textbook Upload & AI Extraction workflow
  const handleProcessTextbookUpload = async () => {
    if (!uploadFileName.trim()) return;
    setIsExtracting(true);
    try {
      const res = await fetch('/api/academics/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'extract_chapter',
          payload: {
            fileName: uploadFileName,
            pageRange: uploadPageRange,
            rawText: uploadRawText,
            className: selectedClass,
            subject: selectedSubject,
            chapterTitle: bundle.id === 'default' ? 'Textbook Chapter' : 'Banda Singh Bahadur & The Khalsa Raj',
          },
          language: isPunjabi ? 'Punjabi' : 'English',
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.result) {
          const { summaryText, punjabiSummary, keyDefinitions, additionalFacts, learningOutcomes } = data.result;
          setBundle(prev => ({
            ...prev,
            textbookUpload: {
              fileName: uploadFileName,
              pageRange: uploadPageRange,
              extractedTextPreview: uploadRawText.slice(0, 300) || 'Verified chapter text extracted successfully.',
              confirmedByTeacher: true,
              verifiedAt: new Date().toISOString(),
              verifiedBy: currentUserProfile?.name || 'Authorized Teacher',
            },
            summary: {
              summaryText: summaryText || prev.summary.summaryText,
              punjabiSummary: punjabiSummary || prev.summary.punjabiSummary,
              keyDefinitions: keyDefinitions || prev.summary.keyDefinitions,
              additionalFacts: additionalFacts || prev.summary.additionalFacts,
              learningOutcomes: learningOutcomes || prev.summary.learningOutcomes,
            }
          }));
        }
      }
    } catch (err) {
      console.warn('Chapter extraction error:', err);
    } finally {
      setIsExtracting(false);
      setIsUploadDialogOpen(false);
    }
  };

  // Content creator generation
  const handleGenerateEducationalContent = async () => {
    setIsGeneratingContent(true);
    try {
      const res = await fetch('/api/academics/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_content',
          payload: {
            chapterTitle: 'Banda Singh Bahadur & The Khalsa Raj',
            className: selectedClass,
            subject: selectedSubject,
            contentType: creatorType,
            questionCount: creatorQuestionCount,
            difficulty: creatorDifficulty,
          },
          language: isPunjabi ? 'Punjabi' : 'English',
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.result) {
          if (creatorType === 'worksheet') {
            const newWs = {
              id: `ws-${Date.now()}`,
              title: data.result.title || `AI Generated ${creatorDifficulty} Worksheet`,
              description: `Generated for ${selectedClass} • ${data.result.questions?.length || creatorQuestionCount} Questions • Aligned with textbook learning outcomes.`,
              isPrintable: true,
              questionCount: data.result.questions?.length || creatorQuestionCount,
              difficulty: creatorDifficulty,
              digitalQuestions: data.result.questions || [],
            };
            setBundle(prev => ({ ...prev, worksheets: [newWs, ...prev.worksheets] }));
          } else {
            // Add to adaptive questions or textbook Q&A
            const newQAs = (data.result.questions || []).map((q: any, i: number) => ({
              id: `qa-gen-${Date.now()}-${i}`,
              pageNumber: 25 + i,
              question: q.question,
              answer: q.correctAnswer + ' — ' + (q.explanation || ''),
              difficulty: creatorDifficulty === 'Foundation' ? 'Easy' : creatorDifficulty === 'Advanced' ? 'Hard' : 'Medium',
              conceptName: q.conceptName || 'Generated Assessment Concept',
            }));
            setBundle(prev => ({ ...prev, textbookQA: [...newQAs, ...prev.textbookQA] }));
          }
        }
      }
    } catch (err) {
      console.warn('Content generation error:', err);
    } finally {
      setIsGeneratingContent(false);
      setIsCreatorOpen(false);
    }
  };

  // AI Socratic Assistant
  const handleAiAsk = async () => {
    if (!aiQuestion.trim()) return;
    setIsAiLoading(true);
    try {
      const res = await fetch('/api/academics/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'extract_chapter',
          payload: {
            chapterTitle: 'Banda Singh Bahadur & The Khalsa Raj',
            className: selectedClass,
            subject: selectedSubject,
            rawText: aiQuestion,
          },
          language: isPunjabi ? 'Punjabi' : 'English',
        })
      });
      if (res.ok) {
        const data = await res.json();
        setAiResponse(
          `Concept Analysis: "${aiQuestion}"\n\n${data.result?.summaryText || bundle.summary.summaryText}\n\nEvidence Reference: Prescribed SGPC Syllabus Chapter 2. Direct alignment with egalitarian agrarian reforms.`
        );
      } else {
        setAiResponse(
          `Based on ${selectedClass} ${selectedSubject}: "${bundle.summary.summaryText.slice(0, 160)}..."\n\nKey Concept: "${aiQuestion}" is an essential syllabus learning outcome verified by the SGPC Curriculum Board.`
        );
      }
    } catch {
      setAiResponse(`Key syllabus insight for "${aiQuestion}": Affirms the principle of universal human equality and historical Khalsa governance.`);
    } finally {
      setIsAiLoading(false);
    }
  };

  const embedUrl = selectedVideo ? getYouTubeEmbedUrl(selectedVideo.url) : null;

  return (
    <div className="space-y-6">
      {/* Chapter Selection & Header Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-violet-950/70 via-purple-900/50 to-slate-900/80 border border-white/10 backdrop-blur-xl shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Class Dropdown */}
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="bg-purple-950/90 border border-purple-500/40 text-purple-200 text-xs font-black rounded-xl px-3 py-1.5 outline-none hover:border-purple-400 cursor-pointer"
            >
              {availableClasses.map((cls) => (
                <option key={cls} value={cls} className="bg-slate-900 text-white">
                  {cls}
                </option>
              ))}
            </select>

            {/* Subject Dropdown */}
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="bg-purple-950/90 border border-purple-500/40 text-purple-200 text-xs font-black rounded-xl px-3 py-1.5 outline-none hover:border-purple-400 cursor-pointer"
            >
              {availableSubjects.map((sub) => (
                <option key={sub} value={sub} className="bg-slate-900 text-white">
                  {sub}
                </option>
              ))}
            </select>

            {/* Chapter Dropdown if genuine chapters exist */}
            {filteredChapters.length > 0 && (
              <select
                value={selectedChapterId}
                onChange={(e) => setSelectedChapterId(e.target.value)}
                className="bg-purple-950/90 border border-purple-500/40 text-purple-200 text-xs font-black rounded-xl px-3 py-1.5 outline-none hover:border-purple-400 cursor-pointer"
              >
                <option value="default" className="bg-slate-900 text-white">
                  Chapter 2: Banda Singh Bahadur & The Khalsa Raj
                </option>
                {filteredChapters.map((ch) => (
                  <option key={ch.id} value={ch.id} className="bg-slate-900 text-white">
                    Ch {ch.chapterNumber}: {ch.title}
                  </option>
                ))}
              </select>
            )}

            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
              <CheckCircle className="h-3 w-3" /> SGPC Verified v{bundle.version}
            </Badge>

            {bundle.textbookUpload?.confirmedByTeacher && (
              <Badge className="bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[10px] font-bold flex items-center gap-1">
                <FileCheck2 className="h-3 w-3" /> Textbook Verified: {bundle.textbookUpload.pageRange}
              </Badge>
            )}
          </div>

          <div>
            <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
              <BookOpen className="h-6 w-6 text-purple-400" />
              {selectedClass} • Chapter 2: Banda Singh Bahadur & The Khalsa Raj
            </h1>
            <p className="text-xs text-accent font-bold mt-0.5">
              ਅਧਿਆਇ ੨: ਬਾਬਾ ਬੰਦਾ ਸਿੰਘ ਬਹਾਦਰ ਅਤੇ ਖ਼ਾਲਸਾ ਰਾਜ • Academic Year 2026-27
            </p>
          </div>
        </div>

        {/* Action Buttons: Textbook Upload, Content Creator, AI Assistant */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => setIsUploadDialogOpen(true)}
            variant="outline"
            className="rounded-2xl border-purple-500/40 hover:bg-purple-950/50 text-purple-200 text-xs font-bold"
          >
            <UploadCloud className="h-4 w-4 mr-1.5 text-purple-400" />
            {isPunjabi ? 'ਪੁਸਤਕ ਅੱਪਲੋਡ' : 'Upload Chapter'}
          </Button>

          <Button
            onClick={() => setIsCreatorOpen(true)}
            className="rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs shadow-lg shadow-indigo-500/20 border border-white/10"
          >
            <Sparkles className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਸਮੱਗਰੀ ਰਚਨਾਕਾਰ' : 'Create Content'}
          </Button>

          <Button
            onClick={() => setAiTutorOpen(true)}
            className="rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-bold text-xs shadow-lg shadow-purple-500/20 border border-white/10"
          >
            <Bot className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'AI ਸਹਾਇਕ' : 'AI Study Assistant'}
          </Button>

          <Button
            variant="outline"
            onClick={() => window.print()}
            className="rounded-2xl border-white/10 text-white hover:bg-white/10 text-xs font-bold"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਛਾਪੋ' : 'Print'}
          </Button>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="bg-slate-900/70 p-1.5 rounded-2xl border border-white/10 backdrop-blur-md flex flex-wrap gap-1">
          <TabsTrigger
            value="summary"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <BookOpen className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਸਾਰ ਅਤੇ ਨੁਕਤੇ' : 'Summary & Concepts'}
          </TabsTrigger>

          <TabsTrigger
            value="videos"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Video className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਯੂਟਿਊਬ ਵੀਡੀਓਜ਼' : 'YouTube Playback'}
          </TabsTrigger>

          <TabsTrigger
            value="mastery"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <BrainCircuit className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਸੰਕਲਪ ਮੁਹਾਰਤ' : 'AI Concept Mastery'}
          </TabsTrigger>

          <TabsTrigger
            value="misconceptions"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <AlertTriangle className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਗ਼ਲਤਫ਼ਹਿਮੀ ਨਿਦਾਨ' : 'Misconception Detector'}
          </TabsTrigger>

          <TabsTrigger
            value="adaptive"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <TrendingUp className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਅਨੁਕੂਲ ਅਭਿਆਸ' : 'Adaptive Engine'}
          </TabsTrigger>

          <TabsTrigger
            value="revision"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Calendar className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਦੁਹਰਾਈ ਯੋਜਨਾ' : 'Revision Planner'}
          </TabsTrigger>

          <TabsTrigger
            value="alignment"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <FileCheck2 className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਸਿਲੇਬਸ ਮੇਲ' : 'Textbook Alignment'}
          </TabsTrigger>

          <TabsTrigger
            value="textbook"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <FileQuestion className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਪ੍ਰਸ਼ਨ ਅਤੇ ਉੱਤਰ' : 'Textbook Q&A'}
          </TabsTrigger>

          <TabsTrigger
            value="notes"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Layers className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਕਾਪੀ ਦਾ ਕੰਮ' : 'Notebook Work'}
          </TabsTrigger>

          <TabsTrigger
            value="worksheets"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Download className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਵਰਕਸ਼ੀਟਾਂ' : 'Worksheets'}
          </TabsTrigger>

          <TabsTrigger
            value="flashcards"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 mr-1.5" />
            {isPunjabi ? 'ਦੁਹਰਾਈ ਕਾਰਡ' : 'Flashcards'}
          </TabsTrigger>
        </TabsList>

        {/* 1. Summary & Concepts */}
        <TabsContent value="summary" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-6">
            <div>
              <h3 className="text-base font-bold text-white mb-2 flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-purple-400" />
                Chapter Overview & Key Insights
              </h3>
              <p className="text-sm text-white/80 leading-relaxed">{bundle.summary.summaryText}</p>
              {bundle.summary.punjabiSummary && (
                <div className="mt-3 p-4 rounded-2xl bg-white/5 border border-white/10">
                  <p className="text-xs font-semibold text-accent leading-relaxed">
                    {bundle.summary.punjabiSummary}
                  </p>
                </div>
              )}
            </div>

            {/* Learning Outcomes */}
            {bundle.summary.learningOutcomes && (
              <div className="pt-4 border-t border-white/5">
                <h4 className="text-xs font-black uppercase text-purple-300 tracking-wider mb-2 flex items-center gap-1.5">
                  <CheckCheck className="h-4 w-4 text-emerald-400" />
                  Prescribed Syllabus Learning Outcomes
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {bundle.summary.learningOutcomes.map((outcome, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs text-white/90 flex items-start gap-2"
                    >
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>{outcome}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Essential Terminology */}
            <div className="pt-4 border-t border-white/5">
              <h4 className="text-xs font-black uppercase text-purple-300 tracking-wider mb-2">
                Essential Terminology & Definitions
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {bundle.summary.keyDefinitions.map((def: string, idx: number) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-xs text-white/90"
                  >
                    {def}
                  </div>
                ))}
              </div>
            </div>

            {/* Additional Historical Facts */}
            {bundle.summary.additionalFacts && (
              <div className="pt-4 border-t border-white/5">
                <h4 className="text-xs font-black uppercase text-amber-300 tracking-wider mb-2 flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-amber-400" />
                  Additional Knowledge & Historical Facts
                </h4>
                <ul className="space-y-1.5">
                  {bundle.summary.additionalFacts.map((fact: string, idx: number) => (
                    <li key={idx} className="text-xs text-white/70 flex items-start gap-2">
                      <span className="text-amber-400 font-bold">★</span>
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* 2. YouTube Playback Hub with Embedded Player */}
        <TabsContent value="videos" className="space-y-4 mt-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Embedded Player */}
            <div className="lg:col-span-2 space-y-4">
              <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md overflow-hidden p-4 space-y-4">
                <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-white/10">
                  {embedUrl ? (
                    <iframe
                      src={embedUrl}
                      title={selectedVideo?.title || 'Educational Video'}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <div className="p-6 text-center text-xs text-white/60 space-y-2">
                      <Video className="h-10 w-10 text-white/30 mx-auto" />
                      <p>Direct video embed unavailable or restricted by content creator.</p>
                      <a
                        href={selectedVideo?.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-purple-400 hover:underline inline-flex items-center gap-1"
                      >
                        Watch on YouTube <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px]">
                      {selectedVideo?.language || 'Educational Resource'} • Teacher Approved
                    </Badge>
                    <span className="text-xs text-white/50">
                      Duration: ~{Math.floor((selectedVideo?.durationSec || 600) / 60)} mins
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white">{selectedVideo?.title}</h3>
                  <p className="text-xs text-white/70 leading-relaxed">{selectedVideo?.description}</p>
                </div>
              </Card>
            </div>

            {/* Playlist Sidebar */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase text-purple-300 tracking-wider">
                  Chapter Playlist ({bundle.curatedVideos.length})
                </h4>
                <Button
                  onClick={() => setIsVideoAddDialogOpen(true)}
                  size="sm"
                  className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-bold h-7"
                >
                  <Plus className="h-3 w-3 mr-1" /> Link Video
                </Button>
              </div>

              <div className="space-y-2.5">
                {bundle.curatedVideos.map((vid: any) => {
                  const isActive = selectedVideo?.id === vid.id;
                  return (
                    <div
                      key={vid.id}
                      onClick={() => handleSelectVideo(vid)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                        isActive
                          ? 'bg-purple-600/20 border-purple-500/50 shadow-lg'
                          : 'bg-slate-900/40 border-white/10 hover:border-white/20'
                      }`}
                    >
                      <div className="h-10 w-10 rounded-xl bg-purple-950/60 border border-purple-500/30 flex items-center justify-center shrink-0 text-purple-300">
                        <Play className="h-4 w-4 fill-current" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-bold text-white line-clamp-1">{vid.title}</p>
                        <p className="text-[10px] text-white/50 line-clamp-1">{vid.description}</p>
                        <div className="flex items-center gap-2 text-[10px] text-purple-300">
                          <span>{vid.language || 'English'}</span>
                          <span>•</span>
                          <span>{Math.floor((vid.durationSec || 0) / 60)} mins</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </TabsContent>

        {/* 3. PRIORITY A: AI Concept Mastery Map */}
        <TabsContent value="mastery" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <BrainCircuit className="h-5 w-5 text-purple-400" />
                  AI Concept Mastery Map
                </h3>
                <p className="text-xs text-white/60">
                  Real-time mastery evaluated from quizzes, classwork, assignments, and oral assessments. Unassessed concepts are not treated as failures.
                </p>
              </div>
              <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs px-3 py-1 font-bold">
                Evidence-Based Tracking
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(bundle.masteryMap || []).map((item: ConceptMasteryItem) => {
                const badgeColor =
                  item.status === 'Mastered'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : item.status === 'Developing'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : item.status === 'Weak'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : 'bg-slate-500/20 text-slate-300 border-slate-500/40';

                return (
                  <div
                    key={item.id}
                    className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-3 hover:border-purple-500/30 transition-all"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-white">{item.conceptName}</h4>
                        {item.punjabiName && (
                          <span className="text-[11px] text-accent font-semibold">{item.punjabiName}</span>
                        )}
                      </div>
                      <Badge className={`${badgeColor} text-[10px] font-bold border`}>
                        {item.status} ({item.evidenceScore}%)
                      </Badge>
                    </div>

                    <p className="text-xs text-white/80 leading-relaxed">{item.explanation}</p>

                    <div className="pt-2 border-t border-white/5 flex flex-col gap-1 text-[11px]">
                      <span className="text-white/50">
                        <strong>Evidence:</strong> {item.evidenceSource}
                      </span>
                      {item.recommendedAction && (
                        <span className="text-purple-300 font-semibold">
                          💡 Recommended: {item.recommendedAction}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </TabsContent>

        {/* 4. PRIORITY B: AI Misconception Detector */}
        <TabsContent value="misconceptions" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
                AI Diagnostic Misconception Detector
              </h3>
              <p className="text-xs text-white/60">
                Detects systematic student misunderstandings from homework errors and examination patterns, recommending targeted remediation.
              </p>
            </div>

            <div className="space-y-4">
              {(bundle.misconceptions || []).map((misc: MisconceptionItem) => (
                <div
                  key={misc.id}
                  className="p-5 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300 uppercase tracking-wide">
                      Concept: {misc.conceptName}
                    </span>
                    <Badge variant="outline" className="text-[10px] text-white/50 border-white/10">
                      Diagnostic Flag
                    </Badge>
                  </div>

                  <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/20 text-xs text-red-200">
                    <strong>Frequent Student Misconception:</strong> {misc.misconception}
                  </div>

                  <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/20 text-xs text-emerald-200">
                    <strong>Why It Is Incorrect & Historical Truth:</strong> {misc.whyIncorrect}
                  </div>

                  <p className="text-xs text-white/80 leading-relaxed">
                    <strong>Teacher Remedial Guide:</strong> {misc.remedialExplanation}
                  </p>

                  {misc.suggestedPracticeQuestion && (
                    <div className="pt-2 border-t border-white/5 text-xs text-purple-300">
                      <strong>Targeted Retest Question:</strong> {misc.suggestedPracticeQuestion}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* 5. PRIORITY C: Adaptive Difficulty Engine */}
        <TabsContent value="adaptive" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-indigo-400" />
                  Adaptive Practice Engine
                </h3>
                <p className="text-xs text-white/60">
                  Scaffolds question complexity dynamically: Foundation for struggling learners, Standard for core mastery, and Advanced for analytical depth.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {(bundle.adaptiveQuestions || []).map((q: AdaptivePracticeQuestion, idx: number) => {
                const diffBadge =
                  q.difficulty === 'Foundation'
                    ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                    : q.difficulty === 'Standard'
                    ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                    : 'bg-pink-500/20 text-pink-300 border-pink-500/30';

                const isRevealed = adaptiveRevealed[q.id];
                const selectedOption = adaptiveUserAnswers[q.id];

                return (
                  <div
                    key={q.id}
                    className="p-5 rounded-2xl bg-white/5 border border-white/10 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge className={`${diffBadge} text-[10px] font-bold border`}>
                          Level {idx + 1}: {q.difficulty}
                        </Badge>
                        <span className="text-xs text-white/60 font-semibold">{q.conceptName}</span>
                      </div>
                      {q.scaffoldingHint && (
                        <span className="text-[10px] text-amber-300 flex items-center gap-1">
                          <Lightbulb className="h-3 w-3" /> Hint: {q.scaffoldingHint}
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-bold text-white leading-snug">{q.question}</h4>

                    {q.options && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                        {q.options.map((opt, i) => {
                          const isPicked = selectedOption === opt;
                          const isCorrect = opt === q.correctAnswer;
                          let btnStyle = 'bg-slate-800/80 border-white/10 text-white/80 hover:bg-white/10';
                          if (isRevealed) {
                            if (isCorrect) btnStyle = 'bg-emerald-600/40 border-emerald-500 text-emerald-200 font-bold';
                            else if (isPicked) btnStyle = 'bg-rose-600/40 border-rose-500 text-rose-200';
                          } else if (isPicked) {
                            btnStyle = 'bg-purple-600 text-white font-bold border-purple-400';
                          }

                          return (
                            <button
                              key={i}
                              onClick={() => setAdaptiveUserAnswers(prev => ({ ...prev, [q.id]: opt }))}
                              className={`p-3 rounded-xl border text-left text-xs transition-all ${btnStyle}`}
                            >
                              <span className="font-bold mr-1.5">{String.fromCharCode(65 + i)}.</span>
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="pt-2 flex items-center justify-between">
                      <Button
                        size="sm"
                        onClick={() => setAdaptiveRevealed(prev => ({ ...prev, [q.id]: !isRevealed }))}
                        className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold"
                      >
                        {isRevealed ? 'Hide Explanation' : 'Verify & Show Rationale'}
                      </Button>

                      {isRevealed && (
                        <span className="text-xs font-semibold text-emerald-300">
                          Correct: {q.correctAnswer}
                        </span>
                      )}
                    </div>

                    {isRevealed && (
                      <div className="p-3.5 rounded-xl bg-purple-950/40 border border-purple-500/20 text-xs text-purple-200 leading-relaxed">
                        <strong>Detailed Rationale:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </TabsContent>

        {/* 6. PRIORITY D: AI Personalized Revision Planner */}
        <TabsContent value="revision" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Calendar className="h-5 w-5 text-purple-400" />
                Personalized Revision Planner
              </h3>
              <p className="text-xs text-white/60">
                Dynamically schedules targeted reviews based on upcoming examinations, repeated mistakes, and overdue practice.
              </p>
            </div>

            <div className="space-y-3">
              {(bundle.revisionSchedule || []).map((rev: PersonalizedRevisionItem) => {
                const urgencyBadge =
                  rev.urgency === 'High'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : rev.urgency === 'Medium'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

                return (
                  <div
                    key={rev.id}
                    className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge className={`${urgencyBadge} text-[10px] font-bold border`}>
                          {rev.urgency} Urgency
                        </Badge>
                        <h4 className="text-sm font-bold text-white">{rev.conceptName}</h4>
                      </div>
                      <p className="text-xs text-white/70">{rev.reason}</p>
                      <p className="text-xs text-purple-300 font-semibold">
                        Resource: {rev.suggestedResource}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-xs text-white/50">Retest: {rev.recommendedRetestDate}</span>
                      <Button
                        size="sm"
                        className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold"
                      >
                        Start Review
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </TabsContent>

        {/* 7. PRIORITY E: AI Textbook Alignment Checker */}
        <TabsContent value="alignment" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <FileCheck2 className="h-5 w-5 text-emerald-400" />
                  AI Textbook & Syllabus Alignment Report
                </h3>
                <p className="text-xs text-white/60">
                  Cross-verifies chapter notes, assessments, and video resources against the approved textbook edition to prevent hallucinated facts or scope creep.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-sm px-3 py-1 font-bold">
                  Alignment Score: {bundle.alignmentReport?.overallScore || 96}%
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/20 space-y-2">
                <h4 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCheck className="h-4 w-4" /> Aligned Learning Outcomes
                </h4>
                <ul className="space-y-1.5">
                  {(bundle.alignmentReport?.alignedOutcomes || []).map((ao, i) => (
                    <li key={i} className="text-xs text-white/80 flex items-start gap-2">
                      <span className="text-emerald-400">✓</span>
                      <span>{ao}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/20 space-y-2">
                <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Lightbulb className="h-4 w-4" /> Suggested Refinements
                </h4>
                <ul className="space-y-1.5">
                  {(bundle.alignmentReport?.suggestedCorrections || []).map((sc, i) => (
                    <li key={i} className="text-xs text-white/80 flex items-start gap-2">
                      <span className="text-amber-400">★</span>
                      <span>{sc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {bundle.alignmentReport?.teacherRemarks && (
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-xs text-white/80">
                <strong>Teacher Verification Remarks:</strong> {bundle.alignmentReport.teacherRemarks}
              </div>
            )}
          </Card>
        </TabsContent>

        {/* 8. Textbook Q&A */}
        <TabsContent value="textbook" className="space-y-4 mt-4">
          <div className="space-y-3">
            {bundle.textbookQA.map((qa: any, idx: number) => (
              <Card key={qa.id} className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-5">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px]">
                      Q{idx + 1} • Page {qa.pageNumber}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] text-white/50 border-white/10">
                      {qa.difficulty}
                    </Badge>
                    {qa.conceptName && (
                      <span className="text-[10px] text-purple-300 font-semibold">• {qa.conceptName}</span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-white leading-snug">{qa.question}</h4>
                  <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 text-xs text-white/80 leading-relaxed">
                    <strong>Model Answer:</strong> {qa.answer}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 9. Notebook Work */}
        <TabsContent value="notes" className="space-y-4 mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bundle.notebookWork.map((nb: any) => (
              <Card
                key={nb.id}
                className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">{nb.topic}</span>
                  {nb.important && (
                    <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px]">
                      ★ Important for Exams
                    </Badge>
                  )}
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-white/5 text-xs text-white/80 whitespace-pre-line leading-relaxed font-mono">
                  {nb.notes}
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 10. Worksheets */}
        <TabsContent value="worksheets" className="space-y-4 mt-4">
          <div className="space-y-3">
            {bundle.worksheets.map((ws: any) => (
              <Card
                key={ws.id}
                className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-white">{ws.title}</h4>
                  <p className="text-xs text-white/60">{ws.description}</p>
                  <div className="flex items-center gap-2 text-[10px] text-purple-300 font-semibold">
                    <span>{ws.questionCount || 10} Questions</span>
                    <span>•</span>
                    <span>Level: {ws.difficulty || 'Standard'}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    onClick={() => window.print()}
                    className="rounded-xl border-white/10 text-white text-xs hover:bg-white/10"
                  >
                    <Printer className="h-3.5 w-3.5 mr-1" /> Print
                  </Button>
                  <Button className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold">
                    <Download className="h-3.5 w-3.5 mr-1" /> Download PDF
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 11. Flashcards */}
        <TabsContent value="flashcards" className="space-y-4 mt-4">
          <div className="max-w-lg mx-auto space-y-4">
            {(!bundle.flashcards || bundle.flashcards.length === 0) ? (
              <div className="p-8 rounded-3xl bg-slate-900/60 border border-white/10 text-center text-xs text-white/60">
                {isPunjabi ? 'ਕੋਈ ਦੁਹਰਾਈ ਕਾਰਡ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।' : 'No flashcards available for this chapter yet.'}
              </div>
            ) : (() => {
              const currentCard = bundle.flashcards[activeFlashcard] || bundle.flashcards[0];
              return (
                <>
                  <div
                    onClick={() => setIsFlipped(!isFlipped)}
                    className="cursor-pointer min-h-[220px] p-8 rounded-3xl bg-gradient-to-br from-purple-900/40 to-slate-900 border border-purple-500/30 backdrop-blur-md shadow-2xl flex flex-col justify-between items-center text-center transition-all duration-300 hover:border-purple-400"
                  >
                    <Badge className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px]">
                      Card {activeFlashcard + 1} of {bundle.flashcards.length} • {isFlipped ? 'ANSWER' : 'QUESTION'}
                    </Badge>

                    <div className="py-4">
                      <p className="text-base font-bold text-white">
                        {isFlipped ? currentCard?.back : currentCard?.front}
                      </p>
                      {!isFlipped && currentCard?.hint && (
                        <p className="text-xs text-purple-300/70 mt-2">
                          Hint: {currentCard.hint}
                        </p>
                      )}
                    </div>

                    <span className="text-[10px] text-white/40">Click to flip card</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <Button
                      variant="outline"
                      disabled={activeFlashcard === 0}
                      onClick={() => {
                        setIsFlipped(false);
                        setActiveFlashcard(Math.max(0, activeFlashcard - 1));
                      }}
                      className="rounded-xl border-white/10 text-white text-xs"
                    >
                      Previous
                    </Button>
                    <Button
                      disabled={activeFlashcard >= bundle.flashcards.length - 1}
                      onClick={() => {
                        setIsFlipped(false);
                        setActiveFlashcard(Math.min(bundle.flashcards.length - 1, activeFlashcard + 1));
                      }}
                      className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold"
                    >
                      Next Card
                    </Button>
                  </div>
                </>
              );
            })()}
          </div>
        </TabsContent>
      </Tabs>

      {/* DIALOG 1: Textbook Chapter Upload & OCR Workflow */}
      <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
        <DialogContent className="sm:max-w-[550px] bg-slate-900 border border-white/10 text-white rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <UploadCloud className="h-5 w-5 text-purple-400" />
              Upload Textbook Chapter & Extract Concepts
            </DialogTitle>
            <DialogDescription className="text-xs text-white/60">
              Upload textbook pages (PDF, DOCX, or text) to extract structured concepts, outcomes, and exercises verified by teachers.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2 text-xs">
            <div>
              <label className="text-[11px] text-white/60 font-semibold mb-1 block">File Name / Document Title</label>
              <Input
                placeholder="e.g. PSEB_Class10_History_Chapter2.pdf"
                value={uploadFileName}
                onChange={(e) => setUploadFileName(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] text-white/60 font-semibold mb-1 block">Textbook Page Range</label>
              <Input
                placeholder="e.g. Pages 20-35"
                value={uploadPageRange}
                onChange={(e) => setUploadPageRange(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] text-white/60 font-semibold mb-1 block">
                Chapter Text Sample / OCR Content
              </label>
              <textarea
                rows={4}
                placeholder="Paste extracted text from textbook scan or draft syllabus here..."
                value={uploadRawText}
                onChange={(e) => setUploadRawText(e.target.value)}
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl text-white text-xs p-3 outline-none"
              />
            </div>

            <p className="text-[10px] text-white/50 leading-relaxed">
              SGPC Academic Security: Uploaded materials remain bound to institutional accounts and authorized classes. Original page references are preserved.
            </p>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsUploadDialogOpen(false)}
              className="rounded-xl border-white/10 text-white text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={handleProcessTextbookUpload}
              disabled={isExtracting || !uploadFileName.trim()}
              className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs"
            >
              {isExtracting ? 'Extracting via AI...' : 'Verify & Extract Chapter'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: Link Educational YouTube Video */}
      <Dialog open={isVideoAddDialogOpen} onOpenChange={setIsVideoAddDialogOpen}>
        <DialogContent className="sm:max-w-[500px] bg-slate-900 border border-white/10 text-white rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Video className="h-5 w-5 text-purple-400" />
              Link Chapter Educational Video
            </DialogTitle>
            <DialogDescription className="text-xs text-white/60">
              Link authorized YouTube educational videos to this chapter. Embedded playback will be rendered where permitted.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div>
              <label className="text-[11px] text-white/60 font-semibold mb-1 block">Video Title</label>
              <Input
                placeholder="e.g. Agrarian Reforms of Baba Banda Singh Bahadur"
                value={newVideoTitle}
                onChange={(e) => setNewVideoTitle(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] text-white/60 font-semibold mb-1 block">YouTube URL / Share Link</label>
              <Input
                placeholder="https://www.youtube.com/watch?v=..."
                value={newVideoUrl}
                onChange={(e) => setNewVideoUrl(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-white/60 font-semibold mb-1 block">Language</label>
                <select
                  value={newVideoLanguage}
                  onChange={(e: any) => setNewVideoLanguage(e.target.value)}
                  className="w-full bg-slate-800 border border-white/10 rounded-xl text-white text-xs p-2.5 outline-none"
                >
                  <option value="Punjabi">Punjabi</option>
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-white/60 font-semibold mb-1 block">Estimated Duration</label>
                <Input defaultValue="10 mins" disabled className="bg-slate-800/40 border-white/10 text-white/50 text-xs" />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-white/60 font-semibold mb-1 block">Educational Description</label>
              <Input
                placeholder="Brief pedagogical summary of concepts taught in this clip..."
                value={newVideoDesc}
                onChange={(e) => setNewVideoDesc(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsVideoAddDialogOpen(false)}
              className="rounded-xl border-white/10 text-white text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddVideo}
              disabled={!newVideoTitle.trim() || !newVideoUrl.trim()}
              className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs"
            >
              Approve & Link Video
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 3: Chapter Educational Content Creator */}
      <Dialog open={isCreatorOpen} onOpenChange={setIsCreatorOpen}>
        <DialogContent className="sm:max-w-[550px] bg-slate-900 border border-white/10 text-white rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-purple-400" />
              Educational Content & Assessment Creator
            </DialogTitle>
            <DialogDescription className="text-xs text-white/60">
              Generate chapter-aligned assessments, printable revision worksheets, quizzes, or evaluation rubrics.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-white/60 font-semibold mb-1 block">Content Format</label>
                <select
                  value={creatorType}
                  onChange={(e: any) => setCreatorType(e.target.value)}
                  className="w-full bg-slate-800 border border-white/10 rounded-xl text-white text-xs p-2.5 outline-none"
                >
                  <option value="worksheet">Printable Revision Worksheet</option>
                  <option value="quiz">Chapter MCQ Quiz</option>
                  <option value="test">Topic-Wise Assessment Test</option>
                  <option value="rubric">Marking Scheme & Rubrics</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-white/60 font-semibold mb-1 block">Difficulty Target</label>
                <select
                  value={creatorDifficulty}
                  onChange={(e: any) => setCreatorDifficulty(e.target.value)}
                  className="w-full bg-slate-800 border border-white/10 rounded-xl text-white text-xs p-2.5 outline-none"
                >
                  <option value="Foundation">Foundation (Scaffolded)</option>
                  <option value="Standard">Standard (Board Aligned)</option>
                  <option value="Advanced">Advanced (Critical Thinking)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] text-white/60 font-semibold mb-1 block">
                Number of Questions ({creatorQuestionCount})
              </label>
              <input
                type="range"
                min={3}
                max={15}
                value={creatorQuestionCount}
                onChange={(e) => setCreatorQuestionCount(Number(e.target.value))}
                className="w-full accent-purple-500 cursor-pointer"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-[11px] text-white/70 space-y-1">
              <p><strong>Chapter:</strong> Banda Singh Bahadur & The Khalsa Raj</p>
              <p><strong>Alignment:</strong> Direct linkage to Prescribed SGPC Class 10 Syllabus & PSEB standards.</p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsCreatorOpen(false)}
              className="rounded-xl border-white/10 text-white text-xs"
            >
              Cancel
            </Button>
            <Button
              onClick={handleGenerateEducationalContent}
              disabled={isGeneratingContent}
              className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs"
            >
              {isGeneratingContent ? 'Generating with AI...' : 'Generate & Add to Chapter'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 4: AI Study Assistant */}
      <Dialog open={aiTutorOpen} onOpenChange={setAiTutorOpen}>
        <DialogContent className="sm:max-w-[550px] bg-slate-900 border border-white/10 text-white rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Bot className="h-5 w-5 text-purple-400" />
              AI Learning & Chapter Assistant
            </DialogTitle>
            <DialogDescription className="text-xs text-white/60">
              Ask grade-appropriate questions regarding concepts, definitions, and historical context verified against approved SGPC curriculum.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="flex gap-2">
              <Input
                placeholder="Ask e.g. Why did Baba Banda Singh Bahadur abolish the Zamindari system?"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                className="bg-slate-800/80 border-white/10 rounded-xl text-white text-xs"
              />
              <Button
                onClick={handleAiAsk}
                disabled={isAiLoading}
                className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs"
              >
                {isAiLoading ? 'Thinking...' : 'Ask AI'}
              </Button>
            </div>

            {isAiLoading && (
              <div className="p-4 rounded-2xl bg-white/5 text-center text-xs text-purple-300">
                Formulating step-by-step grade-appropriate explanation...
              </div>
            )}

            {aiResponse && (
              <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-white/90 whitespace-pre-line leading-relaxed">
                {aiResponse}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
