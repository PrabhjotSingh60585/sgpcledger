/**
 * SGPC Ledger — voice speech helpers.
 *
 * Long text is spoken in short pieces. Browsers stop a long utterance early,
 * especially Chrome, so the assistant queues one sentence group at a time.
 */

export const SPEECH_CHUNK_SIZE = 180;
export const MAX_READ_CHARS = 20000;

/** Split text into speakable pieces of at most `maxLength` characters. */
export function splitForSpeech(text: string, maxLength: number = SPEECH_CHUNK_SIZE): string[] {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const limit = Math.max(40, maxLength);
  const sentences = clean.match(/[^.!?।]+[.!?।]?/g) || [clean];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if ((current ? `${current} ${piece}` : piece).length > limit) {
      if (current) chunks.push(current);
      current = piece;
      while (current.length > limit) {
        chunks.push(current.slice(0, limit).trim());
        current = current.slice(limit).trim();
      }
    } else {
      current = current ? `${current} ${piece}` : piece;
    }
  }
  if (current) chunks.push(current);
  return chunks.filter((chunk) => chunk.length > 0);
}

/** Text that is safe to read aloud from the open screen. */
export function readAloudText(raw: unknown, maxLength: number = MAX_READ_CHARS): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}
