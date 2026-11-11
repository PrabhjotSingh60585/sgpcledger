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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { getOrderedClassList } from '@/lib/class-order-helper';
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
  FileCheck2,
  ArrowLeft,
  GraduationCap,
  Clock,
  ChevronRight,
  BookMarked,
  HelpCircle,
  PenTool,
  Award,
  Compass,
  Users,
  Target,
  Search,
  Bookmark,
  BookmarkCheck,
  Pin,
  PinOff,
} from 'lucide-react';
import {
  AcademicChapter,
  ChapterResourceBundle,
  AcademicMaterialType,
  AcademicUploadedMaterial,
  ConceptMasteryItem,
  MisconceptionItem,
  AdaptivePracticeQuestion,
  PersonalizedRevisionItem,
  LearningGroupTier,
} from '@/lib/types';
import { LearningGroupsManager } from '@/components/academics/learning-groups-manager';
import { AcademicExportDropdown } from '@/components/academics/academic-export-dialog';
import { useAuth } from '@/firebase/provider';
import { generateFirebaseAIJson, generateFirebaseAIText } from '@/lib/firebase-ai';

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

// Canonical syllabus chapters catalog for immediate selection when cloud records are being established
const PRESCRIBED_SYLLABUS_CATALOG: Record<string, { number: number; title: string; punjabiTitle: string; description: string; hours: number; progress: number }[]> = {
  'History & Culture': [
    { number: 1, title: 'Physical Features of Punjab & Their Influence', punjabiTitle: 'ਪੰਜਾਬ ਦੀਆਂ ਭੂਗੋਲਿਕ ਵਿਸ਼ੇਸ਼ਤਾਵਾਂ ਅਤੇ ਪ੍ਰਭਾਵ', description: 'Geographical boundaries, rivers, passes, and their strategic impact on historic events.', hours: 8, progress: 0 },
    { number: 2, title: 'Banda Singh Bahadur & The Khalsa Raj', punjabiTitle: 'ਬਾਬਾ ਬੰਦਾ ਸਿੰਘ ਬਹਾਦਰ ਅਤੇ ਖ਼ਾਲਸਾ ਰਾਜ', description: 'Sovereign governance at Lohgarh, abolition of Zamindari system, and agrarian liberation.', hours: 12, progress: 0 },
    { number: 3, title: 'Dal Khalsa & The Sikh Misl Period', punjabiTitle: 'ਦਲ ਖ਼ਾਲਸਾ ਅਤੇ ਸਿੱਖ ਮਿਸਲਾਂ ਦਾ ਕਾਲ', description: 'Organization of 12 Misls, Gurmatta resolutions at Amritsar, and defense against invasions.', hours: 10, progress: 0 },
    { number: 4, title: 'Sovereignty Under Maharaja Ranjit Singh', punjabiTitle: 'ਮਹਾਰਾਜਾ ਰਣਜੀਤ ਸਿੰਘ ਦਾ ਸ਼ਾਸਨ ਕਾਲ', description: 'Secular administration, modernization of Fauj-i-Khas, and Golden Temple beautification.', hours: 14, progress: 0 },
  ],
  'Divinity & Gurmat Studies': [
    { number: 1, title: 'Sikh Rehat Maryada & Nitnem Fundamentals', punjabiTitle: 'ਸਿੱਖ ਰਹਿਤ ਮਰਯਾਦਾ ਅਤੇ ਨਿਤਨੇਮ', description: 'Ethical conduct, daily spiritual discipline, and sacred Banis of the Gurus.', hours: 10, progress: 0 },
    { number: 2, title: 'Martyrdom & Principles of Guru Tegh Bahadur Ji', punjabiTitle: 'ਗੁਰੂ ਤੇਗ ਬਹਾਦਰ ਜੀ ਦੀ ਸ਼ਹਾਦਤ', description: 'Universal human rights, freedom of conscience, and supreme sacrifice at Delhi.', hours: 12, progress: 0 },
    { number: 3, title: 'Creation of the Khalsa (Vaisakhi 1699)', punjabiTitle: 'ਖ਼ਾਲਸਾ ਸਾਜਨਾ ਦਿਵਸ (ਵੈਸਾਖੀ ੧੬੯੯)', description: 'Anandpur Sahib gathering, Panj Pyare, Khande Di Pahul, and equality declaration.', hours: 14, progress: 0 },
  ],
  'Science (Physics & Chemistry)': [
    { number: 1, title: 'Chemical Reactions and Equations', punjabiTitle: 'ਰਸਾਇਣਿਕ ਕਿਰਿਆਵਾਂ ਅਤੇ ਸਮੀਕਰਨਾਂ', description: 'Types of chemical reactions, balancing equations, and oxidation-reduction in daily life.', hours: 10, progress: 0 },
    { number: 2, title: 'Acids, Bases and Salts', punjabiTitle: 'ਤੇਜ਼ਾਬ, ਖਾਰ ਅਤੇ ਲੂਣ', description: 'pH scale, indicator testing, chemical properties of salts, and laboratory reactions.', hours: 12, progress: 0 },
    { number: 3, title: 'Light: Reflection and Refraction', punjabiTitle: 'ਪ੍ਰਕਾਸ਼: ਪਰਾਵਰਤਨ ਅਤੇ ਅਪਵਰਤਨ', description: 'Spherical mirrors, lens formula, refraction index, and optical diagrams.', hours: 14, progress: 0 },
  ],
  'Mathematics': [
    { number: 1, title: 'Real Numbers & Fundamental Theorem of Arithmetic', punjabiTitle: 'ਵਾਸਤਵਿਕ ਸੰਖਿਆਵਾਂ', description: 'Euclid division lemma, prime factorisation, and proving irrationality of numbers.', hours: 8, progress: 0 },
    { number: 2, title: 'Polynomials & Quadratic Equations', punjabiTitle: 'ਬਹੁਪਦ ਅਤੇ ਦੋ-ਘਾਤੀ ਸਮੀਕਰਨਾਂ', description: 'Geometric meaning of zeroes, factorization, and quadratic formula applications.', hours: 12, progress: 0 },
    { number: 3, title: 'Arithmetic Progressions (AP)', punjabiTitle: 'ਅੰਕਗਣਿਤਿਕ ਲੜੀਆਂ (AP)', description: 'Finding the nth term, sum of first n terms, and practical word problem applications.', hours: 10, progress: 0 },
  ],
  'English Literature': [
    { number: 1, title: 'A Letter to God (Lencho’s Faith)', punjabiTitle: 'ਪਰਮਾਤਮਾ ਨੂੰ ਚਿੱਠੀ', description: 'Unwavering faith, postmaster compassion, and irony in human perceptions.', hours: 8, progress: 0 },
    { number: 2, title: 'Nelson Mandela: Long Walk to Freedom', punjabiTitle: 'ਨੈਲਸਨ ਮੰਡੇਲਾ: ਆਜ਼ਾਦੀ ਦਾ ਸੰਘਰਸ਼', description: 'Inauguration address, courage over fear, and human dignity against apartheid.', hours: 10, progress: 0 },
    { number: 3, title: 'Two Stories about Flying', punjabiTitle: 'ਉਡਾਣ ਦੀਆਂ ਦੋ ਕਹਾਣੀਆਂ', description: 'The First Flight of the seagull and Black Aeroplane mystery in storm clouds.', hours: 8, progress: 0 },
  ],
  'Punjabi Language & Grammar': [
    { number: 1, title: 'ਗੁਰਮੁਖੀ ਲਿਪੀ ਅਤੇ ਵਰਣਮਾਲਾ ਦਾ ਵਿਕਾਸ', punjabiTitle: 'ਗੁਰਮੁਖੀ ਲਿਪੀ ਦਾ ਵਿਕਾਸ', description: 'Gurmukhi script evolution, phonetic structure, and Gurmat literary heritage.', hours: 8, progress: 0 },
    { number: 2, title: 'ਪੰਜਾਬੀ ਵਿਆਕਰਨ: ਨਾਂਵ, ਪੜਨਾਂਵ ਅਤੇ ਕਿਰਿਆ', punjabiTitle: 'ਪੰਜਾਬੀ ਵਿਆਕਰਨ ਦੇ ਨਿਯਮ', description: 'Morphology, sentence construction, and official grammatical standards.', hours: 10, progress: 0 },
  ],
};

const EMPTY_RESOURCE_BUNDLE: ChapterResourceBundle = {
  id: '',
  chapterId: '',
  curatedVideos: [],
  textbookQA: [],
  notebookWork: [],
  summary: {
    summaryText: '',
    punjabiSummary: '',
    keyDefinitions: [],
    additionalFacts: [],
    learningOutcomes: []
  },
  worksheets: [],
  flashcards: [],
  masteryMap: [],
  misconceptions: [],
  adaptiveQuestions: [],
  revisionSchedule: [],
  alignmentReport: {
    overallScore: 0,
    status: 'Needs Review',
    auditedDate: '',
    alignedOutcomes: [],
    omittedOutcomes: [],
    unsupportedClaims: [],
    suggestedCorrections: [],
    teacherApproved: false,
    teacherRemarks: ''
  },
  approvalStatus: 'draft',
  version: 1,
  createdAt: new Date().toISOString()
};

export function ELearningChapterHub() {
  const { isPunjabi } = useLanguage();
  const { classFees, currentUserProfile } = useData();

  // Canonical classes derived from classFees or standard registry respecting srNo sequence
  const availableClasses = useMemo(() => {
    const list = getOrderedClassList(classFees);
    return list.length > 0 ? list : ['Class 10th', 'Class 9th', 'Class 8th', 'Class 7th', 'Class 6th'];
  }, [classFees]);

  const availableSubjects = useMemo(() => [
    'History & Culture',
    'Divinity & Gurmat Studies',
    'Science (Physics & Chemistry)',
    'Mathematics',
    'English Literature',
    'Punjabi Language & Grammar',
  ], []);

  // Primary Selection States
  const [selectedClass, setSelectedClass] = useState<string>(availableClasses[0] || 'Class 10th');
  const [selectedSubject, setSelectedSubject] = useState<string>(availableSubjects[0]);
  const [chapterSearch, setChapterSearch] = useState('');
  
  // Chapter Workspace State: when activeChapter is null, we display the Chapter Selection Grid
  const [activeChapter, setActiveChapter] = useState<{
    id: string;
    number: number;
    title: string;
    punjabiTitle?: string;
    description?: string;
    hours?: number;
    progress?: number;
  } | null>(null);
  const [savedLearningLinks, setSavedLearningLinks] = useState<Array<{ id: string; title: string; className: string; subjectName: string; number: number; description?: string }>>([]);
  const [lockedChapterIds, setLockedChapterIds] = useState<string[]>([]);
  const [savedLearningStateLoaded, setSavedLearningStateLoaded] = useState(false);
  const savedLinksStorageKey = `sgpc-elearning-saved-links:${currentUserProfile?.uid || currentUserProfile?.branchId || 'user'}`;

  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(savedLinksStorageKey) || '{"links":[],"locked":[]}');
      setSavedLearningLinks(Array.isArray(parsed.links) ? parsed.links : []);
      setLockedChapterIds(Array.isArray(parsed.locked) ? parsed.locked : []);
    } catch {
      setSavedLearningLinks([]);
      setLockedChapterIds([]);
    }
    setSavedLearningStateLoaded(true);
  }, [savedLinksStorageKey]);

  useEffect(() => {
    if (!savedLearningStateLoaded) return;
    try {
      localStorage.setItem(savedLinksStorageKey, JSON.stringify({ links: savedLearningLinks, locked: lockedChapterIds }));
    } catch { /* Keep the workspace usable when browser storage is unavailable. */ }
  }, [savedLinksStorageKey, savedLearningLinks, lockedChapterIds, savedLearningStateLoaded]);

  const toggleSavedLearningLink = (chapter: { id: string; title: string; number: number; description?: string }) => {
    const isSaved = savedLearningLinks.some(link => link.id === chapter.id && link.className === selectedClass && link.subjectName === selectedSubject);
    setSavedLearningLinks(current => isSaved
      ? current.filter(link => !(link.id === chapter.id && link.className === selectedClass && link.subjectName === selectedSubject))
      : [{ id: chapter.id, title: chapter.title, number: chapter.number, description: chapter.description, className: selectedClass, subjectName: selectedSubject }, ...current]);
  };

  const toggleChapterLock = (chapterId: string) => setLockedChapterIds(current => current.includes(chapterId)
    ? current.filter(id => id !== chapterId)
    : [chapterId, ...current]);

  // Learning Groups & Remedial Class Ability States
  const [selectedGroupTier, setSelectedGroupTier] = useState<'All' | LearningGroupTier>('All');
  const [isLearningGroupsManagerOpen, setIsLearningGroupsManagerOpen] = useState(false);

  // Inside Workspace: active section
  const [activeSection, setActiveSection] = useState<'overview' | 'videos' | 'notes' | 'worksheets' | 'quiz' | 'mastery' | 'revision' | 'textbook' | 'alignment' | 'remedial'>('overview');

  // Flashcards state
  const [activeFlashcard, setActiveFlashcard] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Video playback state
  const [bundle, setBundle] = useState<ChapterResourceBundle>(EMPTY_RESOURCE_BUNDLE);
  const [selectedVideo, setSelectedVideo] = useState<any>(null);

  // Dialogs
  const [isVideoAddDialogOpen, setIsVideoAddDialogOpen] = useState(false);
  const [newVideoTitle, setNewVideoTitle] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newVideoLanguage, setNewVideoLanguage] = useState<'English' | 'Punjabi' | 'Hindi'>('Punjabi');
  const [newVideoDesc, setNewVideoDesc] = useState('');

  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadMaterialType, setUploadMaterialType] = useState<AcademicMaterialType>('textbook');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadPageRange, setUploadPageRange] = useState('Pages 20-35');
  const [uploadRawText, setUploadRawText] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);

  const [isCreatorOpen, setIsCreatorOpen] = useState(false);
  const [creatorType, setCreatorType] = useState<'worksheet' | 'quiz' | 'test' | 'rubric'>('worksheet');
  const [creatorDifficulty, setCreatorDifficulty] = useState<'Foundation' | 'Standard' | 'Advanced'>('Standard');
  const [creatorQuestionCount, setCreatorQuestionCount] = useState(5);
  const [isGeneratingContent, setIsGeneratingContent] = useState(false);

  const [aiTutorOpen, setAiTutorOpen] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const auth = useAuth();

  // Adaptive test state
  const [adaptiveUserAnswers, setAdaptiveUserAnswers] = useState<Record<string, string>>({});
  const [adaptiveRevealed, setAdaptiveRevealed] = useState<Record<string, boolean>>({});

  // Fetch genuine chapters from API
  const [cloudChapters, setCloudChapters] = useState<AcademicChapter[]>([]);
  useEffect(() => {
    let isMounted = true;
    const fetchChapters = async () => {
      try {
        const token = await auth?.currentUser?.getIdToken();
        if (!token) return;
        const branchParam = currentUserProfile?.branchId ? `&branchId=${currentUserProfile.branchId}` : '';
        const res = await fetch(`/api/academics/records?module=chapters${branchParam}`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) {
          const data = await res.json();
          if (isMounted && Array.isArray(data.records) && data.records.length > 0) {
            setCloudChapters(data.records);
          }
        }
      } catch (e) {
        console.warn('Could not load chapters:', e);
      }
    };
    fetchChapters();
    return () => { isMounted = false; };
  }, [currentUserProfile?.branchId, auth?.currentUser]);

  // Derived chapters for current Class + Subject
  const displayChapters = useMemo(() => {
    const fromApi = cloudChapters.filter(
      c => (!selectedClass || c.className === selectedClass) &&
           (!selectedSubject || (c.subjectName && c.subjectName.toLowerCase().includes(selectedSubject.toLowerCase().split(' ')[0])))
    );

    if (fromApi.length > 0) {
      return fromApi.map((c, i) => ({
        id: c.id,
        number: c.chapterNumber || i + 1,
        title: c.title,
        punjabiTitle: c.punjabiTitle,
        description: (c.learningOutcomes && c.learningOutcomes[0]) || 'Approved SGPC syllabus curriculum unit with verified learning materials.',
        hours: c.plannedHours || 10,
        progress: c.completedHours && c.plannedHours ? Math.round((c.completedHours / c.plannedHours) * 100) : 0,
      }));
    }

    const catalog = PRESCRIBED_SYLLABUS_CATALOG[selectedSubject] || PRESCRIBED_SYLLABUS_CATALOG['History & Culture'];
    return catalog.map((cat, idx) => ({
      id: `cat-${selectedSubject}-${idx + 1}`,
      number: cat.number,
      title: cat.title,
      punjabiTitle: cat.punjabiTitle,
      description: cat.description,
      hours: cat.hours,
      progress: 0,
    }));
  }, [cloudChapters, selectedClass, selectedSubject]);

  const filteredChapters = useMemo(() => {
    const query = chapterSearch.trim().toLocaleLowerCase();
    if (!query) return displayChapters;
    return displayChapters.filter(ch =>
      [ch.title, ch.punjabiTitle, ch.description].some(value => String(value || '').toLocaleLowerCase().includes(query))
    );
  }, [displayChapters, chapterSearch]);
  const orderedFilteredChapters = useMemo(() => [...filteredChapters].sort((a, b) => {
    const aLocked = lockedChapterIds.includes(a.id) ? 1 : 0;
    const bLocked = lockedChapterIds.includes(b.id) ? 1 : 0;
    return bLocked - aLocked || a.number - b.number;
  }), [filteredChapters, lockedChapterIds]);

  const isTeacherOrAdmin = currentUserProfile?.role === 'admin' || currentUserProfile?.role === 'branch' || currentUserProfile?.role === 'staff' || !currentUserProfile?.role;

  // Actions
  const handleOpenChapter = async (chapter: any) => {
    setActiveChapter(chapter);
    setActiveSection('overview');
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch(`/api/academics/records?module=chapter_bundles&chapterId=${chapter.id}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        const existing = (data.records || []).find((r: any) => r.chapterId === chapter.id || r.id === chapter.id);
        if (existing) {
          setBundle(existing);
          setSelectedVideo(existing.curatedVideos?.[0] || null);
          return;
        }
      }
    } catch (e) {
      console.warn('Could not load chapter bundle:', e);
    }
    const cleanBundle = { ...EMPTY_RESOURCE_BUNDLE, id: chapter.id, chapterId: chapter.id, createdAt: new Date().toISOString() };
    setBundle(cleanBundle);
    setSelectedVideo(null);
  };

  const handleBackToChapters = () => {
    setActiveChapter(null);
  };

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
    setBundle(prev => ({ ...prev, curatedVideos: [newEntry, ...prev.curatedVideos] }));
    setSelectedVideo(newEntry);
    setIsVideoAddDialogOpen(false);
    setNewVideoTitle('');
    setNewVideoUrl('');
    setNewVideoDesc('');
  };

  const handleProcessTextbookUpload = async () => {
    if (!uploadFileName.trim() && !uploadFile) return;
    setIsExtracting(true);
    let uploadedFileId: string | null = null;
    const selectedFileName = uploadFile?.name || uploadFileName.trim();
    try {
      if (uploadFile) {
        const token = await auth?.currentUser?.getIdToken();
        if (token) {
          const bytes = new Uint8Array(await uploadFile.arrayBuffer());
          let binary = '';
          bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
          const dataUrl = `data:${uploadFile.type || 'application/octet-stream'};base64,${btoa(binary)}`;
          const fileRes = await fetch('/api/academics/files', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              action: 'upload',
              audience: 'teacher',
              branchId: currentUserProfile?.branchId,
              className: selectedClass,
              materialId: activeChapter?.id,
              files: [{ name: selectedFileName, mimeType: uploadFile.type || 'application/octet-stream', sizeBytes: uploadFile.size, dataUrl }],
            }),
          });
          if (fileRes.ok) {
            const fileData = await fileRes.json();
            uploadedFileId = fileData.files?.[0]?.id || null;
          } else {
            const fileErr = await fileRes.json().catch(() => ({}));
            console.warn('File upload skipped:', fileRes.status, fileErr.error);
          }
        }
      }
    } catch (e) {
      console.warn('File upload failed:', e);
    }
    try {
      const contentPreview = uploadFile && uploadFile.size <= 1000000 &&
        (uploadFile.type.startsWith('text/') || /\.(txt|md|csv|json)$/i.test(uploadFile.name))
        ? (await uploadFile.text()).slice(0, 12000)
        : uploadRawText.slice(0, 12000);
      const material: AcademicUploadedMaterial = {
        id: `material-${Date.now()}`,
        type: uploadMaterialType,
        title: uploadFileName.trim() || selectedFileName,
        fileName: selectedFileName,
        fileSizeBytes: uploadFile?.size,
        mimeType: uploadFile?.type,
        fileId: uploadedFileId || undefined,
        contentPreview,
        chapterId: activeChapter?.id,
        uploadedAt: new Date().toISOString(),
        uploadedBy: currentUserProfile?.name || currentUserProfile?.email || 'Authorized Educator',
        status: contentPreview ? 'processed' : 'needs_review',
      };
      const nextMaterials = [material, ...(bundle.uploadedMaterials || [])];
      const nextBundle = {
        ...bundle,
        uploadedMaterials: nextMaterials,
      };

      if (uploadMaterialType !== 'textbook') {
        setBundle(nextBundle);
        const token = await auth?.currentUser?.getIdToken();
        if (token && activeChapter) {
          await fetch('/api/academics/records', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({
              module: 'chapter_bundles',
              action: 'save',
              recordId: bundle.id,
              recordData: { ...nextBundle, chapterId: activeChapter.id, className: selectedClass, subjectName: selectedSubject },
            }),
          });
        }
        return;
      }

      const result = await generateFirebaseAIJson<{
        summaryText?: string;
        punjabiSummary?: string;
        keyConcepts?: string[];
        learningOutcomes?: string[];
        keyDefinitions?: string[];
        additionalFacts?: string[];
      }>(
        `Create a structured curriculum chapter summary for class ${selectedClass}, subject ${selectedSubject}, chapter ${activeChapter?.title || 'Selected Chapter'}. Source file: ${selectedFileName}; pages: ${uploadPageRange}. Write the response language as ${isPunjabi ? 'Punjabi' : 'English'}. Use this extracted textbook text only:\n${contentPreview.slice(0, 12000)}\nReturn JSON with summaryText, punjabiSummary, keyConcepts, learningOutcomes, keyDefinitions, and additionalFacts.`,
        { systemInstruction: 'You are an experienced Punjab school curriculum specialist. Ground summaries in the supplied source text. Never invent textbook facts; state when the extract is insufficient.' },
      );
      {
        const data = { result };
        if (data.result) {
          const { summaryText, punjabiSummary, keyDefinitions, additionalFacts, learningOutcomes } = data.result;
          setBundle(prev => ({
            ...prev,
            uploadedMaterials: nextMaterials,
            textbookUpload: {
              fileName: selectedFileName,
              pageRange: uploadPageRange,
              extractedTextPreview: uploadRawText.slice(0, 300) || 'Text extracted.',
              confirmedByTeacher: true,
              verifiedAt: new Date().toISOString(),
              verifiedBy: currentUserProfile?.name || 'Authorized Educator',
            },
            summary: {
              summaryText: summaryText || prev.summary.summaryText,
              punjabiSummary: punjabiSummary || prev.summary.punjabiSummary,
              keyDefinitions: keyDefinitions || prev.summary.keyDefinitions,
              additionalFacts: additionalFacts || prev.summary.additionalFacts,
              learningOutcomes: learningOutcomes || prev.summary.learningOutcomes,
            }
          }));
          const token = await auth?.currentUser?.getIdToken();
          if (token && activeChapter) {
            const savedBundle = {
              ...nextBundle,
              textbookUpload: {
                fileName: selectedFileName,
                pageRange: uploadPageRange,
                extractedTextPreview: contentPreview.slice(0, 300) || 'Text extracted.',
                confirmedByTeacher: true,
                verifiedAt: new Date().toISOString(),
                verifiedBy: currentUserProfile?.name || 'Authorized Educator',
              },
            };
            await fetch('/api/academics/records', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({
                module: 'chapter_bundles',
                action: 'save',
                recordId: bundle.id,
                recordData: { ...savedBundle, chapterId: activeChapter.id, className: selectedClass, subjectName: selectedSubject },
              }),
            });
          }
        }
      }
    } finally {
      setIsExtracting(false);
      setIsUploadDialogOpen(false);
      setUploadFile(null);
      setUploadFileName('');
    }
  };

  const handleGenerateEducationalContent = async () => {
    setIsGeneratingContent(true);
    try {
      const result = await generateFirebaseAIJson<{
        title?: string;
        questions?: Array<Record<string, unknown>>;
      }>(
        `Generate a ${creatorType} for class ${selectedClass}, subject ${selectedSubject}, chapter "${activeChapter?.title || 'Selected Chapter'}". Create ${creatorQuestionCount} questions at ${creatorDifficulty} difficulty. Write in ${isPunjabi ? 'Punjabi and English' : 'English'}. Return JSON with title and questions[]. For each question include id, question, options, correctAnswer, explanation, difficulty, conceptName and marks.`,
        { systemInstruction: 'You design age-appropriate assessments for SGPC schools. Ensure every answer key is correct and each question is supported by the named subject and chapter.' },
      );
      {
        const data = { result };
        if (data.result && creatorType === 'worksheet') {
          const newWs = {
            id: `ws-${Date.now()}`,
            title: data.result.title || `AI Generated Worksheet`,
            description: `Generated for ${selectedClass} • ${data.result.questions?.length || creatorQuestionCount} Questions`,
            isPrintable: true,
            questionCount: data.result.questions?.length || creatorQuestionCount,
            difficulty: creatorDifficulty,
            digitalQuestions: data.result.questions || [],
          };
          setBundle(prev => ({ ...prev, worksheets: [newWs, ...prev.worksheets] }));
        }
      }
    } finally {
      setIsGeneratingContent(false);
      setIsCreatorOpen(false);
    }
  };

  const handleAiAsk = async () => {
    if (!aiQuestion.trim()) return;
    setIsAiLoading(true);
    try {
      const answer = await generateFirebaseAIText(
        `Answer this student's question about ${activeChapter?.title || 'the selected chapter'} for class ${selectedClass}, subject ${selectedSubject}. Reply in ${isPunjabi ? 'Punjabi' : 'English'} and explain the reasoning clearly. Question: ${aiQuestion}\n\nAvailable chapter summary: ${bundle.summary.summaryText}`,
        { systemInstruction: 'You are a patient school tutor. Explain concepts at the student’s level, use the supplied chapter summary as context, and do not claim verification against sources that were not provided.' },
      );
      setAiResponse(answer);
    } catch (error) {
      setAiResponse(error instanceof Error ? error.message : 'Could not reach Firebase AI Logic. Check the connection and Firebase project setup.');
    } finally {
      setIsAiLoading(false);
    }
  };

  const embedUrl = selectedVideo ? getYouTubeEmbedUrl(selectedVideo.url) : null;

  return (
    <div className="min-h-[85vh] space-y-6">
      {/* =========================================================================
          VIEW 1: CHAPTER-FIRST SELECTION GRID (Class -> Subject -> Chapter Cards)
          ========================================================================= */}
      {!activeChapter ? (
        <div className="space-y-6">
          {/* Header & Filter Controls */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Badge className="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200/60 font-bold text-xs px-2.5 py-0.5">
                    Academic Year 2026-27
                  </Badge>
                  <span className="text-xs text-slate-500 font-medium">SGPC Curriculum Board</span>
                </div>
                <h1 className="text-2xl lg:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  {isPunjabi ? 'ਵਿਸ਼ਾ ਅਤੇ ਅਧਿਆਇ ਲਰਨਿੰਗ ਹੱਬ' : 'Academic Learning Hub'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                  Select your class and subject to explore textbook chapters, approved video lessons, interactive practice, and AI concept mastery.
                </p>
              </div>

              {/* Class & Subject Dropdowns */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Class</label>
                  <select
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value)}
                    className="h-11 px-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500 min-w-[140px]"
                  >
                    {availableClasses.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Subject</label>
                  <select
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                    className="h-11 px-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500 min-w-[220px]"
                  >
                    {availableSubjects.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Multi-Tier Learning Groups & Difficulty Selector */}
            <div className="pt-4 mt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">Learning Group Tier:</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant={selectedGroupTier === 'All' ? 'default' : 'outline'}
                    onClick={() => setSelectedGroupTier('All')}
                    className={`h-8 rounded-xl text-xs font-bold ${selectedGroupTier === 'All' ? 'bg-slate-900 text-white' : 'border-slate-200 text-slate-700'}`}
                  >
                    All Scholars (Standard)
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedGroupTier === 'Beginner' ? 'default' : 'outline'}
                    onClick={() => setSelectedGroupTier('Beginner')}
                    className={`h-8 rounded-xl text-xs font-bold ${selectedGroupTier === 'Beginner' ? 'bg-emerald-600 text-white shadow-sm' : 'border-emerald-200 text-emerald-800 bg-emerald-50/50'}`}
                  >
                    🟢 Beginner / Foundation (Remedial 🎯)
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedGroupTier === 'Intermediate' ? 'default' : 'outline'}
                    onClick={() => setSelectedGroupTier('Intermediate')}
                    className={`h-8 rounded-xl text-xs font-bold ${selectedGroupTier === 'Intermediate' ? 'bg-sky-600 text-white shadow-sm' : 'border-sky-200 text-sky-800 bg-sky-50/50'}`}
                  >
                    🔵 Intermediate / On-Grade
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedGroupTier === 'Advanced' ? 'default' : 'outline'}
                    onClick={() => setSelectedGroupTier('Advanced')}
                    className={`h-8 rounded-xl text-xs font-bold ${selectedGroupTier === 'Advanced' ? 'bg-purple-600 text-white shadow-sm' : 'border-purple-200 text-purple-800 bg-purple-50/50'}`}
                  >
                    🟣 Advanced (Olympiad &amp; HOTS)
                  </Button>
                </div>
              </div>

              <Button
                size="sm"
                onClick={() => setIsLearningGroupsManagerOpen(true)}
                className="h-8 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 font-bold text-xs gap-1.5 border border-indigo-200/80 shadow-none"
              >
                <Users className="h-3.5 w-3.5 text-indigo-600" />
                <span>Manage Learning Groups &amp; Remedial</span>
              </Button>
            </div>
          </div>

          {/* Remedial Class Alert Banner for Beginner Group */}
          {selectedGroupTier === 'Beginner' && (
            <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-amber-50 border border-emerald-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-in fade-in duration-300">
              <div className="flex items-start gap-3.5">
                <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-200">
                  <Target className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-900">Beginner Learning Tier Active</span>
                    <Badge className="bg-amber-500 text-white text-[9px] font-black uppercase">Remedial Class Enabled</Badge>
                  </div>
                  <p className="text-xs text-slate-700 mt-0.5">
                    Curriculum difficulty adapted to <strong>Foundation Difficulty Mode</strong>. Step-by-step Q&amp;A, simplified definitions, and remedial clinic sessions prioritized for this cohort.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => setIsLearningGroupsManagerOpen(true)}
                className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5 shrink-0 shadow-sm"
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>View / Schedule Remedial Sessions</span>
              </Button>
            </div>
          )}

          {/* Advanced Olympiad Alert Banner for Advanced Group */}
          {selectedGroupTier === 'Advanced' && (
            <div className="bg-gradient-to-r from-purple-50 via-indigo-50 to-slate-50 border border-purple-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-in fade-in duration-300">
              <div className="flex items-start gap-3.5">
                <div className="h-10 w-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-purple-200">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-purple-900">Advanced &amp; Olympiad Tier Active</span>
                    <Badge className="bg-purple-600 text-white text-[9px] font-black uppercase">HOTS &amp; Enrichment</Badge>
                  </div>
                  <p className="text-xs text-slate-700 mt-0.5">
                    Curriculum difficulty adapted to <strong>Advanced Level</strong>. Higher Order Thinking Skills (HOTS), multi-step synthesis, and Olympiad competition challenge drills prioritized.
                  </p>
                </div>
              </div>
            </div>
          )}

            {savedLearningLinks.length > 0 && (
              <Card className="rounded-2xl border-indigo-200 bg-indigo-50/60 dark:bg-indigo-950/20">
                <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><BookmarkCheck className="h-4 w-4 text-indigo-600" />Saved learning links</CardTitle><CardDescription>Quick links saved in this browser profile. Pinned chapters stay at the top of the chapter list.</CardDescription></CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {savedLearningLinks.map(link => (
                    <Button key={`${link.className}-${link.subjectName}-${link.id}`} variant="outline" size="sm" className="max-w-full justify-start gap-2 rounded-xl bg-white dark:bg-slate-900" onClick={() => {
                      setSelectedClass(link.className);
                      setSelectedSubject(link.subjectName);
                      handleOpenChapter({ id: link.id, number: link.number, title: link.title, description: link.description });
                    }}>
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-indigo-600" /><span className="truncate">{link.className} · {link.subjectName} · Ch. {link.number}: {link.title}</span>
                    </Button>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Chapter Cards Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-indigo-600" />
                  Chapters in {selectedSubject} ({filteredChapters.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Showing prescribed syllabus for {selectedClass} {selectedGroupTier !== 'All' ? `• Tier: ${selectedGroupTier}` : ''}
                </p>
              </div>
              <div className="relative w-full md:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={chapterSearch}
                  onChange={event => setChapterSearch(event.target.value)}
                  placeholder="Search chapters and outcomes"
                  aria-label="Search chapters and learning outcomes"
                  className="h-9 rounded-xl bg-white pl-9 text-xs"
                />
              </div>
            </div>

            {/* Responsive Chapter Card Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {orderedFilteredChapters.map((ch) => (
                <Card
                  key={ch.id}
                  className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:shadow-md hover:border-indigo-400 dark:hover:border-indigo-500 transition-all flex flex-col justify-between overflow-hidden group cursor-pointer"
                  onClick={() => handleOpenChapter(ch)}
                >
                  <CardHeader className="p-5 pb-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <Badge className="bg-indigo-600 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-lg">
                        Chapter {ch.number}
                      </Badge>
                      <div className="flex items-center gap-2">
                        {lockedChapterIds.includes(ch.id) && <Badge variant="outline" className="gap-1 border-amber-300 bg-amber-50 text-amber-800"><Pin className="h-3 w-3" />Pinned</Badge>}
                        <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-indigo-500" />{ch.hours} Planned Hours</span>
                      </div>
                    </div>

                    <div>
                      <CardTitle className="text-base font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                        {ch.title}
                      </CardTitle>
                      {ch.punjabiTitle && (
                        <p className="text-xs text-indigo-600 dark:text-indigo-400 font-bold mt-0.5 line-clamp-1">
                          {ch.punjabiTitle}
                        </p>
                      )}
                    </div>

                    <CardDescription className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {ch.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-5 pt-0 space-y-4">
                    <div className="flex gap-2" onClick={event => event.stopPropagation()}>
                      <Button type="button" variant="outline" size="sm" className="h-8 flex-1 rounded-lg text-[11px]" onClick={() => toggleSavedLearningLink(ch)}>
                        {savedLearningLinks.some(link => link.id === ch.id && link.className === selectedClass && link.subjectName === selectedSubject) ? <BookmarkCheck className="mr-1.5 h-3.5 w-3.5" /> : <Bookmark className="mr-1.5 h-3.5 w-3.5" />}
                        {savedLearningLinks.some(link => link.id === ch.id && link.className === selectedClass && link.subjectName === selectedSubject) ? 'Link saved' : 'Save link'}
                      </Button>
                      <Button type="button" variant="outline" size="sm" className="h-8 rounded-lg text-[11px]" onClick={() => toggleChapterLock(ch.id)} aria-label={lockedChapterIds.includes(ch.id) ? 'Unpin chapter' : 'Pin chapter to top'}>
                        {lockedChapterIds.includes(ch.id) ? <PinOff className="mr-1.5 h-3.5 w-3.5" /> : <Pin className="mr-1.5 h-3.5 w-3.5" />}
                        {lockedChapterIds.includes(ch.id) ? 'Unpin' : 'Pin'}
                      </Button>
                    </div>
                    {/* Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-slate-500">Syllabus Completion</span>
                        <span className="text-indigo-600 dark:text-indigo-400">{ch.progress}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                          style={{ width: `${ch.progress}%` }}
                        />
                      </div>
                    </div>

                    {/* Open Button */}
                    <Button
                      onClick={() => handleOpenChapter(ch)}
                      className="w-full h-10 rounded-2xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-600 dark:hover:text-white font-bold text-xs gap-1.5 transition-all shadow-none"
                    >
                      <span>Open Chapter Workspace</span>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* =========================================================================
           VIEW 2: DEDICATED CHAPTER LEARNING WORKSPACE
           ========================================================================= */
        <div className="space-y-6">
          {/* Top Bar: Back Button, Breadcrumb & Header */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2">
              <button
                onClick={handleBackToChapters}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to {selectedSubject} Chapters</span>
              </button>

              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <Badge className="bg-indigo-600 text-white font-bold text-xs px-2.5 py-0.5">
                    {selectedClass} • Chapter {activeChapter.number}
                  </Badge>
                  <Badge variant="outline" className="text-xs font-semibold text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700">
                    {selectedSubject}
                  </Badge>
                  <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 text-xs font-bold">
                    <CheckCircle className="h-3.5 w-3.5 mr-1" /> SGPC Verified
                  </Badge>
                </div>

                <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                  {activeChapter.title}
                </h1>
                {activeChapter.punjabiTitle && (
                  <p className="text-xs text-indigo-600 dark:text-indigo-400 font-bold mt-0.5">
                    {activeChapter.punjabiTitle}
                  </p>
                )}
              </div>
            </div>

            {/* Teacher Controls (Separated & Authorized) */}
            <div className="flex flex-wrap items-center gap-2">
              {isTeacherOrAdmin && (
                <>
                  <Button
                    onClick={() => { setUploadMaterialType('textbook'); setIsUploadDialogOpen(true); }}
                    variant="outline"
                    className="h-9 rounded-xl border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs gap-1.5"
                  >
                    <UploadCloud className="h-4 w-4 text-indigo-600" />
                    <span>Upload Textbook</span>
                  </Button>

                  <Button
                    onClick={() => { setUploadMaterialType('notebook'); setIsUploadDialogOpen(true); }}
                    variant="outline"
                    className="h-9 rounded-xl border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs gap-1.5"
                  >
                    <BookMarked className="h-4 w-4 text-emerald-600" />
                    <span>Upload Notebook</span>
                  </Button>

                  <Button
                    onClick={() => { setUploadMaterialType('workbook'); setIsUploadDialogOpen(true); }}
                    variant="outline"
                    className="h-9 rounded-xl border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs gap-1.5"
                  >
                    <FileText className="h-4 w-4 text-amber-600" />
                    <span>Upload Workbook</span>
                  </Button>

                  <Button
                    onClick={() => {
                      setCreatorDifficulty(
                        selectedGroupTier === 'Beginner' ? 'Foundation' : selectedGroupTier === 'Advanced' ? 'Advanced' : 'Standard'
                      );
                      setIsCreatorOpen(true);
                    }}
                    className="h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5 shadow-sm"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Create Material</span>
                  </Button>
                </>
              )}

              <Button
                onClick={() => setAiTutorOpen(true)}
                className="h-9 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs gap-1.5 shadow-sm"
              >
                <Bot className="h-4 w-4" />
                <span>AI Tutor</span>
              </Button>

              <Button
                variant="outline"
                onClick={() => window.print()}
                className="h-9 rounded-xl border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs gap-1.5"
              >
                <Printer className="h-4 w-4" />
                <span>Print</span>
              </Button>

              <AcademicExportDropdown
                classNameTitle={selectedClass}
                subjectName={selectedSubject}
                chapterNumber={activeChapter.number}
                chapterTitle={activeChapter.title}
                punjabiTitle={activeChapter.punjabiTitle}
                selectedGroupTier={selectedGroupTier}
                activeSection={activeSection}
                bundle={bundle}
                label="Download PDF / Excel"
                buttonVariant="outline"
                className="h-9 rounded-xl border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300"
              />
            </div>

            {/* Learning Group & Difficulty Mode Selector inside Workspace */}
            <div className="flex flex-wrap items-center gap-2 pt-3 mt-1 border-t border-slate-100 dark:border-slate-800 w-full justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 mr-1">Active Difficulty Mode:</span>
                <Button
                  size="sm"
                  variant={selectedGroupTier === 'All' ? 'default' : 'outline'}
                  onClick={() => setSelectedGroupTier('All')}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold ${selectedGroupTier === 'All' ? 'bg-slate-900 text-white' : 'border-slate-200 text-slate-700'}`}
                >
                  Standard
                </Button>
                <Button
                  size="sm"
                  variant={selectedGroupTier === 'Beginner' ? 'default' : 'outline'}
                  onClick={() => setSelectedGroupTier('Beginner')}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold ${selectedGroupTier === 'Beginner' ? 'bg-emerald-600 text-white' : 'border-emerald-200 text-emerald-800 bg-emerald-50/50'}`}
                >
                  🟢 Beginner (Foundation)
                </Button>
                <Button
                  size="sm"
                  variant={selectedGroupTier === 'Intermediate' ? 'default' : 'outline'}
                  onClick={() => setSelectedGroupTier('Intermediate')}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold ${selectedGroupTier === 'Intermediate' ? 'bg-sky-600 text-white' : 'border-sky-200 text-sky-800 bg-sky-50/50'}`}
                >
                  🔵 Intermediate
                </Button>
                <Button
                  size="sm"
                  variant={selectedGroupTier === 'Advanced' ? 'default' : 'outline'}
                  onClick={() => setSelectedGroupTier('Advanced')}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold ${selectedGroupTier === 'Advanced' ? 'bg-purple-600 text-white' : 'border-purple-200 text-purple-800 bg-purple-50/50'}`}
                >
                  🟣 Advanced (HOTS)
                </Button>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsLearningGroupsManagerOpen(true)}
                className="h-7 px-2.5 rounded-lg border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100 font-bold text-[11px] gap-1 shadow-none"
              >
                <Users className="h-3 w-3 text-indigo-600" />
                <span>Manage Groups &amp; Remedial</span>
              </Button>
            </div>
          </div>

          {/* Clean 2-Column Workspace Layout: Sidebar Section Navigation + Main Content Area */}
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
            {/* Section Navigation Sidebar */}
            <div className="lg:col-span-1 space-y-2">
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 shadow-sm space-y-1">
                {[
                  { id: 'overview', label: 'Overview & Objectives', icon: BookOpen, count: undefined },
                  { id: 'remedial', label: 'Learning Groups & Remedial', icon: Users, count: undefined },
                  { id: 'notes', label: 'Notes & Concepts', icon: Layers, count: undefined },
                  { id: 'videos', label: 'Watch & Learn', icon: Video, count: bundle.curatedVideos.length },
                  { id: 'textbook', label: 'Textbook Q&A', icon: FileQuestion, count: bundle.textbookQA.length },
                  { id: 'worksheets', label: 'Worksheets & Practice', icon: Download, count: bundle.worksheets.length },
                  { id: 'quiz', label: 'Adaptive Practice & Quizzes', icon: TrendingUp, count: bundle.adaptiveQuestions?.length || 3 },
                  { id: 'mastery', label: 'Concept Mastery Map', icon: BrainCircuit, count: undefined },
                  { id: 'revision', label: 'Personalized Revision', icon: Calendar, count: undefined },
                  { id: 'alignment', label: 'Syllabus Alignment', icon: FileCheck2, count: undefined },
                ].map((sec) => {
                  const isActive = activeSection === sec.id;
                  const Icon = sec.icon;

                  return (
                    <button
                      key={sec.id}
                      onClick={() => setActiveSection(sec.id as any)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all text-left ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
                        <span>{sec.label}</span>
                      </div>
                      {sec.count !== undefined && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                          isActive ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}>
                          {sec.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Main Content Workspace Panel */}
            <div className="lg:col-span-3 space-y-6">
              {/* SECTION: Learning Groups & Remedial Classes */}
              {activeSection === 'remedial' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Badge className="bg-indigo-600 text-white font-bold text-xs px-2.5 py-0.5">
                            {selectedClass} • {selectedSubject}
                          </Badge>
                          <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50 text-xs font-bold">
                            Tier-Based Pedagogy Active
                          </Badge>
                        </div>
                        <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Users className="h-5 w-5 text-indigo-600" />
                          Ability Learning Groups &amp; Remedial Schedule
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Students are partitioned into Beginner, Intermediate, and Advanced tiers. Remedial clinics are scheduled to resolve prerequisite misconceptions.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <AcademicExportDropdown
                          classNameTitle={selectedClass}
                          subjectName={selectedSubject}
                          chapterNumber={activeChapter.number}
                          chapterTitle={activeChapter.title}
                          punjabiTitle={activeChapter.punjabiTitle}
                          selectedGroupTier={selectedGroupTier}
                          activeSection="remedial"
                          bundle={bundle}
                          label="Export Remedial"
                          buttonSize="sm"
                        />
                        <Button
                          onClick={() => setIsLearningGroupsManagerOpen(true)}
                          className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5 shadow-sm"
                        >
                          <Users className="h-4 w-4" />
                          <span>Manage Cohorts &amp; Remedial</span>
                        </Button>
                      </div>
                    </div>

                    {/* 3 Tier Summary Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 space-y-2">
                        <div className="flex items-center justify-between">
                          <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase">
                            🟢 Beginner / Foundation
                          </Badge>
                          <Badge className="bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Remedial Active 🎯
                          </Badge>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Foundation Builders</h4>
                        <p className="text-xs text-slate-600">
                          Focuses on step-by-step textbook drills, fundamental definitions, and zero-period remedial clinics.
                        </p>
                        <div className="text-[11px] font-bold text-emerald-800 pt-1">
                          Curriculum Mode: Foundation Difficulty
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50/50 space-y-2">
                        <div className="flex items-center justify-between">
                          <Badge className="bg-sky-600 text-white text-[10px] font-black uppercase">
                            🔵 Intermediate / Standard
                          </Badge>
                          <span className="text-[10px] font-bold text-slate-400">Regular Roll</span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Curriculum Achievers</h4>
                        <p className="text-xs text-slate-600">
                          Covers core syllabus progression, textbook exercise solutions, and standard chapter assessments.
                        </p>
                        <div className="text-[11px] font-bold text-sky-800 pt-1">
                          Curriculum Mode: Standard Difficulty
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl border border-purple-200 bg-purple-50/50 space-y-2">
                        <div className="flex items-center justify-between">
                          <Badge className="bg-purple-600 text-white text-[10px] font-black uppercase">
                            🟣 Advanced / Enrichment
                          </Badge>
                          <Badge className="bg-purple-100 text-purple-800 text-[10px] font-bold">
                            HOTS &amp; Olympiad
                          </Badge>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900">Olympiad Scholars</h4>
                        <p className="text-xs text-slate-600">
                          Tackles Higher Order Thinking Skills (HOTS), multi-concept problems, and competitive enrichment.
                        </p>
                        <div className="text-[11px] font-bold text-purple-800 pt-1">
                          Curriculum Mode: Advanced Difficulty
                        </div>
                      </div>
                    </div>

                    {/* Quick Action Banner */}
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs">
                        <span className="font-bold text-slate-900 dark:text-white block">Need to schedule a remedial doubt clinic for this chapter?</span>
                        <span className="text-slate-500">Add dates, room allocation, and student attendance tracking in one click.</span>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => setIsLearningGroupsManagerOpen(true)}
                        className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs gap-1.5 shrink-0"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        <span>Schedule Remedial Session</span>
                      </Button>
                    </div>
                  </Card>
                </div>
              )}

              {/* SECTION 1: Overview & Objectives */}
              {activeSection === 'overview' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <BookOpen className="h-5 w-5 text-indigo-600" />
                          Chapter Overview &amp; Learning Objectives
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Curriculum unit syllabus context and prescribed learning goals.
                        </p>
                      </div>

                      <AcademicExportDropdown
                        classNameTitle={selectedClass}
                        subjectName={selectedSubject}
                        chapterNumber={activeChapter.number}
                        chapterTitle={activeChapter.title}
                        punjabiTitle={activeChapter.punjabiTitle}
                        selectedGroupTier={selectedGroupTier}
                        activeSection="overview"
                        bundle={bundle}
                        label="Export Slide / Tab"
                        buttonSize="sm"
                      />
                    </div>

                    {!bundle.summary.summaryText ? (
                      <div className="rounded-3xl border border-dashed border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-10 text-center space-y-3">
                        <BookOpen className="mx-auto h-10 w-10 text-indigo-400" />
                        <h4 className="text-base font-bold text-slate-800 dark:text-slate-200">No Chapter Overview Generated</h4>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Upload syllabus textbooks or lecture notes to extract curriculum objectives, key definitions, and verified learning outcomes.
                        </p>
                        {isTeacherOrAdmin && (
                          <Button
                            onClick={() => setIsUploadDialogOpen(true)}
                            className="h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5"
                          >
                            <UploadCloud className="h-4 w-4" /> Upload Material &amp; Extract
                          </Button>
                        )}
                      </div>
                    ) : (
                      <>
                        <div>
                          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-normal">
                            {bundle.summary.summaryText}
                          </p>

                          {bundle.summary.punjabiSummary && (
                            <div className="mt-4 p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60">
                              <p className="text-xs font-semibold text-indigo-950 dark:text-indigo-200 leading-relaxed">
                                {bundle.summary.punjabiSummary}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Prescribed Learning Outcomes */}
                        {bundle.summary.learningOutcomes && bundle.summary.learningOutcomes.length > 0 && (
                          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                            <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                              <CheckCheck className="h-4 w-4 text-emerald-600" />
                              Expected Learning Outcomes
                            </h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {bundle.summary.learningOutcomes.map((out, i) => (
                                <div
                                  key={i}
                                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5"
                                >
                                  <span className="text-emerald-600 font-bold">✓</span>
                                  <span className="leading-snug">{out}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Key Terminology */}
                        {bundle.summary.keyDefinitions && bundle.summary.keyDefinitions.length > 0 && (
                          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                            <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                              Key Terminology &amp; Essential Concepts
                            </h4>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              {bundle.summary.keyDefinitions.map((def: string, i: number) => (
                                <div
                                  key={i}
                                  className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/50 dark:border-indigo-900/40 text-xs text-indigo-950 dark:text-indigo-200"
                                >
                                  {def}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </Card>
                </div>
              )}

              {/* SECTION 2: Watch & Learn (YouTube Integration) */}
              {activeSection === 'videos' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Video className="h-5 w-5 text-indigo-600" />
                          Curated Educational Video Lessons
                        </h3>
                        <p className="text-xs text-slate-500">
                          Approved chapter-linked YouTube videos with embedded playback and curriculum notes.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <AcademicExportDropdown
                          classNameTitle={selectedClass}
                          subjectName={selectedSubject}
                          chapterNumber={activeChapter.number}
                          chapterTitle={activeChapter.title}
                          punjabiTitle={activeChapter.punjabiTitle}
                          selectedGroupTier={selectedGroupTier}
                          activeSection="videos"
                          bundle={bundle}
                          label="Export Videos"
                          buttonSize="sm"
                        />
                        {isTeacherOrAdmin && (
                          <Button
                            onClick={() => setIsVideoAddDialogOpen(true)}
                            className="h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5"
                          >
                            <Plus className="h-4 w-4" /> Link Video
                          </Button>
                        )}
                      </div>
                    </div>

                    {bundle.curatedVideos.length === 0 ? (
                      <div className="rounded-3xl border border-dashed border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-12 text-center space-y-3">
                        <Video className="mx-auto h-12 w-12 text-indigo-400" />
                        <h4 className="text-base font-bold text-slate-800 dark:text-slate-200">No Videos Linked for this Chapter</h4>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Teachers can link curated YouTube lessons, lecture recordings, or multimedia explanations for students.
                        </p>
                        {isTeacherOrAdmin && (
                          <Button
                            onClick={() => setIsVideoAddDialogOpen(true)}
                            className="h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5"
                          >
                            <Plus className="h-4 w-4" /> Link First Video
                          </Button>
                        )}
                      </div>
                    ) : (
                      <>
                        {/* Embedded Player */}
                        <div className="space-y-4">
                          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800 shadow-sm">
                            {embedUrl ? (
                              <iframe
                                src={embedUrl}
                                title={selectedVideo?.title || 'Educational Video'}
                                className="w-full h-full border-0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                              />
                            ) : (
                              <div className="p-8 text-center text-xs text-slate-400 space-y-2 flex flex-col items-center justify-center h-full">
                                <Video className="h-10 w-10 text-slate-500" />
                                <p>Direct video embed unavailable or restricted.</p>
                                <a
                                  href={selectedVideo?.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-indigo-600 hover:underline inline-flex items-center gap-1 font-bold"
                                >
                                  Watch on YouTube <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              </div>
                            )}
                          </div>

                          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <Badge className="bg-indigo-600 text-white text-[10px] font-bold">
                                {selectedVideo?.language || 'Educational'}
                              </Badge>
                              <span className="text-xs text-slate-500 font-semibold">
                                ~{Math.floor((selectedVideo?.durationSec || 600) / 60)} Minutes
                              </span>
                            </div>
                            <h4 className="text-base font-bold text-slate-900 dark:text-white">
                              {selectedVideo?.title}
                            </h4>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              {selectedVideo?.description}
                            </p>
                          </div>
                        </div>

                        {/* Playlist Selection */}
                        <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                          <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                            Available Chapter Videos ({bundle.curatedVideos.length})
                          </h4>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {bundle.curatedVideos.map((vid) => {
                              const isCurrent = selectedVideo?.id === vid.id;
                              return (
                                <div
                                  key={vid.id}
                                  onClick={() => setSelectedVideo(vid)}
                                  className={`p-3.5 rounded-2xl border text-left cursor-pointer transition-all flex items-start gap-3 ${
                                    isCurrent
                                      ? 'bg-indigo-50 border-indigo-400 dark:bg-indigo-950/40 dark:border-indigo-600'
                                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                  }`}
                                >
                                  <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                    <Play className="h-4 w-4 fill-white" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{vid.title}</p>
                                    <p className="text-[11px] text-slate-500 truncate">{vid.description}</p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )}
                  </Card>
                </div>
              )}

              {/* SECTION 3: Notes & Concepts */}
              {activeSection === 'notes' && (
                <div className="space-y-6">
                  {(bundle.uploadedMaterials || []).length > 0 && (
                    <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <UploadCloud className="h-5 w-5 text-indigo-600" />
                          Uploaded Learning Materials
                        </h3>
                        <Badge variant="outline" className="text-[10px] font-bold">{bundle.uploadedMaterials?.length} files</Badge>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {bundle.uploadedMaterials?.map((material) => (
                          <div key={material.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] uppercase tracking-wider font-black text-indigo-600">{material.type}</span>
                              <Badge className="text-[9px] bg-emerald-100 text-emerald-700">{material.status}</Badge>
                            </div>
                            <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white truncate">{material.title}</p>
                            <p className="text-[11px] text-slate-500 truncate">{material.fileName}</p>
                            {material.contentPreview && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{material.contentPreview}</p>}
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}

                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Layers className="h-5 w-5 text-indigo-600" />
                          Classwork &amp; Notebook Topics
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Comprehensive lecture notes, critical formulas, and exam focus topics.
                        </p>
                      </div>

                      <AcademicExportDropdown
                        classNameTitle={selectedClass}
                        subjectName={selectedSubject}
                        chapterNumber={activeChapter.number}
                        chapterTitle={activeChapter.title}
                        punjabiTitle={activeChapter.punjabiTitle}
                        selectedGroupTier={selectedGroupTier}
                        activeSection="notes"
                        bundle={bundle}
                        label="Export Notes"
                        buttonSize="sm"
                      />
                    </div>

                    <div className="space-y-3">
                      {(bundle.notebookWork || []).length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                          No notebook topics or classwork notes recorded yet for this chapter.
                        </div>
                      ) : (
                        bundle.notebookWork.map((nb) => (
                          <div
                            key={nb.id}
                            className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-bold text-slate-900 dark:text-white">{nb.topic}</span>
                              {nb.important && (
                                <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-200 text-[10px] font-bold">
                                  ★ Exam Focus
                                </Badge>
                              )}
                            </div>
                            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed font-mono">
                              {nb.notes}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </Card>
                </div>
              )}

              {/* SECTION 4: Textbook Q&A */}
              {activeSection === 'textbook' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <FileQuestion className="h-5 w-5 text-indigo-600" />
                          Textbook Exercises &amp; Model Solutions
                        </h3>
                        <p className="text-xs text-slate-500">
                          Prescribed curriculum chapter questions and verified answers.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <AcademicExportDropdown
                          classNameTitle={selectedClass}
                          subjectName={selectedSubject}
                          chapterNumber={activeChapter.number}
                          chapterTitle={activeChapter.title}
                          punjabiTitle={activeChapter.punjabiTitle}
                          selectedGroupTier={selectedGroupTier}
                          activeSection="textbook"
                          bundle={bundle}
                          label="Export Exercises"
                          buttonSize="sm"
                        />
                        {selectedGroupTier !== 'All' && (
                          <Badge
                            className={`font-black text-[10px] uppercase tracking-wider py-1 px-3 ${
                              selectedGroupTier === 'Beginner'
                                ? 'bg-emerald-600 text-white'
                                : selectedGroupTier === 'Advanced'
                                ? 'bg-purple-600 text-white'
                                : 'bg-sky-600 text-white'
                            }`}
                          >
                            Adapted for {selectedGroupTier} Tier ({selectedGroupTier === 'Beginner' ? 'Foundation Mode' : selectedGroupTier === 'Advanced' ? 'HOTS Mode' : 'Standard Mode'})
                          </Badge>
                        )}
                      </div>
                    </div>

                    {selectedGroupTier === 'Beginner' && (
                      <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-emerald-600 text-white font-bold text-[10px]">Beginner Tier Support</Badge>
                          <span className="text-emerald-950 dark:text-emerald-200 font-semibold">
                            Foundational model answers, step-by-step reasoning, and simplified definitions prioritized for remedial reinforcement.
                          </span>
                        </div>
                        <Badge variant="outline" className="text-[10px] border-amber-300 bg-amber-50 text-amber-800 font-bold shrink-0">
                          Remedial Scaffolding Active
                        </Badge>
                      </div>
                    )}

                    {selectedGroupTier === 'Advanced' && (
                      <div className="p-3.5 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-purple-600 text-white font-bold text-[10px]">Advanced Tier HOTS</Badge>
                          <span className="text-purple-950 dark:text-purple-200 font-semibold">
                            Multi-step analytical synthesis, comparative chapter questions, and Olympiad problem variations highlighted.
                          </span>
                        </div>
                        <Badge variant="outline" className="text-[10px] border-purple-300 bg-purple-50 text-purple-800 font-bold shrink-0">
                          HOTS Challenge
                        </Badge>
                      </div>
                    )}

                    <div className="space-y-3">
                      {(bundle.textbookQA || []).length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                          No textbook exercises or model answers extracted yet. Upload a chapter document or extract notes to view Q&amp;A.
                        </div>
                      ) : (
                        bundle.textbookQA.map((qa, idx) => (
                          <div
                            key={qa.id}
                            className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <Badge className="bg-indigo-600 text-white text-[10px] font-bold">
                                Q{idx + 1} • Page {qa.pageNumber}
                              </Badge>
                              <span className="text-xs text-slate-500 font-semibold">{qa.conceptName}</span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{qa.question}</h4>
                            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                              <strong>Model Answer:</strong> {qa.answer}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </Card>
                </div>
              )}

              {/* SECTION 5: Worksheets & Practice */}
              {activeSection === 'worksheets' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                        <Download className="h-5 w-5 text-indigo-600" />
                        Printable Practice Worksheets
                      </h3>
                      <div className="flex items-center gap-2 shrink-0">
                        <AcademicExportDropdown
                          classNameTitle={selectedClass}
                          subjectName={selectedSubject}
                          chapterNumber={activeChapter.number}
                          chapterTitle={activeChapter.title}
                          punjabiTitle={activeChapter.punjabiTitle}
                          selectedGroupTier={selectedGroupTier}
                          activeSection="worksheets"
                          bundle={bundle}
                          label="Export Worksheets"
                          buttonSize="sm"
                        />
                        {isTeacherOrAdmin && (
                          <Button
                            onClick={() => {
                              setCreatorDifficulty(
                                selectedGroupTier === 'Beginner' ? 'Foundation' : selectedGroupTier === 'Advanced' ? 'Advanced' : 'Standard'
                              );
                              setIsCreatorOpen(true);
                            }}
                            className="h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs gap-1.5"
                          >
                            <Plus className="h-4 w-4" /> New Worksheet
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {(bundle.worksheets || []).length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                          No worksheets created yet. Click &quot;New Worksheet&quot; to generate or upload practice worksheets for this chapter.
                        </div>
                      ) : (
                        bundle.worksheets.map((ws) => (
                          <div
                            key={ws.id}
                            className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{ws.title}</h4>
                              <p className="text-xs text-slate-500">{ws.description}</p>
                              <span className="text-[11px] font-bold text-indigo-600">{ws.questionCount || 10} Questions • {ws.difficulty || 'Standard'}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                variant="outline"
                                onClick={() => window.print()}
                                className="rounded-xl border-slate-300 dark:border-slate-700 text-xs font-bold"
                              >
                                <Printer className="h-3.5 w-3.5 mr-1" /> Print
                              </Button>
                              <Button
                                onClick={() => window.print()}
                                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                              >
                                <Download className="h-3.5 w-3.5 mr-1" /> PDF
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </Card>
                </div>
              )}

              {/* SECTION 6: Adaptive Practice & Quizzes */}
              {activeSection === 'quiz' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <TrendingUp className="h-5 w-5 text-indigo-600" />
                          Adaptive Practice &amp; Assessment Engine
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Scaffolding complexity dynamically: Foundation, Standard, and Advanced levels.
                        </p>
                      </div>

                      <AcademicExportDropdown
                        classNameTitle={selectedClass}
                        subjectName={selectedSubject}
                        chapterNumber={activeChapter.number}
                        chapterTitle={activeChapter.title}
                        punjabiTitle={activeChapter.punjabiTitle}
                        selectedGroupTier={selectedGroupTier}
                        activeSection="quiz"
                        bundle={bundle}
                        label="Export Quizzes"
                        buttonSize="sm"
                      />
                    </div>

                    <div className="space-y-4">
                      {(bundle.adaptiveQuestions || []).length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                          No adaptive quiz questions created yet. Click &quot;Create with AI&quot; to generate questions for this chapter.
                        </div>
                      ) : (
                        (bundle.adaptiveQuestions || []).map((q, idx) => {
                          const isRevealed = adaptiveRevealed[q.id];
                          const selectedOption = adaptiveUserAnswers[q.id];

                          return (
                            <div
                              key={q.id}
                              className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-3"
                            >
                              <div className="flex items-center justify-between">
                                <Badge className="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 text-[10px] font-bold">
                                  Question {idx + 1} • {q.difficulty} Level
                                </Badge>
                                {q.scaffoldingHint && (
                                  <span className="text-xs text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                                    <Lightbulb className="h-3.5 w-3.5" /> Hint: {q.scaffoldingHint}
                                  </span>
                                )}
                              </div>

                              <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{q.question}</h4>

                              {q.options && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                                  {q.options.map((opt, i) => {
                                    const isPicked = selectedOption === opt;
                                    const isCorrect = opt === q.correctAnswer;
                                    let btnStyle = 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200';
                                    if (isRevealed) {
                                      if (isCorrect) btnStyle = 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300 font-bold';
                                      else if (isPicked) btnStyle = 'bg-rose-100 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-300';
                                    } else if (isPicked) {
                                      btnStyle = 'bg-indigo-600 text-white font-bold border-indigo-600';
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
                                  className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                                >
                                  {isRevealed ? 'Hide Explanation' : 'Verify Answer'}
                                </Button>
                                {isRevealed && (
                                  <span className="text-xs font-bold text-emerald-600">Correct: {q.correctAnswer}</span>
                                )}
                              </div>

                              {isRevealed && (
                                <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 text-xs text-indigo-950 dark:text-indigo-200 leading-relaxed">
                                  <strong>Rationale:</strong> {q.explanation}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </Card>
                </div>
              )}

              {/* SECTION 7: Concept Mastery Map */}
              {activeSection === 'mastery' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <BrainCircuit className="h-5 w-5 text-indigo-600" />
                          AI Concept Mastery Map
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Live mastery tracking based on quizzes, assignments, and test evidence.
                        </p>
                      </div>

                      <AcademicExportDropdown
                        classNameTitle={selectedClass}
                        subjectName={selectedSubject}
                        chapterNumber={activeChapter.number}
                        chapterTitle={activeChapter.title}
                        punjabiTitle={activeChapter.punjabiTitle}
                        selectedGroupTier={selectedGroupTier}
                        activeSection="mastery"
                        bundle={bundle}
                        label="Export Mastery"
                        buttonSize="sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {(bundle.masteryMap || []).length === 0 ? (
                        <div className="col-span-full rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                          No concept mastery assessments recorded yet for this chapter.
                        </div>
                      ) : (
                        (bundle.masteryMap || []).map((m) => {
                          const badgeStyle =
                            m.status === 'Mastered'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300'
                              : m.status === 'Developing'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300'
                              : m.status === 'Weak'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300'
                              : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-300';

                          return (
                            <div
                              key={m.id}
                              className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">{m.conceptName}</h4>
                                  {m.punjabiName && (
                                    <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">{m.punjabiName}</span>
                                  )}
                                </div>
                                <Badge className={`${badgeStyle} text-[10px] font-bold`}>
                                  {m.status} ({m.evidenceScore}%)
                                </Badge>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{m.explanation}</p>
                              <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-700">
                                <strong>Evidence:</strong> {m.evidenceSource}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </Card>
                </div>
              )}

              {/* SECTION 8: Personalized Revision */}
              {activeSection === 'revision' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Calendar className="h-5 w-5 text-indigo-600" />
                          Personalized Revision Schedule
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Targeted retention drills organized by urgency priority.
                        </p>
                      </div>

                      <AcademicExportDropdown
                        classNameTitle={selectedClass}
                        subjectName={selectedSubject}
                        chapterNumber={activeChapter.number}
                        chapterTitle={activeChapter.title}
                        punjabiTitle={activeChapter.punjabiTitle}
                        selectedGroupTier={selectedGroupTier}
                        activeSection="revision"
                        bundle={bundle}
                        label="Export Revision"
                        buttonSize="sm"
                      />
                    </div>

                    <div className="space-y-3">
                      {(bundle.revisionSchedule || []).length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                          No personalized revision tasks scheduled yet.
                        </div>
                      ) : (
                        (bundle.revisionSchedule || []).map((rev) => (
                          <div
                            key={rev.id}
                            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[10px] font-bold">
                                  {rev.urgency} Priority
                                </Badge>
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{rev.conceptName}</h4>
                              </div>
                              <p className="text-xs text-slate-500">{rev.reason}</p>
                              <p className="text-xs text-indigo-600 font-semibold">Resource: {rev.suggestedResource}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs text-slate-500">Retest: {rev.recommendedRetestDate}</span>
                              <Button size="sm" className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
                                Start Review
                              </Button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </Card>
                </div>
              )}

              {/* SECTION 9: Syllabus Alignment */}
              {activeSection === 'alignment' && (
                <div className="space-y-6">
                  <Card className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <FileCheck2 className="h-5 w-5 text-indigo-600" />
                          Textbook &amp; Syllabus Alignment Audit
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Verified match between SGPC curriculum benchmarks and learning objectives.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge className="bg-emerald-600 text-white text-xs px-3 py-1 font-bold">
                          Alignment Score: {bundle.alignmentReport?.overallScore ? `${bundle.alignmentReport.overallScore}%` : 'Pending'}
                        </Badge>
                        <AcademicExportDropdown
                          classNameTitle={selectedClass}
                          subjectName={selectedSubject}
                          chapterNumber={activeChapter.number}
                          chapterTitle={activeChapter.title}
                          punjabiTitle={activeChapter.punjabiTitle}
                          selectedGroupTier={selectedGroupTier}
                          activeSection="alignment"
                          bundle={bundle}
                          label="Export Audit"
                          buttonSize="sm"
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 space-y-2">
                      <h4 className="text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider">
                        Verified Curriculum Alignment
                      </h4>
                      {(bundle.alignmentReport?.alignedOutcomes || []).length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No curriculum alignment audit recorded yet for this chapter.
                        </p>
                      ) : (
                        <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                          {(bundle.alignmentReport?.alignedOutcomes || []).map((ao, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="text-emerald-600 font-bold">✓</span>
                              <span>{ao}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </Card>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DIALOG 1: Upload Textbook Chapter */}
      <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
        <DialogContent className="sm:max-w-[550px] rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <UploadCloud className="h-5 w-5 text-indigo-600" />
              Upload {uploadMaterialType === 'textbook' ? 'Textbook' : uploadMaterialType === 'notebook' ? 'Notebook' : 'Workbook'} Material
            </DialogTitle>
            <DialogDescription className="text-xs">
              Add a PDF, document, spreadsheet, or text file. The material will be attached to this chapter for teachers and students.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3 text-xs">
            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 block">Material Type</label>
              <select
                value={uploadMaterialType}
                onChange={(e) => setUploadMaterialType(e.target.value as AcademicMaterialType)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold outline-none"
              >
                <option value="textbook">Textbook / Chapter</option>
                <option value="notebook">Notebook / Class Notes</option>
                <option value="workbook">Workbook / Practice Book</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 block">Choose File</label>
              <Input
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md,.csv,.json,.xls,.xlsx,.ppt,.pptx,image/*"
                onChange={(e) => {
                  const nextFile = e.target.files?.[0] || null;
                  setUploadFile(nextFile);
                  if (nextFile && !uploadFileName) setUploadFileName(nextFile.name.replace(/\.[^.]+$/, ''));
                }}
                className="h-10 rounded-xl text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-indigo-700"
              />
              <p className="mt-1 text-[10px] text-slate-500">Text previews are extracted automatically for files up to 1 MB.</p>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 block">File Name</label>
              <Input
                placeholder="e.g. Chapter 2 Notes"
                value={uploadFileName}
                onChange={(e) => setUploadFileName(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 block">Page Range</label>
              <Input
                placeholder="e.g. Pages 20-35"
                value={uploadPageRange}
                onChange={(e) => setUploadPageRange(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 block">Text Content / Notes</label>
              <textarea
                rows={4}
                placeholder="Paste chapter text or key headings here..."
                value={uploadRawText}
                onChange={(e) => setUploadRawText(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUploadDialogOpen(false)} className="rounded-xl text-xs font-bold">
              Cancel
            </Button>
            <Button
              onClick={handleProcessTextbookUpload}
              disabled={isExtracting || (!uploadFileName.trim() && !uploadFile)}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
            >
              {isExtracting ? 'Processing material...' : uploadMaterialType === 'textbook' ? 'Save & Extract Chapter' : 'Save Material'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: Create Educational Content */}
      <Dialog open={isCreatorOpen} onOpenChange={setIsCreatorOpen}>
        <DialogContent className="sm:max-w-[550px] rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              Chapter Content &amp; Assessment Creator
            </DialogTitle>
            <DialogDescription className="text-xs">
              Generate aligned quizzes, tests, worksheets, and rubrics for {activeChapter?.title || 'this chapter'}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold mb-1 block">Format</label>
                <select
                  value={creatorType}
                  onChange={(e: any) => setCreatorType(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold outline-none"
                >
                  <option value="worksheet">Printable Revision Worksheet</option>
                  <option value="quiz">Chapter MCQ Quiz</option>
                  <option value="test">Topic-Wise Assessment Test</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold mb-1 block">Difficulty</label>
                <select
                  value={creatorDifficulty}
                  onChange={(e: any) => setCreatorDifficulty(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold outline-none"
                >
                  <option value="Foundation">Foundation</option>
                  <option value="Standard">Standard</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold mb-1 block">Number of Questions ({creatorQuestionCount})</label>
              <input
                type="range"
                min={3}
                max={15}
                value={creatorQuestionCount}
                onChange={(e) => setCreatorQuestionCount(Number(e.target.value))}
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreatorOpen(false)} className="rounded-xl text-xs font-bold">
              Cancel
            </Button>
            <Button
              onClick={handleGenerateEducationalContent}
              disabled={isGeneratingContent}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
            >
              {isGeneratingContent ? 'Generating with AI...' : 'Generate & Add to Chapter'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 3: Link Video */}
      <Dialog open={isVideoAddDialogOpen} onOpenChange={setIsVideoAddDialogOpen}>
        <DialogContent className="sm:max-w-[500px] rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <Video className="h-5 w-5 text-indigo-600" />
              Link Educational YouTube Video
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div>
              <label className="text-[11px] font-bold mb-1 block">Title</label>
              <Input
                placeholder="e.g. Banda Singh Bahadur Campaign & Reforms"
                value={newVideoTitle}
                onChange={(e) => setNewVideoTitle(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold mb-1 block">YouTube URL</label>
              <Input
                placeholder="https://www.youtube.com/watch?v=..."
                value={newVideoUrl}
                onChange={(e) => setNewVideoUrl(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold mb-1 block">Language</label>
              <select
                value={newVideoLanguage}
                onChange={(e: any) => setNewVideoLanguage(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold outline-none"
              >
                <option value="Punjabi">Punjabi</option>
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold mb-1 block">Description</label>
              <Input
                placeholder="Brief pedagogical summary..."
                value={newVideoDesc}
                onChange={(e) => setNewVideoDesc(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsVideoAddDialogOpen(false)} className="rounded-xl text-xs font-bold">
              Cancel
            </Button>
            <Button onClick={handleAddVideo} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
              Approve &amp; Link Video
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 4: AI Study Assistant */}
      <Dialog open={aiTutorOpen} onOpenChange={setAiTutorOpen}>
        <DialogContent className="sm:max-w-[550px] rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <Bot className="h-5 w-5 text-indigo-600" />
              AI Learning &amp; Concept Assistant
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ask questions aligned with the approved chapter curriculum.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="flex gap-2">
              <Input
                placeholder="e.g. Explain the abolition of the Zamindari system in simple terms..."
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                className="h-10 rounded-xl text-xs"
              />
              <Button onClick={handleAiAsk} disabled={isAiLoading} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs">
                {isAiLoading ? 'Thinking...' : 'Ask AI'}
              </Button>
            </div>

            {aiResponse && (
              <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line text-xs">
                {aiResponse}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Class Learning Groups & Remedial Classes Hub */}
      <LearningGroupsManager
        className={selectedClass}
        subjectName={selectedSubject}
        open={isLearningGroupsManagerOpen}
        onOpenChange={setIsLearningGroupsManagerOpen}
        onGroupSelected={(tier) => setSelectedGroupTier(tier)}
      />
    </div>
  );
}
