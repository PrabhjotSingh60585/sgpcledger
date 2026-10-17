import { NextResponse } from "next/server";
import { openai, isOpenAIConfigured } from "@/lib/openai";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
    return Buffer.from(buffer).toString('base64');
}

export async function POST(req: Request) {
    try {
        const { text, language } = await req.json();
        
        if (!text || typeof text !== 'string') {
            return NextResponse.json({ error: "No text provided" }, { status: 400 });
        }

        const isPunjabi = language === 'Punjabi' || /[\u0A00-\u0A7F]/.test(text);
        // Clean text for natural speech synthesis: strip markdown formatting
        const cleanSpeechText = text
            .replace(/[*_#`~\[\]\(\)]/g, '')
            .replace(/https?:\/\/\S+/g, '')
            .slice(0, 450)
            .trim();

        if (!cleanSpeechText) {
            return NextResponse.json({ media: null, error: "Empty speech text" }, { status: 400 });
        }

        // 1. Try official OpenAI Text-To-Speech (TTS)
        if (isOpenAIConfigured && openai) {
            try {
                // OpenAI 'tts-1' supports multimodal languages including natural Gurmukhi Punjabi and English
                // 'alloy' and 'onyx' offer neutral institutional pronunciation
                const mp3Response = await openai.audio.speech.create({
                    model: "tts-1",
                    voice: isPunjabi ? "onyx" : "alloy",
                    input: cleanSpeechText,
                    response_format: "mp3",
                    speed: isPunjabi ? 0.95 : 1.0, // Slightly paced for optimal Gurmukhi clarity
                });

                const arrayBuffer = await mp3Response.arrayBuffer();
                const base64Audio = arrayBufferToBase64(arrayBuffer);

                return NextResponse.json({
                    media: `data:audio/mp3;base64,${base64Audio}`,
                    engine: 'openai',
                    language: isPunjabi ? 'Punjabi' : 'English',
                    error: null
                });
            } catch (openAiTtsErr) {
                console.warn("OpenAI TTS error, falling back to backup TTS engine:", openAiTtsErr);
            }
        }

        // 2. High-reliability fallback: Google Translate TTS stream
        const langCode = isPunjabi ? 'pa' : 'en';
        const fallbackText = cleanSpeechText.slice(0, 180);
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${langCode}&client=tw-ob&q=${encodeURIComponent(fallbackText)}`;
        
        const res = await fetch(url);
        if (res.ok) {
            const buffer = await res.arrayBuffer();
            const base64 = arrayBufferToBase64(buffer);
            return NextResponse.json({
                media: `data:audio/mp3;base64,${base64}`,
                engine: 'fallback',
                language: isPunjabi ? 'Punjabi' : 'English',
                error: null
            });
        }
        
        return NextResponse.json({ media: null, error: "TTS generation unavailable" }, { status: 503 });
    } catch (e: any) {
        console.error("TTS Route Error:", e);
        return NextResponse.json({ media: null, error: e.message || "Failed to generate speech" }, { status: 500 });
    }
}
