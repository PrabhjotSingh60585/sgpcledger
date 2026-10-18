'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
    X, 
    Send, 
    Volume2, 
    VolumeX, 
    Volume1,
    Play,
    Pause,
    Square,
    ShieldCheck, 
    Mic,
    MicOff,
    RefreshCcw,
    Loader2,
    Languages,
    FileSearch,
    Upload,
    Camera,
    Image as ImageIcon,
    Sparkles,
    Headphones
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';
import { useData } from '@/context/data-context';

interface Message {
    id: string;
    role: 'user' | 'model';
    content: string;
    audio?: string;
    mediaUrl?: string;
    isAudioLoading?: boolean;
}

const QUICK_ACTIONS = [
    { label: "Fees & Collections", query: "Summarize student fee recovery, pending ledger dues, and digital gateway reconciliation." },
    { label: "EPF 1/24 & Salary", query: "Explain the EPF Admin Charges (1/24) calculation logic used in the institutional salary bill." },
    { label: "BRS & Cash Book", query: "What are the steps to reconcile a bank statement with the office cash book?" },
    { label: "Procurement & PO", query: "Audit active purchase orders and check pending vendor bill reviews." },
    { label: "Staff Advances", query: "Check outstanding staff advances from purchase and payroll recovery." },
    { label: "Grant Rules", query: "What are the rules for adjusting expenses against a Grant-in-Aid portfolio?" },
    { label: "Surveys & Forms", query: "How do I audit and clear survey responses or launch a staff posting form?" },
    { label: "Fleet & Transport", query: "What are the fuel and route expense guidelines for branch vehicles?" },
    { label: "Inventory & Stock", query: "Check low stock alerts and physical verification tally steps." }
];

export function FloatingChatbot({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const { toast } = useToast();
    const { currentUser, currentBranchId, currentUserRole } = useData();
    const [isSoundEnabled, setIsSoundEnabled] = React.useState(true);
    const [isListening, setIsListening] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [stagedMedia, setStagedMedia] = React.useState<string | null>(null);
    const [messages, setMessages] = React.useState<Message[]>([
        { 
            id: 'welcome', 
            role: 'model', 
            content: 'Sat Sri Akal! I am your Latest Finance Assistant. Powered by OpenAI, I can analyze your document scans and stream answers in real-time. How can I help you?' 
        }
    ]);
    const [language, setLanguage] = React.useState<'English' | 'Punjabi'>('English');
    const [isProcessing, setIsProcessing] = React.useState(false);
    const [isPlayingId, setIsPlayingId] = React.useState<string | null>(null);
    const [isPaused, setIsPaused] = React.useState(false);
    const [volume, setVolume] = React.useState(1.0);
    const audioRef = React.useRef<HTMLAudioElement | null>(null);
    const scrollRef = React.useRef<HTMLDivElement>(null);
    const recognitionRef = React.useRef<any>(null);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const videoRef = React.useRef<HTMLVideoElement>(null);
    const [showCamera, setShowCamera] = React.useState(false);

    React.useEffect(() => {
        if (typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
            const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
            recognitionRef.current = new SpeechRecognition();
            recognitionRef.current.continuous = false;
            recognitionRef.current.interimResults = false;

            recognitionRef.current.onresult = (event: any) => {
                const transcript = event.results[0][0].transcript;
                setQuery(transcript);
                setIsListening(false);
                toast({ title: "Voice Captured", description: "Query ready to send." });
            };

            recognitionRef.current.onerror = () => setIsListening(false);
            recognitionRef.current.onend = () => setIsListening(false);
        }
    }, [toast]);

    // Cleanup audio resources on unmount
    React.useEffect(() => {
        return () => {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current.src = '';
            }
        };
    }, []);

    const playAudio = (src: string, id: string) => {
        if (audioRef.current) {
            // Stop and release previous audio before starting new track
            audioRef.current.pause();
            audioRef.current.src = src;
            audioRef.current.volume = volume;
            audioRef.current.load();
            audioRef.current.play().then(() => {
                setIsPlayingId(id);
                setIsPaused(false);
            }).catch(e => {
                console.warn("Audio playback issue:", e);
                setIsPlayingId(null);
                setIsPaused(false);
            });

            audioRef.current.onended = () => {
                setIsPlayingId(null);
                setIsPaused(false);
            };
            audioRef.current.onerror = () => {
                setIsPlayingId(null);
                setIsPaused(false);
            };
        }
    };

    const handlePauseAudio = () => {
        if (audioRef.current && isPlayingId) {
            audioRef.current.pause();
            setIsPaused(true);
        }
    };

    const handleResumeAudio = () => {
        if (audioRef.current && isPlayingId && isPaused) {
            audioRef.current.play().then(() => {
                setIsPaused(false);
            }).catch(() => {});
        }
    };

    const handleStopAudio = () => {
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.currentTime = 0;
            setIsPlayingId(null);
            setIsPaused(false);
        }
    };

    const handleVolumeChange = (newVol: number) => {
        setVolume(newVol);
        if (audioRef.current) {
            audioRef.current.volume = newVol;
        }
    };

    const handleSend = async (customQuery?: string) => {
        const activeQuery = customQuery || query;
        if ((!activeQuery.trim() && !stagedMedia) || isProcessing) return;

        const userMsgId = Date.now().toString();
        const userMsg: Message = { 
            id: userMsgId, 
            role: 'user', 
            content: activeQuery || "Analyze this document:",
            mediaUrl: stagedMedia || undefined
        };
        
        setMessages(prev => [...prev, userMsg]);
        const currentMedia = stagedMedia;
        setQuery('');
        setStagedMedia(null);
        setIsProcessing(true);

        const aiMsgId = (Date.now() + 1).toString();
        setMessages(prev => [...prev, { id: aiMsgId, role: 'model', content: '' }]);
        
        try {
            const history = messages.filter(m => m.id !== 'welcome' && m.id !== 'reset').map(m => ({
                role: m.role === 'model' ? 'model' : 'user',
                content: [{ text: m.content }]
            }));

            const response = await fetch('/api/ai', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    prompt: activeQuery, 
                    history, 
                    mediaUrl: currentMedia,
                    language,
                    branchId: currentBranchId,
                    role: currentUserRole,
                    userId: currentUser?.uid
                }),
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || "Network response was not ok");
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            let accumulatedContent = '';

            if (reader) {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    const chunk = decoder.decode(value, { stream: true });
                    accumulatedContent += chunk;
                    setMessages(prev => prev.map(msg => msg.id === aiMsgId ? { ...msg, content: accumulatedContent } : msg));
                }
            }

            if (accumulatedContent) {
                setMessages(prev => prev.map(msg => msg.id === aiMsgId ? { ...msg, isAudioLoading: true } : msg));
                
                const isGurmukhi = /[\u0A00-\u0A7F]/.test(accumulatedContent);
                const ttsLang = isGurmukhi ? 'Punjabi' : language;
                
                const ttsRes = await fetch('/api/tts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text: accumulatedContent, language: ttsLang })
                });
                
                let media = null;
                if (ttsRes.ok) {
                    const ttsData = await ttsRes.json();
                    media = ttsData.media;
                }
                
                if (media) {
                    setMessages(prev => prev.map(msg => msg.id === aiMsgId ? { ...msg, audio: media, isAudioLoading: false } : msg));
                    if (isSoundEnabled) {
                        playAudio(media, aiMsgId);
                    }
                } else {
                    setMessages(prev => prev.map(msg => msg.id === aiMsgId ? { ...msg, isAudioLoading: false } : msg));
                }
            }
        } catch (e: any) {
            console.error("Chat Error:", e);
            setMessages(prev => prev.map(msg => msg.id === aiMsgId ? { ...msg, content: `Error: ${e.message}. Please check your API configuration.` } : msg));
        } finally {
            setIsProcessing(false);
        }
    };

    const handleSpeakManual = (message: Message) => {
        if (isPlayingId === message.id) {
            if (isPaused) {
                handleResumeAudio();
            } else {
                handlePauseAudio();
            }
            return;
        }

        if (message.audio) {
            playAudio(message.audio, message.id);
        } else if (!message.isAudioLoading) {
            handleReGenerateAudio(message);
        }
    };

    const handleReGenerateAudio = async (message: Message) => {
        setMessages(prev => prev.map(msg => msg.id === message.id ? { ...msg, isAudioLoading: true } : msg));
        try {
            const isGurmukhi = /[\u0A00-\u0A7F]/.test(message.content);
            const ttsLang = isGurmukhi ? 'Punjabi' : language;
            
            const ttsRes = await fetch('/api/tts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: message.content, language: ttsLang })
            });
            
            if (!ttsRes.ok) {
                const errorData = await ttsRes.json().catch(() => ({}));
                throw new Error(errorData.error || "Failed to generate speech");
            }
            
            const { media } = await ttsRes.json();
            if (media) {
                setMessages(prev => prev.map(msg => msg.id === message.id ? { ...msg, audio: media, isAudioLoading: false } : msg));
                playAudio(media, message.id);
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Audio Error", description: e.message });
            setMessages(prev => prev.map(msg => msg.id === message.id ? { ...msg, isAudioLoading: false } : msg));
        }
    }

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                setStagedMedia(e.target?.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const stopCamera = React.useCallback(() => {
        if (videoRef.current && videoRef.current.srcObject) {
            (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
            videoRef.current.srcObject = null;
        }
        setShowCamera(false);
    }, []);

    const handleCameraCapture = () => {
        if (videoRef.current) {
            const canvas = document.createElement('canvas');
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
            setStagedMedia(canvas.toDataURL('image/jpeg'));
            stopCamera();
        }
    };

    const handleCameraOpen = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            setShowCamera(true);
            setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
        } catch (err) {
            toast({ variant: 'destructive', title: 'Camera Error' });
        }
    };

    const toggleMasterSound = () => {
        const newState = !isSoundEnabled;
        setIsSoundEnabled(newState);
        if (!newState && audioRef.current) {
            audioRef.current.pause();
            setIsPlayingId(null);
        }
    };

    const toggleListening = () => {
        if (isListening) {
            recognitionRef.current?.stop();
            setIsListening(false);
        } else {
            if (recognitionRef.current) {
                recognitionRef.current.lang = language === 'English' ? 'en-US' : 'pa-IN';
                try {
                    recognitionRef.current.start();
                    setIsListening(true);
                } catch (e) { console.error("Mic start failed", e); }
            } else {
                toast({ variant: 'destructive', title: 'Not Supported', description: 'Speech recognition is not supported in this browser.' });
            }
        }
    };

    React.useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isProcessing]);

    if (!isOpen) return null;

    return (
        <Card className="fixed bottom-0 right-0 sm:bottom-6 sm:right-6 w-full sm:w-[450px] h-full sm:h-[650px] sm:max-w-[calc(100vw-2rem)] sm:max-h-[calc(100vh-8rem)] shadow-2xl rounded-none sm:rounded-[3rem] flex flex-col z-50 border-none sm:border-primary/20 overflow-hidden animate-in slide-in-from-bottom-10 glass-card bg-white/95 backdrop-blur-xl text-slate-900 no-print" style={{ resize: 'both', overflow: 'hidden' }}>
            <audio ref={audioRef} className="hidden" />
            <CardHeader className="bg-slate-900 text-white py-4 sm:py-5 px-6 sm:px-8 shrink-0">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 sm:gap-4">
                        <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-white/10 flex items-center justify-center border border-white/10">
                            <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6 text-amber-400" />
                        </div>
                        <div>
                            <CardTitle className="text-sm sm:text-base font-black uppercase tracking-tighter">Finance Assistant</CardTitle>
                            <div className="flex items-center gap-1.5 mt-0.5">
                                <div className="h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full bg-green-400 animate-pulse" />
                                <span className="text-[8px] sm:text-[10px] font-black text-white/40 uppercase tracking-widest">Live Audit Stream</span>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" className={cn("h-8 w-8 sm:h-9 sm:w-9 rounded-xl", isSoundEnabled ? "bg-white/20 text-white" : "text-white/40")} onClick={toggleMasterSound}>
                            {isSoundEnabled ? <Volume2 className="h-4 w-4 sm:h-5 sm:w-5" /> : <VolumeX className="h-4 w-4 sm:h-5 sm:w-5" />}
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl hover:bg-white/10" onClick={onClose}>
                            <X className="h-4 w-4 sm:h-5 sm:w-5" />
                        </Button>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="flex-1 p-0 overflow-hidden bg-muted/5">
                <ScrollArea className="h-full px-4 sm:px-6 py-6 sm:py-8" ref={scrollRef}>
                    <div className="space-y-6 sm:space-y-8">
                        {messages.map((m) => (
                            <div key={m.id} className={cn("flex flex-col", m.role === 'user' ? "items-end" : "items-start")}>
                                {m.mediaUrl && (
                                    <div className="relative w-32 h-32 mb-2 rounded-2xl overflow-hidden border-2 border-primary/10 shadow-md">
                                        <Image src={m.mediaUrl} alt="Document" fill className="object-cover" />
                                    </div>
                                )}
                                <div className={cn("max-w-[85%] p-5 rounded-[2rem] text-sm shadow-sm leading-relaxed", m.role === 'user' ? "bg-slate-900 text-white rounded-tr-none font-bold" : "bg-white text-slate-900 rounded-tl-none border border-slate-100 font-medium")}>
                                    <p className="whitespace-pre-wrap">{m.content || (m.role === 'model' && !isProcessing ? 'Thinking...' : '')}</p>
                                </div>
                                {m.role === 'model' && m.content && (
                                    <div className="flex items-center gap-2 mt-2.5 ml-2 bg-slate-50 border border-slate-200/60 rounded-full px-3 py-1 shadow-sm">
                                        {/* Play / Regenerate Button */}
                                        <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className={cn(
                                                "h-7 w-7 rounded-full border bg-white shadow-xs transition-all", 
                                                isPlayingId === m.id ? "text-primary border-primary/40 bg-primary/10" : "text-muted-foreground hover:text-primary"
                                            )} 
                                            onClick={() => handleSpeakManual(m)}
                                            disabled={m.isAudioLoading}
                                            title={isPlayingId === m.id ? (isPaused ? "Resume Audio" : "Pause Audio") : "Play Spoken Audio"}
                                        >
                                            {m.isAudioLoading ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                                            ) : isPlayingId === m.id ? (
                                                isPaused ? <Play className="h-3.5 w-3.5 text-primary fill-primary" /> : <Pause className="h-3.5 w-3.5 text-primary fill-primary" />
                                            ) : (
                                                <Volume2 className={cn("h-3.5 w-3.5", m.audio ? "text-primary" : "text-muted-foreground")} />
                                            )}
                                        </Button>

                                        {/* Stop Button (Active when this message is playing) */}
                                        {isPlayingId === m.id && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 rounded-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-all shadow-xs"
                                                onClick={handleStopAudio}
                                                title="Stop Audio Playback"
                                            >
                                                <Square className="h-3 w-3 fill-red-600" />
                                            </Button>
                                        )}

                                        <span className="text-[9px] font-black uppercase text-muted-foreground tracking-wider opacity-70">
                                            {m.isAudioLoading 
                                                ? 'Generating voice...' 
                                                : isPlayingId === m.id 
                                                    ? (isPaused ? 'Paused' : 'Playing') 
                                                    : m.audio 
                                                        ? 'Audio Ready' 
                                                        : 'Speak'}
                                        </span>
                                    </div>
                                )}
                            </div>
                        ))}
                        {isProcessing && !messages[messages.length - 1].content && (
                            <div className="flex items-start gap-2">
                                <div className="bg-white p-5 rounded-[2rem] rounded-tl-none border shadow-sm flex gap-1.5">
                                    <div className="h-2 w-2 bg-primary/30 rounded-full animate-bounce [animation-delay:-0.3s]" />
                                    <div className="h-2 w-2 bg-primary/30 rounded-full animate-bounce [animation-delay:-0.15s]" />
                                    <div className="h-2 w-2 bg-primary/30 rounded-full animate-bounce" />
                                </div>
                            </div>
                        )}
                    </div>
                </ScrollArea>
            </CardContent>

            <CardFooter className="p-6 border-t bg-white shrink-0 shadow-inner flex flex-col gap-4">
                {stagedMedia && (
                    <div className="relative w-20 h-20 rounded-xl overflow-hidden border-2 border-primary animate-in zoom-in">
                        <Image src={stagedMedia} alt="Staged" fill className="object-cover" />
                        <Button variant="destructive" size="icon" className="absolute top-0.5 right-0.5 h-5 w-5 rounded-md" onClick={() => setStagedMedia(null)}><X className="h-3 w-3" /></Button>
                    </div>
                )}
                <div className="flex flex-col w-full gap-4">
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                        {QUICK_ACTIONS.map((action) => (
                            <Button key={action.label} variant="outline" size="sm" className="rounded-full h-7 px-3 text-[10px] font-black uppercase tracking-tight border-primary/10 text-primary hover:bg-primary/5 whitespace-nowrap" onClick={() => handleSend(action.query)} disabled={isProcessing}>{action.label}</Button>
                        ))}
                    </div>
                    <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" className="bg-muted/30 text-slate-600 border-none text-[9px] font-black uppercase tracking-widest px-3 h-7 rounded-xl" onClick={() => setLanguage(l => l === 'English' ? 'Punjabi' : 'English')}>
                                    <Languages className="h-3 w-3 mr-1.5" /> {language}
                                </Button>
                                <Button variant="ghost" size="sm" className="h-7 p-0 text-[9px] font-black uppercase text-muted-foreground/60" onClick={() => setMessages([{ id: 'reset', role: 'model', content: 'Session cleared.' }])}>
                                    <RefreshCcw className="h-2.5 w-2.5 mr-1.5" /> Reset
                                </Button>
                            </div>
                            <div className="flex items-center gap-1">
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-primary hover:bg-primary/5" onClick={() => fileInputRef.current?.click()} title="Upload Scan"><Upload className="h-4 w-4" /></Button>
                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-primary hover:bg-primary/5" onClick={handleCameraOpen} title="Camera Scan"><Camera className="h-4 w-4" /></Button>
                                <input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                                <Input 
                                    placeholder={isListening ? "Listening..." : "Ask audit questions or upload docs..."} 
                                    value={query} 
                                    onChange={(e) => setQuery(e.target.value)} 
                                    onKeyDown={(e) => e.key === 'Enter' && handleSend()} 
                                    className={cn(
                                        "rounded-2xl bg-muted/50 border-none shadow-inner h-12 focus-visible:ring-primary/20 font-bold text-sm px-5 pr-12",
                                        isListening && "animate-pulse ring-2 ring-primary/20"
                                    )} 
                                />
                                <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    className={cn(
                                        "absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full transition-colors",
                                        isListening ? "text-red-500 bg-red-100 shadow-md" : "text-primary hover:bg-primary/10"
                                    )}
                                    onClick={toggleListening}
                                >
                                    {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                                </Button>
                            </div>
                            <Button size="icon" className="h-12 w-12 rounded-2xl shadow-xl shrink-0 bg-slate-900 active:scale-95 transition-all" onClick={() => handleSend()} disabled={isProcessing || (!query.trim() && !stagedMedia)}><Send className="h-5 w-5 text-amber-400" /></Button>
                        </div>
                    </div>
                </div>
            </CardFooter>

            {showCamera && (
                <div className="absolute inset-0 bg-black z-[100] flex flex-col p-6 space-y-4">
                    <div className="flex justify-between items-center">
                        <h3 className="text-white font-black uppercase text-xs tracking-widest">Audit Lens</h3>
                        <Button variant="ghost" size="icon" onClick={stopCamera} className="text-white hover:bg-white/10"><X className="h-5 w-5" /></Button>
                    </div>
                    <video ref={videoRef} className="flex-1 rounded-[2rem] bg-slate-900 border border-white/10" autoPlay muted playsInline />
                    <div className="flex gap-3">
                        <Button className="flex-1 h-14 rounded-2xl font-black text-sm uppercase tracking-widest bg-white text-black hover:bg-white/90" onClick={handleCameraCapture}>Snap Proof</Button>
                        <Button className="flex-1 h-14 rounded-2xl font-black text-sm uppercase tracking-widest border-white/20 text-white" variant="outline" onClick={stopCamera}>Discard</Button>
                    </div>
                </div>
            )}
        </Card>
    );
}
