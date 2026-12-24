import { getAdminDb } from '@/lib/firebase-admin';
import { getValidAccessToken } from '@/lib/gmail/gmail-oauth-service';
import type { GmailConnectionRecord } from '@/lib/gmail/gmail-types';
import type { SurveyForm, SurveyQuestion } from '@/lib/types';

const FORMS_BODY_SCOPE = 'https://www.googleapis.com/auth/forms.body';
const FORMS_RESPONSES_SCOPE = 'https://www.googleapis.com/auth/forms.responses.readonly';
const FORMS_API = 'https://forms.googleapis.com/v1';

export type GoogleFormsConnection = GmailConnectionRecord & { id: string };

export async function findGoogleFormsConnection(branchId = 'central'): Promise<GoogleFormsConnection | null> {
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable.');
  const candidates = ['central', branchId].filter((value, index, all) => value && all.indexOf(value) === index);
  for (const candidate of candidates) {
    const snapshot = await db.collection('gmail_connections')
      .where('branchId', '==', candidate)
      .where('status', '==', 'Connected')
      .get();
    const match = snapshot.docs
      .map(doc => ({ ...(doc.data() as GmailConnectionRecord), id: String(doc.data()?.id || doc.id) }))
      .find(connection => connection.hasRefreshToken && (connection.scopes || []).includes(FORMS_BODY_SCOPE));
    if (match) return match;
  }
  return null;
}

async function formsRequest<T>(connectionId: string, path: string, init: RequestInit = {}): Promise<T> {
  const token = await getValidAccessToken(connectionId);
  if (!token.accessToken) throw new Error(token.error || 'Google authorization is unavailable. Reconnect the institutional Google account.');
  const response = await fetch(`${FORMS_API}/${path.replace(/^\/+/, '')}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token.accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `Google Forms API request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload as T;
}

function toGoogleItem(question: SurveyQuestion, index: number) {
  const baseQuestion: Record<string, unknown> = { required: Boolean(question.required) };
  switch (question.type) {
    case 'text':
    case 'textarea':
    case 'number':
      baseQuestion.textQuestion = { paragraph: question.type === 'textarea' };
      break;
    case 'date':
      baseQuestion.dateQuestion = { includeYear: true, includeTime: false };
      break;
    case 'boolean':
    case 'radio':
    case 'dropdown':
    case 'checkbox': {
      const options = question.type === 'boolean' ? ['Yes', 'No'] : (question.options || []).filter(Boolean);
      if (options.length < 2) throw new Error(`Question "${question.label}" needs at least two choices.`);
      baseQuestion.choiceQuestion = {
        type: question.type === 'checkbox' ? 'CHECKBOX' : question.type === 'dropdown' ? 'DROP_DOWN' : 'RADIO',
        options: options.map(value => ({ value })),
        shuffle: false,
      };
      break;
    }
    case 'file':
      // Forms API does not expose file-upload question creation. Preserve the
      // question in the Google form as a document-reference field; SGPC keeps
      // its own secure attachment workflow for the actual file.
      baseQuestion.textQuestion = { paragraph: false };
      break;
    default:
      throw new Error(`Unsupported question type in "${question.label}".`);
  }
  return {
    createItem: {
      item: {
        title: question.type === 'file' ? `${question.label} (document reference)` : question.label,
        ...((question.description || question.type === 'file') ? {
          description: [
            question.description,
            question.type === 'file' ? 'Google Forms API cannot create file-upload questions. Upload the document through the SGPC Ledger attachment workflow and enter its reference here.' : '',
          ].filter(Boolean).join('\\n'),
        } : {}),
        questionItem: { question: baseQuestion },
      },
      location: { index },
    },
  };
}

export async function createGoogleFormForSurvey(
  survey: SurveyForm,
  branchId: string,
): Promise<{ formId: string; responderUri: string; editorUri: string; connectionId: string; questionIdMap: Record<string, string>; itemIdMap: Record<string, string> }> {
  if (!survey?.id || !survey.title?.trim()) throw new Error('A valid survey ID and title are required.');
  if (!Array.isArray(survey.questions) || survey.questions.length === 0) throw new Error('Add at least one question before creating a Google Form.');
  if (survey.questions.length > 100) throw new Error('A Google Form can contain at most 100 questions in this SGPC builder.');
  const connection = await findGoogleFormsConnection(branchId);
  if (!connection) throw new Error('Google Forms is not authorized on the central institutional Google account. Connect it once from the Forms & Surveys dashboard.');
  if (!(connection.scopes || []).includes(FORMS_BODY_SCOPE)) throw new Error('The connected Google account is missing forms.body permission.');
  if (!(connection.scopes || []).includes(FORMS_RESPONSES_SCOPE)) throw new Error('The connected Google account is missing forms.responses.readonly permission. Re-authorize Google Forms.');
  // Validate all question types before creating a remote form, avoiding empty orphaned forms.
  const questionRequests = survey.questions.map((question, index) => toGoogleItem(question, index));

  const created = await formsRequest<{ formId: string; responderUri?: string }>(connection.id, 'forms?unpublished=true', {
    method: 'POST',
    body: JSON.stringify({ info: { title: survey.title.trim(), documentTitle: survey.title.trim() } }),
  });
  if (!created.formId) throw new Error('Google created the form without returning a form ID.');

  const requests: Record<string, unknown>[] = [
    { updateFormInfo: { info: { description: [survey.description, survey.instructions].filter(Boolean).join('\n\n') }, updateMask: 'description' } },
    ...questionRequests,
  ];
  await formsRequest(connection.id, `forms/${encodeURIComponent(created.formId)}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ requests, includeFormInResponse: true }),
  });

  await formsRequest(connection.id, `forms/${encodeURIComponent(created.formId)}:setPublishSettings`, {
    method: 'POST',
    body: JSON.stringify({
      publishSettings: { publishState: { isPublished: survey.status === 'published', isAcceptingResponses: survey.status === 'published' } },
      updateMask: 'publishState',
    }),
  });

  const finalForm = await formsRequest<any>(connection.id, `forms/${encodeURIComponent(created.formId)}`);
  const questionIdMap: Record<string, string> = {};
  const itemIdMap: Record<string, string> = {};
  (finalForm.items || []).forEach((item: any, index: number) => {
    const localQuestion = survey.questions[index];
    const questionId = item?.questionItem?.question?.questionId;
    if (localQuestion && questionId) questionIdMap[localQuestion.id] = questionId;
    if (localQuestion && item?.itemId) itemIdMap[localQuestion.id] = String(item.itemId);
  });
  const responderUri = String(finalForm.responderUri || created.responderUri || `https://docs.google.com/forms/d/${created.formId}/viewform`);
  const result = {
    formId: created.formId,
    responderUri,
    editorUri: `https://docs.google.com/forms/d/${created.formId}/edit`,
    connectionId: connection.id,
    questionIdMap,
    itemIdMap,
  };

  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable; Google Form was created but its SGPC link could not be saved. Contact the administrator before retrying.');
  await db.collection('surveys').doc(survey.id).set({
    ...survey,
    provider: 'google_forms',
    googleFormId: result.formId,
    googleFormUrl: result.responderUri,
    googleEditorUrl: result.editorUri,
    googleConnectionId: result.connectionId,
    googleQuestionIdMap: result.questionIdMap,
    googleItemIdMap: result.itemIdMap,
    googleSyncStatus: 'pending',
    googleCreatedAt: new Date().toISOString(),
  }, { merge: true });
  return result;
}

export async function syncGoogleFormResponses(surveyId: string): Promise<{ synced: number; total: number }> {
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable.');
  const surveyDoc = await db.collection('surveys').doc(surveyId).get();
  if (!surveyDoc.exists) throw new Error('Survey not found.');
  const survey = surveyDoc.data() as any;
  if (!survey.googleFormId || !survey.googleConnectionId) throw new Error('This survey is not linked to a Google Form.');
  const connection = await db.collection('gmail_connections').doc(String(survey.googleConnectionId)).get();
  if (!connection.exists || connection.data()?.status !== 'Connected') throw new Error('The linked Google account is not connected.');
  const grantedScopes = (connection.data()?.scopes || []) as string[];
  if (!grantedScopes.includes(FORMS_RESPONSES_SCOPE)) throw new Error('The linked Google account is missing forms.responses.readonly permission. Re-authorize Google Forms.');
  const responseIds = new Set<string>();
  let pageToken = '';
  let total = 0;
  let synced = 0;
  do {
    const query = new URLSearchParams({ pageSize: '500' });
    if (pageToken) query.set('pageToken', pageToken);
    const page = await formsRequest<any>(String(survey.googleConnectionId), `forms/${encodeURIComponent(survey.googleFormId)}/responses?${query.toString()}`);
    const responses = Array.isArray(page.responses) ? page.responses : [];
    total += responses.length;
    for (const response of responses) {
      const responseId = String(response.responseId || '');
      if (!responseId || responseIds.has(responseId)) continue;
      responseIds.add(responseId);
      const answers: Record<string, string[]> = {};
      const googleToLocalQuestionId = Object.fromEntries(
        Object.entries(survey.googleQuestionIdMap || {}).map(([localId, googleId]: [string, any]) => [String(googleId), localId]),
      ) as Record<string, string>;
      Object.entries(response.answers || {}).forEach(([questionId, answer]: [string, any]) => {
        const localQuestionId = googleToLocalQuestionId[questionId] || questionId;
        answers[localQuestionId] = (answer?.textAnswers?.answers || []).map((entry: any) => String(entry.value ?? ''));
      });
      await db.collection('form_responses').doc(`${surveyId}_${responseId}`).set({
        id: responseId,
        surveyId,
        googleFormId: survey.googleFormId,
        source: 'google_forms',
        answers,
        respondentEmail: response.respondentEmail || null,
        respondentName: response.respondentEmail || 'Google Forms respondent',
        createTime: response.createTime || null,
        verifiedBranchId: null,
        branchVerificationStatus: 'unverified',
        syncedAt: new Date().toISOString(),
        lastSubmittedTime: response.lastSubmittedTime || response.createTime || null,
      }, { merge: true });
      synced += 1;
    }
    pageToken = String(page.nextPageToken || '');
  } while (pageToken);
  await db.collection('surveys').doc(surveyId).set({
    googleSyncStatus: 'synced',
    googleLastSyncedAt: new Date().toISOString(),
    googleResponseCount: total,
  }, { merge: true });
  return { synced, total };
}


export async function updateGoogleFormForSurvey(
  survey: SurveyForm,
  branchId: string,
): Promise<{ formId: string; responderUri: string; editorUri: string; connectionId: string; questionIdMap: Record<string, string>; itemIdMap: Record<string, string> }> {
  if (!survey?.id || !survey.title?.trim()) throw new Error('A valid survey ID and title are required.');
  if (!Array.isArray(survey.questions) || survey.questions.length === 0) throw new Error('Add at least one question before updating a Google Form.');
  if (survey.questions.length > 100) throw new Error('A Google Form can contain at most 100 SGPC questions.');
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable.');
  const existingDoc = await db.collection('surveys').doc(survey.id).get();
  const existing = existingDoc.data() as any;
  if (!existing?.googleFormId || !existing?.googleConnectionId) throw new Error('This SGPC form is not yet linked to a Google Form.');
  const connectionId = String(existing.googleConnectionId);
  const connectionDoc = await db.collection('gmail_connections').doc(connectionId).get();
  const scopes = (connectionDoc.data()?.scopes || []) as string[];
  if (!connectionDoc.exists || connectionDoc.data()?.status !== 'Connected' || !scopes.includes(FORMS_BODY_SCOPE)) {
    throw new Error('The Google account linked to this form needs to be reconnected with Google Forms permissions.');
  }

  const current = await formsRequest<any>(connectionId, `forms/${encodeURIComponent(existing.googleFormId)}`);
  const currentItems: any[] = Array.isArray(current.items) ? current.items : [];
  const oldQuestionMap: Record<string, string> = existing.googleQuestionIdMap || {};
  const oldItemMap: Record<string, string> = existing.googleItemIdMap || {};
  const retainedQuestionIds = new Set<string>();
  const requests: Record<string, unknown>[] = [{
    updateFormInfo: {
      info: { title: survey.title.trim(), description: [survey.description, survey.instructions].filter(Boolean).join('\\n\\n') },
      updateMask: 'title,description',
    },
  }];
  const pendingDeletes: number[] = [];
  const pendingCreates: string[] = [];

  // Update only SGPC-managed questions in place. Native Google Forms sections,
  // images, videos, and questions added in the Google editor remain untouched.
  survey.questions.forEach((question) => {
    const oldQuestionId = oldQuestionMap[question.id];
    const oldItemId = oldItemMap[question.id];
    const itemIndex = currentItems.findIndex((item: any) =>
      (oldQuestionId && item?.questionItem?.question?.questionId === oldQuestionId) ||
      (oldItemId && item?.itemId === oldItemId)
    );
    if (itemIndex >= 0) {
      const currentItem = currentItems[itemIndex];
      const generated = toGoogleItem(question, itemIndex).createItem.item as any;
      generated.itemId = currentItem.itemId;
      if (oldQuestionId && generated.questionItem?.question) generated.questionItem.question.questionId = oldQuestionId;
      requests.push({
        updateItem: {
          item: generated,
          location: { index: itemIndex },
          updateMask: 'title,description,questionItem.question',
        },
      });
      if (oldQuestionId) retainedQuestionIds.add(oldQuestionId);
    } else {
      pendingCreates.push(question.id);
    }
  });

  Object.entries(oldQuestionMap).forEach(([localQuestionId, googleQuestionId]) => {
    if (survey.questions.some(question => question.id === localQuestionId)) return;
    const oldItemId = oldItemMap[localQuestionId];
    const itemIndex = currentItems.findIndex((item: any) =>
      item?.questionItem?.question?.questionId === googleQuestionId ||
      (oldItemId && item?.itemId === oldItemId)
    );
    if (itemIndex >= 0) pendingDeletes.push(itemIndex);
  });

  // Delete only removed SGPC-owned questions, from highest index down so
  // positions stay stable. Unmanaged Google editor content is not deleted.
  pendingDeletes.sort((a, b) => b - a).forEach(index => {
    requests.push({ deleteItem: { location: { index } } });
  });

  const newItemStart = currentItems.length - pendingDeletes.length;
  pendingCreates.forEach((localQuestionId, index) => {
    const question = survey.questions.find(item => item.id === localQuestionId)!;
    requests.push(toGoogleItem(question, newItemStart + index));
  });

  const batch = await formsRequest<any>(connectionId, `forms/${encodeURIComponent(existing.googleFormId)}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ requests, includeFormInResponse: true }),
  });

  const questionIdMap: Record<string, string> = {};
  const itemIdMap: Record<string, string> = {};
  const finalForm = await formsRequest<any>(connectionId, `forms/${encodeURIComponent(existing.googleFormId)}`);
  const finalItems: any[] = Array.isArray(finalForm.items) ? finalForm.items : [];

  survey.questions.forEach((question) => {
    const oldQuestionId = oldQuestionMap[question.id];
    if (oldQuestionId && retainedQuestionIds.has(oldQuestionId)) {
      const item = finalItems.find((candidate: any) => candidate?.questionItem?.question?.questionId === oldQuestionId);
      if (item?.itemId) {
        questionIdMap[question.id] = oldQuestionId;
        itemIdMap[question.id] = String(item.itemId);
      }
    }
  });

  // Batch replies align one-to-one with requests; use createItem replies rather
  // than item order because native Google content may be interleaved.
  const createReplyStart = requests.length - pendingCreates.length;
  pendingCreates.forEach((localQuestionId, index) => {
    const reply = batch?.replies?.[createReplyStart + index]?.createItem;
    const questionId = reply?.questionId?.[0];
    const itemId = reply?.itemId;
    if (questionId) questionIdMap[localQuestionId] = String(questionId);
    if (itemId) itemIdMap[localQuestionId] = String(itemId);
  });

  // Fallback for APIs that omit an item reply: only accept a unique title match.
  pendingCreates.forEach(localQuestionId => {
    if (questionIdMap[localQuestionId]) return;
    const question = survey.questions.find(item => item.id === localQuestionId);
    const matches = finalItems.filter((item: any) => item?.title === question?.label && item?.questionItem?.question?.questionId);
    if (matches.length === 1) {
      questionIdMap[localQuestionId] = String(matches[0].questionItem.question.questionId);
      if (matches[0].itemId) itemIdMap[localQuestionId] = String(matches[0].itemId);
    }
  });

  await formsRequest(connectionId, `forms/${encodeURIComponent(existing.googleFormId)}:setPublishSettings`, {
    method: 'POST',
    body: JSON.stringify({
      publishSettings: { publishState: { isPublished: survey.status !== 'draft', isAcceptingResponses: survey.status === 'published' } },
      updateMask: 'publishState',
    }),
  });

  const result = {
    formId: String(existing.googleFormId),
    responderUri: String(finalForm.responderUri || existing.googleFormUrl || ''),
    editorUri: `https://docs.google.com/forms/d/${existing.googleFormId}/edit`,
    connectionId,
    questionIdMap,
    itemIdMap,
  };
  await db.collection('surveys').doc(survey.id).set({
    ...survey,
    provider: 'google_forms',
    googleFormId: result.formId,
    googleFormUrl: result.responderUri,
    googleEditorUrl: result.editorUri,
    googleConnectionId: result.connectionId,
    googleQuestionIdMap: result.questionIdMap,
    googleItemIdMap: result.itemIdMap,
    googleSyncStatus: 'pending',
    googleUpdatedAt: new Date().toISOString(),
  }, { merge: true });
  return result;
}


export async function setGoogleFormResponseState(surveyId: string, accepting: boolean): Promise<void> {
  const db = getAdminDb();
  if (!db) throw new Error('Firestore Admin is unavailable.');
  const surveyDoc = await db.collection('surveys').doc(surveyId).get();
  if (!surveyDoc.exists) throw new Error('Survey not found.');
  const survey = surveyDoc.data() as any;
  if (!survey.googleFormId || !survey.googleConnectionId) throw new Error('This survey is not linked to a Google Form.');
  const connectionDoc = await db.collection('gmail_connections').doc(String(survey.googleConnectionId)).get();
  if (!connectionDoc.exists || connectionDoc.data()?.status !== 'Connected') throw new Error('The linked Google account is not connected.');
  await formsRequest(String(survey.googleConnectionId), `forms/${encodeURIComponent(survey.googleFormId)}:setPublishSettings`, {
    method: 'POST',
    body: JSON.stringify({
      publishSettings: { publishState: { isPublished: true, isAcceptingResponses: accepting } },
      updateMask: 'publishState',
    }),
  });
  await db.collection('surveys').doc(surveyId).set({
    status: accepting ? 'published' : 'closed',
    googleResponsesAccepting: accepting,
    updatedAt: new Date().toISOString(),
  }, { merge: true });
}
