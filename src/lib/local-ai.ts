type LocalAiMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

const LOCAL_AI_URL = 'http://127.0.0.1:11434/api/chat';
const LOCAL_AI_MODEL = 'llama3.2';

export async function generateLocalAiReply(messages: LocalAiMessage[]): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(LOCAL_AI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: LOCAL_AI_MODEL,
        messages,
        stream: false,
        options: { temperature: 0.3 },
      }),
      signal: controller.signal,
    });

    if (!response.ok) return null;
    const data = await response.json();
    const content = data?.message?.content;
    return typeof content === 'string' && content.trim() ? content.trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
