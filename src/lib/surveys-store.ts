'use client';

import { firestore } from '@/firebase/firebase';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  orderBy,
} from 'firebase/firestore';
import type { SurveyForm, SurveyResponse } from './types';

const LOCAL_SURVEYS_KEY = 'sgpc_surveys_cache';
const LOCAL_RESPONSES_KEY = 'sgpc_survey_responses_cache';

// Pre-built SGPC Institutional Templates
export const PREBUILT_SURVEY_TEMPLATES: Omit<SurveyForm, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>[] = [
  {
    title: 'Staff Profile & Posting Details (Branch → Staff)',
    punjabiTitle: 'ਸਟਾਫ ਵੇਰਵਾ ਫਾਰਮ',
    description: 'Branch collects posting, qualification, contact and bank details from each staff member (Google-Form style).',
    instructions: 'Each staff member fills one response with verified personal and posting details.',
    category: 'General',
    audience: 'staff',
    targetBranchIds: ['all'],
    deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    repeatFrequency: 'none',
    status: 'published',
    isTemplate: true,
    questions: [
      { id: 'qs_name', type: 'text', label: 'Full Name (as per record)', required: true, placeholder: 'e.g. Jaspreet Kaur' },
      { id: 'qs_father', type: 'text', label: 'Father / Husband Name', required: false },
      { id: 'qs_designation', type: 'text', label: 'Designation / Post', required: true },
      { id: 'qs_subject', type: 'text', label: 'Subject / Duty assigned', required: false },
      { id: 'qs_phone', type: 'text', label: 'Mobile Number', required: true, placeholder: '10-digit mobile' },
      { id: 'qs_address', type: 'textarea', label: 'Current Address', required: false },
      { id: 'qs_qualification', type: 'text', label: 'Highest Qualification', required: false },
      {
        id: 'qs_docs_ok', type: 'boolean', label: 'DMC + Joining Report submitted?', required: true,
      },
      { id: 'qs_remarks', type: 'textarea', label: 'Remarks / Requirements', required: false },
    ],
  },
  {
    title: 'Annual Infrastructure Report 2026',
    punjabiTitle: 'ਸਾਲਾਨਾ ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਰਿਪੋਰਟ ੨੦੨੬',
    description: 'Comprehensive audit of institutional infrastructure, student strength, classrooms, and digital lab facilities across all SGPC branches.',
    instructions: 'Please enter verified figures as of the current academic term. Attach valid certificates where requested.',
    category: 'Infrastructure',
    audience: 'branches',
    targetBranchIds: ['all'],
    deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    repeatFrequency: 'yearly',
    status: 'published',
    isTemplate: true,
    questions: [
      {
        id: 'q_students',
        type: 'number',
        label: 'Total Students Enrolled',
        punjabiLabel: 'ਕੁੱਲ ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਗਿਣਤੀ',
        description: 'Total active students currently enrolled in the session',
        unit: 'Students',
        placeholder: 'e.g. 425',
        required: true,
        min: 0,
      },
      {
        id: 'q_classrooms',
        type: 'number',
        label: 'Total Usable Classrooms',
        punjabiLabel: 'ਕੁੱਲ ਕਮਰੇ / ਜਮਾਤਾਂ',
        description: 'Functional classroom count available for instruction',
        unit: 'Classrooms',
        placeholder: 'e.g. 18',
        required: true,
        min: 0,
      },
      {
        id: 'q_computers',
        type: 'number',
        label: 'Computers & Smart Labs',
        punjabiLabel: 'ਕੰਪਿਊਟਰ ਅਤੇ ਸਮਾਰਟ ਲੈਬਾਂ',
        description: 'Working desktop PCs, laptops, and smart classroom terminals',
        unit: 'Computers',
        placeholder: 'e.g. 32',
        required: true,
        min: 0,
      },
      {
        id: 'q_library_books',
        type: 'number',
        label: 'Library Books Count',
        punjabiLabel: 'ਲਾਇਬ੍ਰੇਰੀ ਪੁਸਤਕਾਂ ਦੀ ਗਿਣਤੀ',
        description: 'Catalogued library books and religious volumes',
        unit: 'Books',
        placeholder: 'e.g. 2400',
        required: false,
        min: 0,
      },
      {
        id: 'q_fire_safety',
        type: 'boolean',
        label: 'Fire Safety Certificate Valid?',
        punjabiLabel: 'ਅੱਗ ਬੁਝਾਊ ਸਰਟੀਫਿਕੇਟ ਮਨਜ਼ੂਰਸ਼ੁਦਾ ਹੈ?',
        description: 'Whether current fire safety certification is valid for 2026',
        required: true,
      },
      {
        id: 'q_solar_power',
        type: 'boolean',
        label: 'Solar Power / Generator Backup Available?',
        punjabiLabel: 'ਸੋਲਰ ਪਾਵਰ ਜਾਂ ਜਨਰੇਟਰ ਉਪਲਬਧ ਹੈ?',
        description: 'Uninterrupted power setup on campus',
        required: true,
      },
      {
        id: 'q_remarks',
        type: 'textarea',
        label: 'Campus Maintenance & Upgrade Remarks',
        punjabiLabel: 'ਕੈਂਪਸ ਦੀ ਸਥਿਤੀ ਅਤੇ ਲੋੜੀਂਦੇ ਸੁਧਾਰ',
        placeholder: 'Enter any urgent maintenance needs, building repairs or special requirements...',
        required: false,
      },
      {
        id: 'q_photos_doc',
        type: 'file',
        label: 'Upload Campus Photos or Compliance Certificate',
        punjabiLabel: 'ਕੈਂਪਸ ਦੀਆਂ ਫੋਟੋਆਂ ਜਾਂ ਦਸਤਾਵੇਜ਼ ਅੱਪਲੋਡ ਕਰੋ',
        description: 'Attach PDF, JPG, or PNG files for administrative verification',
        required: false,
      },
    ],
  },
  {
    title: 'Monthly Langar & Ration Stock Audit',
    punjabiTitle: 'ਮਹੀਨਾਵਾਰ ਲੰਗਰ ਅਤੇ ਰਸਦ ਸਟਾਕ ਪੜਤਾਲ',
    description: 'Monthly requisition and consumption audit of essential Langar rations, wheat, rice, and cooking ghee.',
    instructions: 'To be submitted by the Langar Incharge / Manager on the 1st of every month.',
    category: 'Religious & Langar',
    targetBranchIds: ['all'],
    deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    repeatFrequency: 'monthly',
    status: 'published',
    isTemplate: true,
    questions: [
      {
        id: 'q_atta_stock',
        type: 'number',
        label: 'Wheat Flour (Atta) on Hand',
        punjabiLabel: 'ਕਣਕ ਦਾ ਆਟਾ (ਕੁਇੰਟਲ)',
        unit: 'Quintals',
        placeholder: 'e.g. 85',
        required: true,
      },
      {
        id: 'q_rice_stock',
        type: 'number',
        label: 'Rice (Chawal) on Hand',
        punjabiLabel: 'ਚੌਲ ਸਟਾਕ (ਕੁਇੰਟਲ)',
        unit: 'Quintals',
        placeholder: 'e.g. 40',
        required: true,
      },
      {
        id: 'q_ghee_tins',
        type: 'number',
        label: 'Desi Ghee / Refined Oil Stock',
        punjabiLabel: 'ਦੇਸੀ ਘਿਓ / ਤੇਲ (ਟੀਨ)',
        unit: 'Tins (15kg)',
        placeholder: 'e.g. 30',
        required: true,
      },
      {
        id: 'q_daily_sangat',
        type: 'number',
        label: 'Average Daily Sangat Served',
        punjabiLabel: 'ਰੋਜ਼ਾਨਾ ਲੰਗਰ ਛਕਣ ਵਾਲੀ ਸੰਗਤ',
        unit: 'Persons / Day',
        placeholder: 'e.g. 1200',
        required: true,
      },
      {
        id: 'q_hygiene_standard',
        type: 'boolean',
        label: 'Kitchen Hygiene & Cleanliness Inspection Passed?',
        punjabiLabel: 'ਲੰਗਰ ਹਾਲ ਸਫ਼ਾਈ ਅਤੇ ਸ਼ੁੱਧਤਾ ਮਾਪਦੰਡ ਪੂਰੇ ਹਨ?',
        required: true,
      },
      {
        id: 'q_langar_bills',
        type: 'file',
        label: 'Upload Ration Purchase Receipts / Stock Register Scan',
        punjabiLabel: 'ਰਸਦ ਬਿੱਲ ਜਾਂ ਸਟਾਕ ਰਜਿਸਟਰ ਦੀ ਕਾਪੀ ਅੱਪਲੋਡ ਕਰੋ',
        required: false,
      },
    ],
  },
  {
    title: 'Staff & Faculty Vacancy Census 2026',
    punjabiTitle: 'ਸਟਾਫ਼ ਅਤੇ ਅਧਿਆਪਕ ਖ਼ਾਲੀ ਅਸਾਮੀਆਂ ਵੇਰਵਾ',
    description: 'Quarterly human resource assessment to determine teacher vacancies, non-teaching requirements, and urgent transfers.',
    instructions: 'All school principals and institution heads must fill this accurately.',
    category: 'Academic',
    targetBranchIds: ['all'],
    deadline: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    repeatFrequency: 'quarterly',
    status: 'published',
    isTemplate: true,
    questions: [
      {
        id: 'q_sanctioned_teachers',
        type: 'number',
        label: 'Sanctioned Teaching Posts',
        punjabiLabel: 'ਮਨਜ਼ੂਰਸ਼ੁਦਾ ਅਧਿਆਪਕ ਅਸਾਮੀਆਂ',
        unit: 'Posts',
        placeholder: 'e.g. 24',
        required: true,
      },
      {
        id: 'q_filled_teachers',
        type: 'number',
        label: 'Currently Filled Teaching Posts',
        punjabiLabel: 'ਭਰੀਆਂ ਹੋਈਆਂ ਅਧਿਆਪਕ ਅਸਾਮੀਆਂ',
        unit: 'Posts',
        placeholder: 'e.g. 20',
        required: true,
      },
      {
        id: 'q_vacant_teachers',
        type: 'number',
        label: 'Vacant Teaching Posts',
        punjabiLabel: 'ਖ਼ਾਲੀ ਅਧਿਆਪਕ ਅਸਾਮੀਆਂ',
        unit: 'Posts',
        placeholder: 'e.g. 4',
        required: true,
      },
      {
        id: 'q_urgency',
        type: 'radio',
        label: 'Recruitment Priority Level',
        punjabiLabel: 'ਭਰਤੀ ਦੀ ਤਰਜੀਹ',
        options: ['Normal', 'High Priority', 'Immediate Emergency'],
        required: true,
      },
      {
        id: 'q_priority_subjects',
        type: 'text',
        label: 'Urgent Subjects Requiring Faculty',
        punjabiLabel: 'ਲੋੜੀਂਦੇ ਵਿਸ਼ੇ (ਜਿਵੇਂ ਗਣਿਤ, ਵਿਗਿਆਨ, ਧਰਮ ਅਧਿਆਪਕ)',
        placeholder: 'e.g. Mathematics, Divinity / Gurmat, Computer Science',
        required: true,
      },
      {
        id: 'q_staff_remarks',
        type: 'textarea',
        label: 'Additional Remarks on Staffing Needs',
        punjabiLabel: 'ਹੋਰ ਵਿਸ਼ੇਸ਼ ਟਿੱਪਣੀਆਂ',
        required: false,
      },
    ],
  },
  {
    title: 'Gurdwara Sahib & Institution Maintenance Requisition',
    punjabiTitle: 'ਗੁਰਦੁਆਰਾ ਸਾਹਿਬ / ਸੰਸਥਾ ਮੁਰੰਮਤ ਮੰਗ-ਪੱਤਰ',
    description: 'Submission for civil repairs, sound system upgrades, building waterproofing, and security infrastructure.',
    instructions: 'Provide estimated costs and repair justifications.',
    category: 'Audit & Inventory',
    targetBranchIds: ['all'],
    deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    repeatFrequency: 'none',
    status: 'published',
    isTemplate: true,
    questions: [
      {
        id: 'q_building_condition',
        type: 'dropdown',
        label: 'Current Building Condition',
        punjabiLabel: 'ਇਮਾਰਤ ਦੀ ਮੌਜੂਦਾ ਹਾਲਤ',
        options: ['Good Condition', 'Minor Maintenance Needed', 'Major Renovation Needed', 'Critical Attention Required'],
        required: true,
      },
      {
        id: 'q_waterproofing',
        type: 'boolean',
        label: 'Roof Waterproofing / Leakage Treatment Needed?',
        punjabiLabel: 'ਛੱਤ ਵਾਟਰਪ੍ਰੂਫਿੰਗ / ਲੀਕੇਜ ਮੁਰੰਮਤ ਦੀ ਲੋੜ ਹੈ?',
        required: true,
      },
      {
        id: 'q_sound_system',
        type: 'boolean',
        label: 'Sound & Audio Broadcast System Working Properly?',
        punjabiLabel: 'ਸਾਊਂਡ ਸਿਸਟਮ ਸਹੀ ਕੰਮ ਕਰ ਰਿਹਾ ਹੈ?',
        required: true,
      },
      {
        id: 'q_water_plant',
        type: 'boolean',
        label: 'Drinking Water RO Plant Functional?',
        punjabiLabel: 'ਪੀਣ ਵਾਲੇ ਪਾਣੀ ਦਾ ਆਰ.ਓ. ਪਲਾਂਟ ਚੱਲ ਰਿਹਾ ਹੈ?',
        required: true,
      },
      {
        id: 'q_est_cost',
        type: 'number',
        label: 'Estimated Maintenance Cost (₹)',
        punjabiLabel: 'ਅੰਦਾਜ਼ਨ ਮੁਰੰਮਤ ਖ਼ਰਚ (ਰੁਪਏ)',
        unit: '₹',
        placeholder: 'e.g. 75000',
        required: false,
      },
      {
        id: 'q_work_details',
        type: 'textarea',
        label: 'Specific Details of Required Work',
        punjabiLabel: 'ਲੋੜੀਂਦੇ ਕੰਮ ਦਾ ਪੂਰਾ ਵੇਰਵਾ',
        placeholder: 'Describe the exact scope of works needed...',
        required: true,
      },
      {
        id: 'q_estimate_doc',
        type: 'file',
        label: 'Upload Contractor Quotation or Site Photos',
        punjabiLabel: 'ਐਸਟੀਮੇਟ ਕੁਟੇਸ਼ਨ ਜਾਂ ਮੌਕੇ ਦੀਆਂ ਤਸਵੀਰਾਂ',
        required: false,
      },
    ],
  },
];

// Initial seed forms
export const INITIAL_SEED_SURVEYS: SurveyForm[] = PREBUILT_SURVEY_TEMPLATES.map((tmpl, idx) => ({
  ...tmpl,
  id: `srv_${idx + 1}`,
  createdBy: 'super-admin-root',
  createdByName: 'Central SGPC Directorate',
  createdAt: new Date(Date.now() - (idx + 1) * 24 * 60 * 60 * 1000).toISOString(),
  updatedAt: new Date(Date.now() - (idx + 1) * 24 * 60 * 60 * 1000).toISOString(),
}));

// Initial mock responses matching user prompt
export const INITIAL_SEED_RESPONSES: SurveyResponse[] = [
  {
    id: 'srv_1_branch_school_a',
    surveyId: 'srv_1',
    branchId: 'branch_school_a',
    branchName: 'Khalsa College Senior Secondary School (Amritsar)',
    status: 'submitted',
    submittedBy: 'principal_school_a',
    submittedByName: 'Principal G. S. Randhawa',
    submittedByRole: 'branch',
    submittedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    notes: 'Verified by School Management Committee.',
    answers: {
      q_students: 425,
      q_classrooms: 18,
      q_computers: 32,
      q_library_books: 3400,
      q_fire_safety: true,
      q_solar_power: true,
      q_remarks: 'All classrooms are fitted with smart boards. Need additional 5 desktop units for high-school coding lab.',
    },
    attachments: {
      q_photos_doc: [
        {
          name: 'Fire_Safety_Certificate_2026.pdf',
          size: 420100,
          type: 'application/pdf',
          uploadedAt: new Date().toISOString(),
        },
      ],
    },
  },
  {
    id: 'srv_1_branch_school_c',
    surveyId: 'srv_1',
    branchId: 'branch_school_c',
    branchName: 'Baba Deep Singh Public School',
    status: 'submitted',
    submittedBy: 'principal_school_c',
    submittedByName: 'S. Harjit Singh (Headmaster)',
    submittedByRole: 'branch',
    submittedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    notes: 'Submitted on schedule.',
    answers: {
      q_students: 318,
      q_classrooms: 14,
      q_computers: 25,
      q_library_books: 2150,
      q_fire_safety: true,
      q_solar_power: false,
      q_remarks: 'Roof waterproofing needed on Block B before monsoons.',
    },
    attachments: {},
  },
  {
    id: 'srv_1_branch_school_b',
    surveyId: 'srv_1',
    branchId: 'branch_school_b',
    branchName: 'Sri Guru Ram Das Academy',
    status: 'draft',
    submittedBy: 'accountant_school_b',
    submittedByName: 'Bhai Gurpreet Singh',
    submittedByRole: 'branch',
    createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
    notes: 'Draft in progress. Awaiting computer lab inventory tally.',
    answers: {
      q_students: 290,
      q_classrooms: 12,
    },
  },
];

// Load surveys (Firestore with localStorage caching)
export async function getSurveys(): Promise<SurveyForm[]> {
  try {
    if (typeof window !== 'undefined' && firestore) {
      const q = query(collection(firestore, 'surveys'), orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const list = snapshot.docs.map((d) => d.data() as SurveyForm);
        localStorage.setItem(LOCAL_SURVEYS_KEY, JSON.stringify(list));
        return list;
      }
    }
  } catch (err) {
    console.warn('Firestore getSurveys fallback to local cache:', err);
  }

  if (typeof window !== 'undefined') {
    const cached = localStorage.getItem(LOCAL_SURVEYS_KEY);
    if (cached !== null) {
      try {
        return JSON.parse(cached);
      } catch (_) {}
    }
  }

  return [];
}

// Save or Update Survey
export async function saveSurvey(survey: SurveyForm): Promise<void> {
  if (typeof window !== 'undefined') {
    const current = await getSurveys();
    const existingIdx = current.findIndex((s) => s.id === survey.id);
    let updated: SurveyForm[];
    if (existingIdx >= 0) {
      updated = [...current];
      updated[existingIdx] = { ...survey, updatedAt: new Date().toISOString() };
    } else {
      updated = [
        {
          ...survey,
          createdAt: survey.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        ...current,
      ];
    }
    localStorage.setItem(LOCAL_SURVEYS_KEY, JSON.stringify(updated));
  }

  try {
    if (firestore) {
      await setDoc(doc(firestore, 'surveys', survey.id), survey, { merge: true });
    }
  } catch (err) {
    console.warn('Firestore setDoc survey notice:', err);
  }
}

// Delete Survey
export async function deleteSurvey(surveyId: string): Promise<void> {
  if (typeof window !== 'undefined') {
    const current = await getSurveys();
    const updated = current.filter((s) => s.id !== surveyId);
    localStorage.setItem(LOCAL_SURVEYS_KEY, JSON.stringify(updated));
  }

  try {
    if (firestore) {
      await deleteDoc(doc(firestore, 'surveys', surveyId));
    }
  } catch (err) {
    console.warn('Firestore deleteDoc survey notice:', err);
  }
}

// Load Survey Responses
export async function getSurveyResponses(surveyId?: string): Promise<SurveyResponse[]> {
  let list: SurveyResponse[] = [];

  try {
    if (typeof window !== 'undefined' && firestore) {
      const snapshot = await getDocs(collection(firestore, 'survey_responses'));
      if (!snapshot.empty) {
        list = snapshot.docs.map((d) => d.data() as SurveyResponse);
        localStorage.setItem(LOCAL_RESPONSES_KEY, JSON.stringify(list));
      }
    }
  } catch (err) {
    console.warn('Firestore getSurveyResponses fallback to local cache:', err);
  }

  if (list.length === 0 && typeof window !== 'undefined') {
    const cached = localStorage.getItem(LOCAL_RESPONSES_KEY);
    if (cached !== null) {
      try {
        list = JSON.parse(cached);
      } catch (_) {}
    }
  }

  if (surveyId) {
    return list.filter((r) => r.surveyId === surveyId);
  }
  return list;
}

// Save Survey Response (Draft or Submit)
export async function saveSurveyResponse(response: SurveyResponse): Promise<void> {
  if (typeof window !== 'undefined') {
    const all = await getSurveyResponses();
    const existingIdx = all.findIndex((r) => r.id === response.id);
    let updated: SurveyResponse[];
    if (existingIdx >= 0) {
      updated = [...all];
      updated[existingIdx] = { ...response, updatedAt: new Date().toISOString() };
    } else {
      updated = [{ ...response, updatedAt: new Date().toISOString() }, ...all];
    }
    localStorage.setItem(LOCAL_RESPONSES_KEY, JSON.stringify(updated));
  }

  try {
    if (firestore) {
      await setDoc(doc(firestore, 'survey_responses', response.id), response, { merge: true });
    }
  } catch (err) {
    console.warn('Firestore saveSurveyResponse notice:', err);
  }
}

// Helper: Export survey responses to CSV
export function exportSurveyResponsesCSV(
  survey: SurveyForm,
  allBranches: { id: string; name: string; email?: string }[],
  responses: SurveyResponse[]
): void {
  const branchMap = new Map<string, { id: string; name: string; email?: string }>();
  allBranches.forEach((b) => branchMap.set(b.id, b));

  // Determine target branches
  const targetBranches: { id: string; name: string }[] = [];
  if (survey.targetBranchIds.includes('all')) {
    allBranches.forEach((b) => targetBranches.push({ id: b.id, name: b.name }));
  } else {
    survey.targetBranchIds.forEach((bId) => {
      const b = branchMap.get(bId);
      targetBranches.push({ id: bId, name: b ? b.name : bId });
    });
  }

  // If no target branches found from context (e.g. mock mode), use the responses
  if (targetBranches.length === 0) {
    responses.forEach((r) => {
      targetBranches.push({ id: r.branchId, name: r.branchName });
    });
  }

  // Headers: Branch, Status, Submitted Date, Submitted By, ...Questions
  const headers = [
    'Branch Name',
    'Branch ID',
    'Status',
    'Submission Date',
    'Submitted By',
    ...survey.questions.map((q) => `"${q.label.replace(/"/g, '""')}"`),
  ];

  const rows: string[] = [headers.join(',')];

  targetBranches.forEach((branch) => {
    const resp = responses.find((r) => r.branchId === branch.id);
    const statusText = resp?.status === 'submitted' ? 'Completed' : resp?.status === 'draft' ? 'Draft' : 'Pending';
    const subDate = resp?.submittedAt ? new Date(resp.submittedAt).toLocaleDateString() : '—';
    const subBy = resp?.submittedByName || resp?.submittedBy || '—';

    const questionValues = survey.questions.map((q) => {
      if (!resp || resp.answers[q.id] === undefined || resp.answers[q.id] === null) {
        return '—';
      }
      const val = resp.answers[q.id];
      if (typeof val === 'boolean') {
        return val ? 'Yes' : 'No';
      }
      if (Array.isArray(val)) {
        return `"${val.join('; ').replace(/"/g, '""')}"`;
      }
      return `"${String(val).replace(/"/g, '""')}"`;
    });

    rows.push([
      `"${branch.name.replace(/"/g, '""')}"`,
      `"${branch.id}"`,
      `"${statusText}"`,
      `"${subDate}"`,
      `"${subBy.replace(/"/g, '""')}"`,
      ...questionValues,
    ].join(','));
  });

  const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + encodeURIComponent(rows.join('\n'));
  const link = document.createElement('a');
  link.setAttribute('href', csvContent);
  link.setAttribute('download', `${survey.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_Responses.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Clear all demo survey and response data (resets both local cache and Firestore collections)
export async function clearAllSurveyData(): Promise<void> {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(LOCAL_SURVEYS_KEY);
    localStorage.removeItem(LOCAL_RESPONSES_KEY);
    localStorage.setItem(LOCAL_SURVEYS_KEY, JSON.stringify([]));
    localStorage.setItem(LOCAL_RESPONSES_KEY, JSON.stringify([]));
  }

  try {
    if (firestore) {
      // Clear survey_responses
      const respSnap = await getDocs(collection(firestore, 'survey_responses'));
      for (const d of respSnap.docs) {
        await deleteDoc(doc(firestore, 'survey_responses', d.id));
      }
      // Clear surveys
      const surveySnap = await getDocs(collection(firestore, 'surveys'));
      for (const d of surveySnap.docs) {
        await deleteDoc(doc(firestore, 'surveys', d.id));
      }
    }
  } catch (err) {
    console.warn('clearAllSurveyData Firestore notice:', err);
  }
}

