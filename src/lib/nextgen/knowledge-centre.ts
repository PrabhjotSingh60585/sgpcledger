/**
 * SGPC Ledger — Digital Knowledge Centre
 *
 * A versioned policy library. An article carries a content version hash so a
 * later edit raises the version and keeps the earlier hash. Audience control
 * decides who may read it. Cited retrieval returns the matching passages with
 * their article and version, so an answer can always be traced to a source.
 *
 * The library never posts money, never replaces purchase approval and never
 * depends on an AI service. A missing value is "unavailable", never zero.
 *
 * Framework-free so node:test can exercise it directly.
 */

export type KnowledgeStatus = 'Draft' | 'Published' | 'Archived';
export type KnowledgeBucket = 'Draft' | 'Published' | 'Archived';

export interface KnowledgeVersionEntry {
  version: number;
  hash: string;
  changedAt: string;
}

export interface KnowledgeArticle {
  id?: string;
  branchId?: string;
  title: string;
  category?: string;
  body: string;
  /** Roles or groups that may read the article. Empty or "all" means everyone. */
  audience?: string[];
  tags?: string[];
  status?: KnowledgeStatus;
  version?: number;
  versionHash?: string;
  versionHistory?: KnowledgeVersionEntry[];
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  authorName?: string;
}

export interface KnowledgeAssessment {
  bucket: KnowledgeBucket;
  isPublished: boolean;
  audienceCount: number;
  openToAll: boolean;
  hasAudience: boolean;
}

export interface KnowledgeSummary {
  total: number;
  draft: number;
  published: number;
  archived: number;
  openToAll: number;
  missingAudience: number;
  tagged: number;
}

export interface KnowledgeCitation {
  id: string;
  branchId: string;
  title: string;
  category: string;
  version: number;
  versionHash: string;
  publishedAt: string | null;
  excerpt: string;
  score: number;
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function normaliseAudience(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const cleaned = text(item).toLowerCase();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  return result;
}

function normaliseTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const cleaned = text(item);
    if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
    seen.add(cleaned.toLowerCase());
    result.push(cleaned);
  }
  return result;
}

function words(value: unknown): string[] {
  const source = text(value).toLowerCase();
  const matches = source.match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  return matches.filter((word) => word.length > 2);
}

function hash(textInput: string, seed: number): string {
  let value = seed >>> 0;
  for (let index = 0; index < textInput.length; index++) {
    value ^= textInput.charCodeAt(index);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, '0');
}

function contentPayload(record: Partial<KnowledgeArticle>): string {
  const audience = normaliseAudience(record.audience).sort();
  const tags = normaliseTags(record.tags).map((tag) => tag.toLowerCase()).sort();
  return JSON.stringify({
    title: text(record.title).toLowerCase(),
    category: text(record.category).toLowerCase(),
    body: text(record.body),
    audience,
    tags,
  });
}

/** Short content hash of the material article terms. */
export function knowledgeVersionHash(record: Partial<KnowledgeArticle>): string {
  const payload = contentPayload(record);
  return `${hash(payload, 0x811c9dc5)}${hash(payload, 0x9e3779b9)}`;
}

/** Compare a draft with the stored article. A content change raises the version. */
export function nextKnowledgeVersion(
  existing: Partial<KnowledgeArticle> | null | undefined,
  draft: Partial<KnowledgeArticle>,
  at: string = new Date().toISOString()
): { version: number; versionHash: string; versionHistory: KnowledgeVersionEntry[]; changed: boolean } {
  const versionHash = knowledgeVersionHash(draft);
  const history = Array.isArray(existing?.versionHistory) ? [...existing!.versionHistory!] : [];
  const previousHash = text(existing?.versionHash);
  const previousVersion = Number(existing?.version ?? 0) || 0;

  if (!previousHash) {
    return { version: Math.max(1, previousVersion || 1), versionHash, versionHistory: history, changed: true };
  }
  if (previousHash === versionHash) {
    return { version: previousVersion || 1, versionHash, versionHistory: history, changed: false };
  }

  const version = previousVersion + 1;
  history.push({ version: previousVersion, hash: previousHash, changedAt: at });
  return { version, versionHash, versionHistory: history, changed: true };
}

/** Check an article before it is saved. */
export function validateKnowledgeArticle(record: Partial<KnowledgeArticle>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (text(record.title).length < 3) errors.push('Give the article a title of at least 3 characters.');
  if (text(record.title).length > 160) errors.push('The title must be 160 characters or fewer.');
  if (text(record.body).length < 10) errors.push('The article body must be at least 10 characters.');
  if (text(record.body).length > 16000) errors.push('The article body must be 16000 characters or fewer.');

  const category = text(record.category);
  if (category && category.length > 60) errors.push('The category must be 60 characters or fewer.');

  if (Array.isArray(record.audience) && record.audience.length > 20) errors.push('An article can name at most 20 audience roles.');
  const tags = normaliseTags(record.tags);
  if (tags.length > 20) errors.push('An article can have at most 20 tags.');

  const status = text(record.status || 'Draft');
  if (!['Draft', 'Published', 'Archived'].includes(status)) errors.push('The status must be Draft, Published or Archived.');

  return { valid: errors.length === 0, errors };
}

/** Derive the live bucket from the stored status. */
export function assessKnowledgeArticle(record: Partial<KnowledgeArticle>): KnowledgeAssessment {
  const status = text(record.status || 'Draft');
  const audience = normaliseAudience(record.audience);
  const openToAll = audience.length === 0 || audience.includes('all');
  let bucket: KnowledgeBucket = 'Draft';
  if (status.toLowerCase() === 'published') bucket = 'Published';
  else if (status.toLowerCase() === 'archived') bucket = 'Archived';

  return {
    bucket,
    isPublished: bucket === 'Published',
    audienceCount: audience.length,
    openToAll,
    hasAudience: audience.length > 0,
  };
}

export function summariseKnowledge(
  records: KnowledgeArticle[] | null | undefined
): KnowledgeSummary {
  const list = Array.isArray(records) ? records : [];
  const summary: KnowledgeSummary = {
    total: list.length,
    draft: 0,
    published: 0,
    archived: 0,
    openToAll: 0,
    missingAudience: 0,
    tagged: 0,
  };

  for (const record of list) {
    const assessment = assessKnowledgeArticle(record);
    if (assessment.bucket === 'Draft') summary.draft += 1;
    else if (assessment.bucket === 'Published') summary.published += 1;
    else if (assessment.bucket === 'Archived') summary.archived += 1;

    if (assessment.openToAll) summary.openToAll += 1;
    if (!assessment.hasAudience) summary.missingAudience += 1;
    if (Array.isArray(record.tags) && record.tags.length > 0) summary.tagged += 1;
  }

  return summary;
}

/** Audience control: may the viewer read this article? */
export function canViewKnowledgeArticle(
  record: Partial<KnowledgeArticle>,
  viewerRoles: string[] | null | undefined
): boolean {
  const assessment = assessKnowledgeArticle(record);
  if (!assessment.isPublished) return false;
  if (assessment.openToAll) return true;
  const audience = normaliseAudience(record.audience);
  const roles = Array.isArray(viewerRoles)
    ? viewerRoles.map((role) => text(role).toLowerCase()).filter(Boolean)
    : [];
  if (roles.includes('admin') || roles.includes('super_admin') || roles.includes('superadmin')) return true;
  return audience.some((allowed) => roles.includes(allowed));
}

function excerptAround(textValue: string, term: string): string {
  const source = text(textValue);
  const lower = source.toLowerCase();
  const index = lower.indexOf(term.toLowerCase());
  if (index < 0) return source.slice(0, 240);
  const start = Math.max(0, index - 120);
  const end = Math.min(source.length, index + term.length + 120);
  return source.slice(start, end).trim();
}

/** Cited retrieval: published articles visible to the viewer, ranked by term match. */
export function retrieveKnowledgeArticles(
  records: KnowledgeArticle[] | null | undefined,
  query: string,
  viewerRoles: string[] | null | undefined,
  limit = 5
): KnowledgeCitation[] {
  const list = Array.isArray(records) ? records : [];
  const terms = [...new Set(words(query))];
  if (terms.length === 0) return [];

  const citations: KnowledgeCitation[] = [];
  for (const record of list) {
    if (!canViewKnowledgeArticle(record, viewerRoles)) continue;
    const haystack = `${text(record.title)} ${text(record.category)} ${(record.tags || []).join(' ')} ${text(record.body)}`.toLowerCase();
    const matchedTerms = terms.filter((term) => haystack.includes(term.toLowerCase()));
    if (matchedTerms.length === 0) continue;

    const firstTerm = matchedTerms[0];
    const excerpt = excerptAround(text(record.body), firstTerm);
    const score = matchedTerms.length;
    citations.push({
      id: text(record.id) || text(record.title),
      branchId: text(record.branchId) || 'Unassigned',
      title: text(record.title) || 'Untitled article',
      category: text(record.category) || 'General',
      version: Number(record.version ?? 1) || 1,
      versionHash: text(record.versionHash),
      publishedAt: text(record.publishedAt) || null,
      excerpt,
      score,
    });
  }

  citations.sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score;
    return left.title.localeCompare(right.title);
  });

  return citations.slice(0, Math.max(0, limit));
}

// Aliases for callers that use the shorter or alternate names.
export const validateKnowledge = validateKnowledgeArticle;
export const assessKnowledge = assessKnowledgeArticle;
export const searchKnowledge = retrieveKnowledgeArticles;
export const retrieveKnowledge = retrieveKnowledgeArticles;
export const canViewKnowledge = canViewKnowledgeArticle;
