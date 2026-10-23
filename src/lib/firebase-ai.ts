'use client';

import { firebaseApp } from '@/firebase/firebase';
import { getAI, getGenerativeModel, GoogleAIBackend, type Part } from 'firebase/ai';

// Firebase AI Logic routes this model through the selected Firebase project.
// Keep the model ID stable and supported by the Gemini Developer API backend.
const MODEL_ID = 'gemini-2.5-flash';

type AIOptions = {
  systemInstruction?: string;
  mediaUrl?: string;
  json?: boolean;
};

function makeModel(options: AIOptions = {}) {
  const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() });
  return getGenerativeModel(ai, {
    model: MODEL_ID,
    ...(options.systemInstruction ? { systemInstruction: options.systemInstruction } : {}),
    generationConfig: options.json
      ? { responseMimeType: 'application/json', temperature: 0.25 }
      : { temperature: 0.45, maxOutputTokens: 4096 },
  });
}

function explainAIError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error || 'Unknown error');
  const normalized = message.toLowerCase();

  if (normalized.includes('api key not valid') || normalized.includes('invalid api key')) {
    return new Error('The configured Firebase project cannot authorize AI requests. Check Firebase AI Logic and the Web API key restrictions for this project.');
  }
  if (normalized.includes('permission_denied') || normalized.includes('403')) {
    return new Error('Firebase AI Logic is not enabled or this app is not authorized. Enable AI Logic for the Firebase project and configure App Check if enforcement is active.');
  }
  if (normalized.includes('not found') || normalized.includes('404') || normalized.includes('unsupported')) {
    return new Error(`The selected Firebase AI model (${MODEL_ID}) is unavailable for this project or backend.`);
  }
  if (normalized.includes('quota') || normalized.includes('resource_exhausted') || normalized.includes('429')) {
    return new Error('Firebase AI quota is temporarily exhausted. Try again later or review the project quota and billing settings.');
  }
  if (normalized.includes('network') || normalized.includes('fetch')) {
    return new Error('Unable to reach Firebase AI. Check the internet connection and try again.');
  }
  return new Error(message || 'Firebase AI request failed.');
}

function requestParts(prompt: string, mediaUrl?: string): Part[] {
  const parts: Part[] = [{ text: prompt }];
  if (!mediaUrl) return parts;

  const match = mediaUrl.match(/^data:([^;,]+);base64,([\s\S]+)$/);
  if (!match) throw new Error('The attached file must be a base64 data URL.');
  parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
  return parts;
}

export async function generateFirebaseAIText(prompt: string, options: AIOptions = {}) {
  try {
    const result = await makeModel(options).generateContent(requestParts(prompt, options.mediaUrl));
    return result.response.text();
  } catch (error) {
    throw explainAIError(error);
  }
}

export async function generateFirebaseAIJson<T = unknown>(prompt: string, options: Omit<AIOptions, 'json'> = {}): Promise<T> {
  const text = await generateFirebaseAIText(prompt, { ...options, json: true });
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(cleaned) as T;
}

export async function streamFirebaseAIText(
  prompt: string,
  onChunk: (text: string) => void,
  options: AIOptions & { history?: Array<{ role: 'user' | 'model'; content: string }> } = {},
) {
  const history = (options.history || []).slice(-12).map((message) =>
    `${message.role === 'model' ? 'Assistant' : 'User'}: ${message.content}`
  );
  const fullPrompt = history.length
    ? `Conversation so far:\n${history.join('\n\n')}\n\nUser: ${prompt}`
    : prompt;
  try {
    const result = await makeModel(options).generateContentStream(requestParts(fullPrompt, options.mediaUrl));
    let completeText = '';
    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) {
        completeText += text;
        onChunk(text);
      }
    }
    return completeText;
  } catch (error) {
    throw explainAIError(error);
  }
}
