import { resolvePortalId } from '@/lib/portal-registry';
import { z } from 'zod';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { NextResponse } from 'next/server';
import { requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { getRequestPrincipal } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

type TextbookPageInput = { pageNumber: number; text: string };

function findBestMatchingPages(
  queryText: string,
  pages: TextbookPageInput[],
  topK = 3
): Array<{ pageNumber: number; text: string; score: number }> {
  const words = new Set(
    queryText
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3)
  );
  if (!words.size || !pages.length) return [];

  return pages
    .map((p) => {
      const lower = String(p.text || '').toLowerCase();
      let hits = 0;
      for (const w of words) {
        if (lower.includes(w)) hits++;
      }
      return { pageNumber: p.pageNumber, text: p.text, score: hits / words.size };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

function deterministicQuestionExtraction(
  text: string,
  pageNumber: number,
  chapter: string,
  subject: string
) {
  const lines = text
    .split(/\r?\n|(?<=[.?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18 && s.length <= 400);

  const extracted: Array<{
    question: string;
    type: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    marks: number;
    answer: string;
    chapter: string;
    sourcePage: number;
  }> = [];

  for (const line of lines) {
    if (extracted.length >= 10) break;
    const isDirectQ =
      line.endsWith('?') ||
      /^(Q\.?\s*\d+|Define|Explain|What|Why|How|State|Calculate|Find|Write|Distinguish|Describe|List)/i.test(line);
    if (isDirectQ) {
      const cleanQ = line.replace(/^Q\.?\s*\d+[:.)]?\s*/i, '').trim();
      const marks = cleanQ.length > 140 ? 4 : cleanQ.length > 75 ? 2 : 1;
      extracted.push({
        question: cleanQ.endsWith('?') || cleanQ.endsWith('.') ? cleanQ : `${cleanQ}?`,
        type: marks === 1 ? 'Very short answer' : marks === 2 ? 'Short answer' : 'Long answer',
        difficulty: marks >= 4 ? 'Hard' : marks >= 2 ? 'Medium' : 'Easy',
        marks,
        answer: `Refer to ${subject} — ${chapter || 'Textbook'} (Page ${pageNumber}).`,
        chapter: chapter || 'General',
        sourcePage: pageNumber,
      });
    }
  }

  // If no explicit question sentences were found, synthesize concept questions from key declarative sentences
  if (!extracted.length && lines.length) {
    for (const sentence of lines.slice(0, 5)) {
      extracted.push({
        question: `Explain the concept: "${sentence.slice(0, 110).replace(/\.$/, '')}".`,
        type: 'Short answer',
        difficulty: 'Medium',
        marks: 2,
        answer: sentence,
        chapter: chapter || 'General',
        sourcePage: pageNumber,
      });
    }
  }

  return extracted;
}

function deterministicCorrectionCheck(
  question: string,
  answer: string,
  matchedPages: Array<{ pageNumber: number; text: string; score: number }>
) {
  const issues: Array<{ kind: 'Grammar' | 'Spelling' | 'Conceptual' | 'Formatting'; detail: string }> = [];
  let suggested = question.trim();

  if (suggested && suggested[0] !== suggested[0].toUpperCase()) {
    issues.push({ kind: 'Grammar', detail: 'Question should begin with a capital letter.' });
    suggested = suggested[0].toUpperCase() + suggested.slice(1);
  }
  if (/\s{2,}/.test(suggested)) {
    issues.push({ kind: 'Formatting', detail: 'Contains extra consecutive spaces.' });
    suggested = suggested.replace(/\s{2,}/g, ' ');
  }
  if (suggested && !/[?.:)]$/.test(suggested)) {
    issues.push({ kind: 'Grammar', detail: 'Missing ending punctuation (? or .).' });
    suggested = `${suggested}?`;
  }

  const commonTypos: Record<string, string> = {
    teh: 'the',
    recieve: 'receive',
    seperate: 'separate',
    definately: 'definitely',
    occured: 'occurred',
    calulate: 'calculate',
    equasion: 'equation',
    explane: 'explain',
    grammer: 'grammar',
    writting: 'writing',
  };
  for (const [wrong, right] of Object.entries(commonTypos)) {
    const rx = new RegExp(`\\b${wrong}\\b`, 'gi');
    if (rx.test(suggested)) {
      issues.push({ kind: 'Spelling', detail: `Possible spelling error "${wrong}" → "${right}".` });
      suggested = suggested.replace(rx, right);
    }
  }

  const topPage = matchedPages[0];
  if (!topPage && matchedPages.length === 0) {
    issues.push({
      kind: 'Conceptual',
      detail: 'No direct keyword match found in the linked textbook pages. Verify syllabus alignment.',
    });
  } else if (topPage && topPage.score < 0.25) {
    issues.push({
      kind: 'Conceptual',
      detail: `Low terminology overlap (${Math.round(topPage.score * 100)}%) with Page ${topPage.pageNumber}. Check factual accuracy against textbook.`,
    });
  }

  return {
    issues,
    suggestedQuestion: suggested,
    suggestedAnswer: answer || (topPage ? topPage.text.slice(0, 260) : ''),
    matchedPageNumber: topPage?.pageNumber ?? null,
    matchedExcerpt: topPage ? topPage.text.slice(0, 320) : '',
    provider: 'deterministic-verifier',
  };
}

export async function POST(request: Request) {
  if (process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT) {
    const {forwardDesktopAiRequest} = await import('@/lib/ai/desktop-gateway');
    const remote = await forwardDesktopAiRequest(request, '/api/academics/exam-ai');
    if (remote) return remote;
  }

  const principal = await getRequestPrincipal(request);
  if (principal && (principal.isAdmin || resolvePortalId(principal.role, principal.profile?.role) === 'auditor')) {
    return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
  }
  if (!principal) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const action = String(body.action || '').trim();
  if ((!principal.isManagement && !principal.isStaff) || !await hasCompletedAccountingTwoFactor(request,principal)) return NextResponse.json({error:'Examination staff access required.'},{status:403});

  if (action === 'extract_questions') {
    const pages: TextbookPageInput[] = Array.isArray(body.pages) ? body.pages : [];
    const chapter = String(body.chapter || 'General').trim();
    const subject = String(body.subject || 'Subject').trim();
    const className = String(body.className || 'Class').trim();

    if (!pages.length) {
      return NextResponse.json({ error: 'Provide extracted textbook pages.' }, { status: 400 });
    }

    {
      try {
        const sample = pages
          .slice(0, 8)
          .map((p) => `[Page ${p.pageNumber}]\n${String(p.text || '').slice(0, 2200)}`)
          .join('\n\n');
        const completion = await requestAdvisoryChatCompletion({module:'examinations',actor:principal.uid,institution:principal.branchId || (principal.isBranch ? principal.uid : undefined),systemPrompt:'You are an institutional examination paper setter. Extract or formulate accurate textbook-aligned questions in JSON: { "questions": [{ "question": string, "type": "MCQ"|"Short answer"|"Long answer"|"Very short answer"|"Numerical", "difficulty": "Easy"|"Medium"|"Hard", "marks": number, "answer": string, "chapter": string, "sourcePage": number }] }.',userPayload:(`Class: ${className}, Subject: ${subject}, Chapter: ${chapter}.\nExtract up to 12 high-quality questions with accurate answers and page numbers from:\n${sample}`).slice(0,24000)});
        const parsed = JSON.parse(completion.text || '{}');
        if (z.array(z.object({question:z.string().min(1),type:z.string(),difficulty:z.enum(['Easy','Medium','Hard']),marks:z.number().nonnegative(),answer:z.string(),chapter:z.string(),sourcePage:z.number().refine(n=>pages.slice(0,8).some(p=>p.pageNumber===n))})).min(1).max(12).safeParse(parsed.questions).success) {
          return NextResponse.json({ success: true, questions: parsed.questions, provider: completion.provider });
        }
      } catch { /* Use the local parser for invalid model output. */
      }
    }

    const fallback = pages.flatMap((p) =>
      deterministicQuestionExtraction(String(p.text || ''), Number(p.pageNumber || 1), chapter, subject)
    );
    return NextResponse.json({
      success: true,
      questions: fallback.slice(0, 25),
      provider: 'deterministic-parser',
    });
  }

  if (action === 'correct_question') {
    const question = String(body.question || '').trim();
    const answer = String(body.answer || '').trim();
    const subject = String(body.subject || '').trim();
    const pages: TextbookPageInput[] = Array.isArray(body.pages) ? body.pages : [];

    if (!question) {
      return NextResponse.json({ error: 'Question text is required.' }, { status: 400 });
    }

    const matched = findBestMatchingPages(`${question} ${answer}`, pages, 3);

    if (matched.length > 0) {
      try {
        const context = matched
          .map((m) => `[Textbook Page ${m.pageNumber}]\n${m.text.slice(0, 1800)}`)
          .join('\n\n');
        const completion = await requestAdvisoryChatCompletion({module:'examinations',actor:principal.uid,institution:principal.branchId || (principal.isBranch ? principal.uid : undefined),systemPrompt:'Compare the examination question and answer against the prescribed textbook pages. Detect grammatical, spelling, conceptual, or factual errors. Respond in JSON: { "issues": [{ "kind": "Grammar"|"Spelling"|"Conceptual"|"Formatting", "detail": string }], "suggestedQuestion": string, "suggestedAnswer": string, "matchedPageNumber": number|null, "matchedExcerpt": string }.',userPayload:(`Subject: ${subject}\nQuestion: ${question}\nAnswer: ${answer}\n\nTextbook Reference:\n${context}`).slice(0,24000)});
        const parsed = JSON.parse(completion.text || '{}');
        if (z.object({suggestedQuestion:z.string().min(1),suggestedAnswer:z.string(),matchedPageNumber:z.number().nullable(),matchedExcerpt:z.string(),issues:z.array(z.object({kind:z.enum(['Grammar','Spelling','Conceptual','Formatting']),detail:z.string()}))}).strict().safeParse(parsed).success) {
          return NextResponse.json({ success: true, ...parsed, provider: completion.provider });
        }
      } catch { /* Use the local parser for invalid model output. */
      }
    }

    return NextResponse.json({
      success: true,
      ...deterministicCorrectionCheck(question, answer, matched),
    });
  }

  if (action === 'generate_answer_key') {
    const questions: Array<{ question: string; marks: number; answer?: string }> = Array.isArray(body.questions)
      ? body.questions
      : [];
    const subject = String(body.subject || 'Subject');
    if (!questions.length) {
      return NextResponse.json({ error: 'No questions supplied.' }, { status: 400 });
    }

    {
      try {
        const completion = await requestAdvisoryChatCompletion({module:'examinations',actor:principal.uid,institution:principal.branchId || (principal.isBranch ? principal.uid : undefined),systemPrompt:'Generate verified model answers and stepwise marking schemes in JSON: { "entries": [{ "index": number, "modelAnswer": string, "stepwiseScheme": string[] }] }.',userPayload:(`Subject: ${subject}\nQuestions:\n${questions
                .map((q, i) => `${i + 1}. (${q.marks} marks) ${q.question}${q.answer ? ` [Draft key: ${q.answer}]` : ''}`)
                .join('\n')}`).slice(0,24000)});
        const parsed = JSON.parse(completion.text || '{}');
        if (z.array(z.object({index:z.number().int(),modelAnswer:z.string(),stepwiseScheme:z.array(z.string())})).length(questions.length).safeParse(parsed.entries).success) {
          return NextResponse.json({ success: true, entries: parsed.entries, provider: completion.provider });
        }
      } catch { /* Use the local parser for invalid model output. */
      }
    }

    return NextResponse.json({
      success: true,
      entries: questions.map((q, i) => ({
        index: i,
        modelAnswer: q.answer?.trim() || `Model solution for: ${q.question.slice(0, 90)}`,
        stepwiseScheme:
          q.marks <= 1
            ? ['Correct key response (1m)']
            : [
                `Concept / formula identification (${Math.max(0.5, Math.floor(q.marks / 2))}m)`,
                `Complete derivation & final answer (${Math.max(0.5, q.marks - Math.floor(q.marks / 2))}m)`,
              ],
      })),
      provider: 'deterministic-key-builder',
    });
  }

  return NextResponse.json({ error: 'Unsupported AI action.' }, { status: 400 });
}
