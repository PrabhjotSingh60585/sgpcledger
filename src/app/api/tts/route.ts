import { NextResponse } from "next/server";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
    return Buffer.from(buffer).toString('base64');
}

export async function POST(req: Request) {
    try {
        const { text, language } = await req.json();
        
        if (!text) {
            return NextResponse.json({ error: "No text provided" }, { status: 400 });
        }

        const langCode = language === 'Punjabi' ? 'pa' : 'en';
        const ttsText = text.slice(0, 180);
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${langCode}&client=tw-ob&q=${encodeURIComponent(ttsText)}`;
        
        const res = await fetch(url);
        if (!res.ok) {
            return NextResponse.json({ error: "Failed to fetch TTS audio from Google" }, { status: res.status });
        }
        
        const buffer = await res.arrayBuffer();
        const base64 = arrayBufferToBase64(buffer);
        
        return NextResponse.json({
            media: `data:audio/mp3;base64,${base64}`,
            error: null
        });
    } catch (e: any) {
        console.error("TTS Route Error:", e);
        return NextResponse.json({ media: null, error: e.message || "Failed to generate speech" }, { status: 500 });
    }
}
