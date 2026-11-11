import type { AcademicSubject } from '@/lib/types';

/** Shared starter subjects used by the academic subject registry and staff onboarding. */
export const DEFAULT_ACADEMIC_SUBJECTS: AcademicSubject[] = [
  { id: 'subj-1', name: 'Mathematics', code: 'MATH-101', category: 'Core Academic' },
  { id: 'subj-2', name: 'Science (Physics)', code: 'SCI-PHY', category: 'Science & Lab' },
  { id: 'subj-3', name: 'Science (Chemistry)', code: 'SCI-CHEM', category: 'Science & Lab' },
  { id: 'subj-4', name: 'English Literature', code: 'ENG-LIT', category: 'Languages' },
  { id: 'subj-5', name: 'Punjabi Literature & Grammer', code: 'PBI-101', category: 'Languages' },
  { id: 'subj-6', name: 'Divinity & Sikh History (Gurmat)', code: 'DIV-101', category: 'Divinity & Moral Science' },
  { id: 'subj-7', name: 'Social Studies & Geography', code: 'SST-101', category: 'Core Academic' },
  { id: 'subj-8', name: 'Computer Applications & Coding', code: 'CS-101', category: 'Vocational & Computer' },
  { id: 'subj-9', name: 'Physical Education & Gatka', code: 'PED-101', category: 'Sports & Co-Curricular' },
];
