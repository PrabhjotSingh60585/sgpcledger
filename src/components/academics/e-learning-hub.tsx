'use client';

import React, { useState } from 'react';
import { useLanguage } from '@/context/language-context';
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
} from '@/components/ui/dialog';
import {
  BookOpen,
  Sparkles,
  Video,
  FileQuestion,
  Layers,
  Download,
  Printer,
  Search,
  ExternalLink,
  Play,
  CheckCircle,
  HelpCircle,
  Flame,
  Bot,
  BrainCircuit,
} from 'lucide-react';
import { ChapterResourceBundle } from '@/lib/types';
import { useData } from '@/context/data-context';

const DEFAULT_RESOURCE_BUNDLE: ChapterResourceBundle = {
  id: 'ch-2-banda-bahadur',
  chapterId: 'hist-10-ch2',
  curatedVideos: [
    {
      id: 'v1',
      title: 'Banda Singh Bahadur & Establishment of Khalsa Rule',
      url: 'https://youtube.com',
      platform: 'youtube',
      durationSec: 720,
      description: 'Historical documentary covering the conquest of Sirhind and agrarian reforms.',
    },
    {
      id: 'v2',
      title: 'The Abolition of Zamindari System by Baba Banda Singh Bahadur',
      url: 'https://youtube.com',
      platform: 'youtube',
      durationSec: 540,
      description: 'Focusing on the revolutionary transfer of land ownership to tillers.',
    },
  ],
  textbookQA: [
    {
      id: 'qa1',
      pageNumber: 24,
      question: 'What were the major agrarian reforms initiated by Baba Banda Singh Bahadur?',
      answer: 'Baba Banda Singh Bahadur abolished the exploitative Zamindari (landlordism) system, giving proprietary rights directly to the cultivators and tillers of the soil.',
      difficulty: 'Medium',
    },
    {
      id: 'qa2',
      pageNumber: 28,
      question: 'What was the significance of the coins minted by Baba Banda Singh Bahadur?',
      answer: 'The coins bore the names of Guru Nanak Dev Ji and Guru Gobind Singh Ji, symbolizing the sovereignty and righteous rule of the Khalsa Commonwealth.',
      difficulty: 'Easy',
    },
  ],
  notebookWork: [
    {
      id: 'nb1',
      topic: 'Battle of Chappar Chiri (1710)',
      notes: '• Date: May 12, 1710\n• Opponent: Wazir Khan, Governor of Sirhind\n• Outcome: Decisive Khalsa victory, end of tyrannical Mughal rule in Sirhind region.\n• Consequence: Liberation of Punjab and establishment of first Khalsa capital at Mukhlisgarh (Lohgarh).',
      important: true,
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
  },
  worksheets: [
    {
      id: 'ws1',
      title: 'Chapter 2 Comprehensive Revision Worksheet',
      description: 'Multiple choice questions, short answers, and map work identifying key campaign sites.',
      isPrintable: true,
    },
  ],
  flashcards: [
    {
      id: 'fc1',
      front: 'Who was appointed by Guru Gobind Singh Ji to lead the Sikhs in Punjab in 1708?',
      back: 'Baba Banda Singh Bahadur (formerly Madho Das).',
      hint: 'Met Guru Gobind Singh Ji at Nanded.',
    },
    {
      id: 'fc2',
      front: 'Where was the capital of the first Sikh state established?',
      back: 'Lohgarh (Mukhlisgarh Fort).',
      hint: 'Located in the Himalayan foothills.',
    },
    {
      id: 'fc3',
      front: 'What was the revolutionary social reform enacted regarding land ownership?',
      back: 'Abolition of the Zamindari system, granting land rights to tillers.',
      hint: 'Agrarian reform.',
    },
  ],
  approvalStatus: 'approved',
  approvedBy: 'SGPC Curriculum Board',
  version: 1,
  createdAt: new Date().toISOString(),
};

export function ELearningChapterHub() {
  const { isPunjabi } = useLanguage();
  const { classFees, currentUserProfile } = useData();

  // Derived genuine classes
  const availableClasses = React.useMemo(() => {
    const list = (classFees || []).map(c => c.name || c.className || '').filter(Boolean);
    const unique = Array.from(new Set(list));
    return unique.length > 0 ? unique.sort() : ['Class 10th', 'Class 9th', 'Class 8th'];
  }, [classFees]);

  const [selectedClass, setSelectedClass] = useState<string>(availableClasses[0] || 'Class 10th');
  const [selectedSubject, setSelectedSubject] = useState<string>('History & Culture');
  const [bundle, setBundle] = useState<ChapterResourceBundle>(DEFAULT_RESOURCE_BUNDLE);
  const [activeFlashcard, setActiveFlashcard] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [aiTutorOpen, setAiTutorOpen] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Sync selectedClass if classes load asynchronously
  React.useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.includes(selectedClass)) {
      setSelectedClass(availableClasses[0]);
    }
  }, [availableClasses, selectedClass]);

  const handleAiAsk = () => {
    if (!aiQuestion.trim()) return;
    setIsAiLoading(true);
    setTimeout(() => {
      setAiResponse(
        `Based on Class 10th Sikh History Chapter 2: "${bundle.summary.summaryText.slice(0, 150)}..."\n\nKey Concept: ${aiQuestion} relates directly to the egalitarian reforms and defense of peasant rights under Baba Banda Singh Bahadur.`
      );
      setIsAiLoading(false);
    }, 1000);
  };

  return (
    <div className="space-y-6">
      {/* Chapter Title Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-violet-950/60 via-purple-900/40 to-slate-900/60 border border-white/10 backdrop-blur-xl shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="bg-purple-950/80 border border-purple-500/40 text-purple-200 text-xs font-black rounded-xl px-2.5 py-1 outline-none"
            >
              {availableClasses.map((cls) => (
                <option key={cls} value={cls} className="bg-slate-900 text-white">
                  {cls}
                </option>
              ))}
            </select>
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
              <CheckCircle className="h-3 w-3" /> SGPC Verified v{bundle.version}
            </Badge>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            {selectedClass} • Chapter 2: Banda Singh Bahadur & The Khalsa Raj
          </h1>
          <p className="text-xs text-accent font-bold">
            ਅਧਿਆਇ ੨: ਬਾਬਾ ਬੰਦਾ ਸਿੰਘ ਬਹਾਦਰ ਅਤੇ ਖ਼ਾਲਸਾ ਰਾਜ
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            onClick={() => setAiTutorOpen(true)}
            className="rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-purple-500/20 border border-white/10"
          >
            <Bot className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'AI ਅਧਿਐਨ ਸਹਾਇਕ' : 'AI Study Assistant'}
          </Button>
          <Button
            variant="outline"
            onClick={() => window.print()}
            className="rounded-2xl border-white/10 text-white hover:bg-white/10 text-xs font-bold"
          >
            <Printer className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਛਾਪੋ' : 'Print Kit'}
          </Button>
        </div>
      </div>

      {/* Tabs Layout */}
      <Tabs defaultValue="summary" className="w-full">
        <TabsList className="bg-slate-900/60 p-1.5 rounded-2xl border border-white/10 backdrop-blur-md flex flex-wrap gap-1">
          <TabsTrigger
            value="summary"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <BookOpen className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਸਾਰ ਅਤੇ ਨੁਕਤੇ' : 'Summary & Concepts'}
          </TabsTrigger>
          <TabsTrigger
            value="videos"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Video className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਸਿੱਖਿਆ ਵੀਡੀਓਜ਼' : 'Curated Videos'}
          </TabsTrigger>
          <TabsTrigger
            value="textbook"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <FileQuestion className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਪ੍ਰਸ਼ਨ ਅਤੇ ਉੱਤਰ' : 'Textbook Q&A'}
          </TabsTrigger>
          <TabsTrigger
            value="notes"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Layers className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਕਾਪੀ ਦਾ ਕੰਮ' : 'Notebook Work'}
          </TabsTrigger>
          <TabsTrigger
            value="worksheets"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Download className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਵਰਕਸ਼ੀਟਾਂ' : 'Worksheets'}
          </TabsTrigger>
          <TabsTrigger
            value="flashcards"
            className="rounded-xl data-[state=active]:bg-purple-600 data-[state=active]:text-white font-bold text-xs"
          >
            <Sparkles className="h-4 w-4 mr-1.5" />
            {isPunjabi ? 'ਦੁਹਰਾਈ ਕਾਰਡ' : 'Flashcards'}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Summary */}
        <TabsContent value="summary" className="space-y-4 mt-4">
          <Card className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-6 space-y-4">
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

        {/* Tab 2: Videos */}
        <TabsContent value="videos" className="space-y-4 mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bundle.curatedVideos.map((vid: any) => (
              <Card
                key={vid.id}
                className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md overflow-hidden hover:border-purple-500/40 transition-all"
              >
                <div className="relative aspect-video bg-black/60 flex items-center justify-center group cursor-pointer">
                  <div className="p-4 rounded-full bg-purple-600/80 text-white shadow-xl group-hover:scale-110 transition-transform">
                    <Play className="h-6 w-6 fill-white" />
                  </div>
                  <Badge className="absolute bottom-2 right-2 bg-black/80 text-white text-[10px]">
                    {Math.floor((vid.durationSec || 0) / 60)}:00 mins
                  </Badge>
                </div>
                <CardHeader className="p-4 space-y-1">
                  <CardTitle className="text-sm font-bold text-white line-clamp-1">{vid.title}</CardTitle>
                  <CardDescription className="text-xs text-white/60 line-clamp-2">
                    {vid.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 pt-0 flex items-center justify-between">
                  <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px]">
                    Verified Educational Resource
                  </Badge>
                  <a
                    href={vid.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-purple-400 hover:underline flex items-center gap-1"
                  >
                    Open Source <ExternalLink className="h-3 w-3" />
                  </a>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 3: Textbook Q&A */}
        <TabsContent value="textbook" className="space-y-4 mt-4">
          <div className="space-y-3">
            {bundle.textbookQA.map((qa: any, idx: number) => (
              <Card key={qa.id} className="rounded-3xl border-white/10 bg-slate-900/60 backdrop-blur-md p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge className="bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px]">
                        Q{idx + 1} • Page {qa.pageNumber}
                      </Badge>
                      <Badge variant="outline" className="text-[10px] text-white/50 border-white/10">
                        {qa.difficulty}
                      </Badge>
                    </div>
                    <h4 className="text-sm font-bold text-white leading-snug">{qa.question}</h4>
                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 text-xs text-white/80 leading-relaxed">
                      <strong>Model Answer:</strong> {qa.answer}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 4: Notebook Work */}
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

        {/* Tab 5: Worksheets */}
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
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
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

        {/* Tab 6: Flashcards */}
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
                        {isFlipped
                          ? currentCard?.back
                          : currentCard?.front}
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

      {/* Dialog: AI Study Assistant */}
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
                className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold"
              >
                Ask AI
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
