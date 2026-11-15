import type { AcademicSubject, AcademicBoard } from '@/lib/types';

export const BOARD_CURRICULUM_SEEDS: Record<AcademicBoard, AcademicSubject[]> = {
  PSEB: [
    { id: 'pseb-1', name: 'Punjabi First Language (ਪੰਜਾਬੀ ਲਾਜ਼ਮੀ)', code: 'PBI-PSEB', category: 'Languages', board: 'PSEB' },
    { id: 'pseb-2', name: 'English General & Literature', code: 'ENG-PSEB', category: 'Languages', board: 'PSEB' },
    { id: 'pseb-3', name: 'Mathematics (ਗਣਿਤ)', code: 'MATH-PSEB', category: 'Core Academic', board: 'PSEB' },
    { id: 'pseb-4', name: 'General Science (ਵਿਗਿਆਨ)', code: 'SCI-PSEB', category: 'Science & Lab', board: 'PSEB' },
    { id: 'pseb-5', name: 'Social Studies & Punjab History (ਸਮਾਜਿਕ ਸਿੱਖਿਆ)', code: 'SST-PSEB', category: 'Core Academic', board: 'PSEB' },
    { id: 'pseb-6', name: 'Divinity, Gurmat & Sikh Heritage', code: 'DIV-SGPC', category: 'Divinity & Moral Science', board: 'PSEB' },
    { id: 'pseb-7', name: 'Hindi Second Language', code: 'HIN-PSEB', category: 'Languages', board: 'PSEB' },
    { id: 'pseb-8', name: 'Computer Science (ਕੰਪਿਊਟਰ ਸਾਇੰਸ)', code: 'CS-PSEB', category: 'Vocational & Computer', board: 'PSEB' },
    { id: 'pseb-9', name: 'Physical Education, Yoga & Gatka', code: 'PED-PSEB', category: 'Sports & Co-Curricular', board: 'PSEB' },
    { id: 'pseb-10', name: 'Agriculture / Home Science (ਖੇਤੀਬਾੜੀ)', code: 'AGR-PSEB', category: 'Vocational & Computer', board: 'PSEB' },
  ],
  CBSE: [
    { id: 'cbse-1', name: 'English Language & Literature (Code 184)', code: 'ENG-CBSE', category: 'Languages', board: 'CBSE' },
    { id: 'cbse-2', name: 'Mathematics Standard / Basic (Code 041/241)', code: 'MATH-CBSE', category: 'Core Academic', board: 'CBSE' },
    { id: 'cbse-3', name: 'Science Theory & Practical (Code 086)', code: 'SCI-CBSE', category: 'Science & Lab', board: 'CBSE' },
    { id: 'cbse-4', name: 'Social Science - Hist, Civics, Geo, Eco (Code 087)', code: 'SST-CBSE', category: 'Core Academic', board: 'CBSE' },
    { id: 'cbse-5', name: 'Punjabi Language (Code 004)', code: 'PBI-CBSE', category: 'Languages', board: 'CBSE' },
    { id: 'cbse-6', name: 'Hindi Course A / B (Code 002/085)', code: 'HIN-CBSE', category: 'Languages', board: 'CBSE' },
    { id: 'cbse-7', name: 'Information Technology (Code 402) / AI (Code 417)', code: 'IT-CBSE', category: 'Vocational & Computer', board: 'CBSE' },
    { id: 'cbse-8', name: 'Divinity & Gurmat Studies (Institutional Core)', code: 'DIV-CBSE', category: 'Divinity & Moral Science', board: 'CBSE' },
    { id: 'cbse-9', name: 'Health & Physical Education (HPE)', code: 'HPE-CBSE', category: 'Sports & Co-Curricular', board: 'CBSE' },
    { id: 'cbse-10', name: 'Art Education & Performing Arts', code: 'ART-CBSE', category: 'Sports & Co-Curricular', board: 'CBSE' },
  ],
  ICSE: [
    { id: 'icse-1', name: 'English Language & Literature (Papers 1 & 2)', code: 'ENG-ICSE', category: 'Languages', board: 'ICSE' },
    { id: 'icse-2', name: 'Second Language (Punjabi / Hindi)', code: 'LANG2-ICSE', category: 'Languages', board: 'ICSE' },
    { id: 'icse-3', name: 'History, Civics & Geography (H.C.G.)', code: 'HCG-ICSE', category: 'Core Academic', board: 'ICSE' },
    { id: 'icse-4', name: 'Mathematics', code: 'MATH-ICSE', category: 'Core Academic', board: 'ICSE' },
    { id: 'icse-5', name: 'Physics (Science Paper 1)', code: 'PHY-ICSE', category: 'Science & Lab', board: 'ICSE' },
    { id: 'icse-6', name: 'Chemistry (Science Paper 2)', code: 'CHEM-ICSE', category: 'Science & Lab', board: 'ICSE' },
    { id: 'icse-7', name: 'Biology (Science Paper 3)', code: 'BIO-ICSE', category: 'Science & Lab', board: 'ICSE' },
    { id: 'icse-8', name: 'Computer Applications / Robotics', code: 'CA-ICSE', category: 'Vocational & Computer', board: 'ICSE' },
    { id: 'icse-9', name: 'Divinity, Moral Science & Heritage', code: 'DIV-ICSE', category: 'Divinity & Moral Science', board: 'ICSE' },
    { id: 'icse-10', name: 'Physical Education & SUPW', code: 'SUPW-ICSE', category: 'Sports & Co-Curricular', board: 'ICSE' },
  ],
  'Cambridge / IB': [
    { id: 'ib-1', name: 'English First Language / Literature', code: 'ENG-IB', category: 'Languages', board: 'Cambridge / IB' },
    { id: 'ib-2', name: 'Mathematics: Analysis & Approaches', code: 'MATH-IB', category: 'Core Academic', board: 'Cambridge / IB' },
    { id: 'ib-3', name: 'Combined / Co-ordinated Sciences', code: 'SCI-IB', category: 'Science & Lab', board: 'Cambridge / IB' },
    { id: 'ib-4', name: 'Global Perspectives & Humanities', code: 'GP-IB', category: 'Core Academic', board: 'Cambridge / IB' },
    { id: 'ib-5', name: 'Second Language Acquisition (Punjabi/Hindi)', code: 'L2-IB', category: 'Languages', board: 'Cambridge / IB' },
    { id: 'ib-6', name: 'Computer Science & Computational Thinking', code: 'CS-IB', category: 'Vocational & Computer', board: 'Cambridge / IB' },
    { id: 'ib-7', name: 'Divinity & Comparative Ethics', code: 'DIV-IB', category: 'Divinity & Moral Science', board: 'Cambridge / IB' },
    { id: 'ib-8', name: 'Physical & Health Education (PHE)', code: 'PHE-IB', category: 'Sports & Co-Curricular', board: 'Cambridge / IB' },
  ],
  General: [
    { id: 'gen-1', name: 'Mathematics', code: 'MATH-GEN', category: 'Core Academic', board: 'General' },
    { id: 'gen-2', name: 'Science (Physics & Chemistry)', code: 'SCI-GEN', category: 'Science & Lab', board: 'General' },
    { id: 'gen-3', name: 'English Language', code: 'ENG-GEN', category: 'Languages', board: 'General' },
    { id: 'gen-4', name: 'Punjabi Language & Heritage', code: 'PBI-GEN', category: 'Languages', board: 'General' },
    { id: 'gen-5', name: 'Divinity & Gurmat Sikh History', code: 'DIV-GEN', category: 'Divinity & Moral Science', board: 'General' },
    { id: 'gen-6', name: 'Social Studies & Geography', code: 'SST-GEN', category: 'Core Academic', board: 'General' },
    { id: 'gen-7', name: 'Computer Applications', code: 'CS-GEN', category: 'Vocational & Computer', board: 'General' },
    { id: 'gen-8', name: 'Physical Education & Gatka', code: 'PED-GEN', category: 'Sports & Co-Curricular', board: 'General' },
  ],
};

/** Shared starter subjects */
export const DEFAULT_ACADEMIC_SUBJECTS: AcademicSubject[] = BOARD_CURRICULUM_SEEDS.PSEB;
