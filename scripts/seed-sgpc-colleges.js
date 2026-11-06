#!/usr/bin/env node
/**
 * SGPC Ledger — Seed SGPC Colleges into Firestore.
 * Self-contained plain JS. Dry-run unless --apply. Needs Firebase Admin creds.
 * Usage: node scripts/seed-sgpc-colleges.js        # dry-run
 *        node scripts/seed-sgpc-colleges.js --apply  # write to Firestore
 * Each college has region, universityAffiliation, mainHead (for main-head grouping
 * and region filter: Punjabi / Guru Nanak Dev / Punjab Technical / Kurukshetra /
 * Mumbai University; Punjab / Haryana / Maharashtra region).
 */
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
for (const file of ['.env.local', '.env']) {
  const full = path.resolve(process.cwd(), file);
  if (fs.existsSync(full)) dotenv.config({ path: full, override: false });
}
const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

function formatPrivateKey(key) {
  if (!key) return undefined;
  let clean = key.trim();
  if ((clean.startsWith('"') && clean.endsWith('"')) || (clean.startsWith("'") && clean.endsWith("'"))) clean = clean.slice(1, -1);
  return clean.replace(/\\n/g, '\n');
}
function initFirebaseAdmin() {
  let app;
  if (getApps().length) app = getApps()[0];
  else {
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-2642813347-1f8c4';
    const serviceAccountPath = path.resolve(process.cwd(), 'service-account.json');
    let credential;
    if (fs.existsSync(serviceAccountPath)) credential = cert(require(serviceAccountPath));
    else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      credential = cert({ projectId, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: formatPrivateKey(process.env.FIREBASE_PRIVATE_KEY) });
    }
    if (!credential) throw new Error('Firebase Admin credentials missing.');
    app = initializeApp({ credential, projectId });
  }
  const db = getFirestore(app);
  try { db.settings({ ignoreUndefinedProperties: true }); } catch (_) {}
  return db;
}
const NOW = new Date().toISOString();
const CB = 'sgpc-college-import';
const COLLEGES = [
  { branchId: 'sgpc-general-shivdev-singh-diwan-gurbachan-singh-khalsa-college-patiala', branchCode: 'GEN-SD-GS-KC-PTL', code: 'GENSDKP', branchName: 'General Shivdev Singh Diwan Gurbachan Singh Khalsa College, Patiala', name: 'General Shivdev Singh Diwan Gurbachan Singh Khalsa College, Patiala', branchType: 'College', city: 'Patiala', district: 'Patiala', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Dharminder Singh Ubha', email: 'khalsacollegepatiala@gmail.com', mobile: '9855711380' },
  { branchId: 'sgpc-guru-nanak-college-budhlada-mansa', branchCode: 'GNC-BDL-MNS', code: 'GNCBM', branchName: 'Guru Nanak College, Budhlada (Mansa)', name: 'Guru Nanak College, Budhlada (Mansa)', branchType: 'College', city: 'Budhlada', district: 'Mansa', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Narinder Singh', email: 'gncbudhlada@yahoo.co.in', mobile: '9876442759' },
  { branchId: 'sgpc-mata-gujri-college-fatehgarh-sahib', branchCode: 'MGC-FGS', code: 'MGCF', branchName: 'Mata Gujri College, Fatehgarh Sahib', name: 'Mata Gujri College, Fatehgarh Sahib', branchType: 'College', city: 'Fatehgarh Sahib', district: 'Fatehgarh Sahib', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Bikramjit Singh (Officiating)', email: 'info@matagujricollege.org', mobile: null },
  { branchId: 'sgpc-dashmesh-khalsa-college-zirakpur-mohali', branchCode: 'DKC-ZPR-MHL', code: 'DKCZM', branchName: 'Dashmesh Khalsa College, Zirakpur, Mohali', name: 'Dashmesh Khalsa College, Zirakpur, Mohali', branchType: 'College', city: 'Zirakpur', district: 'Mohali', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Karambir Singh', email: 'dkczirakpur@gmail.com', mobile: '9988095610' },
  { branchId: 'sgpc-mata-sahib-kaur-girls-college-gehal-barnala', branchCode: 'MSKGC-GHL-BNL', code: 'MSKCG', branchName: 'Mata Sahib Kaur Girls College, Gehal, Barnala', name: 'Mata Sahib Kaur Girls College, Gehal, Barnala', branchType: 'College', city: 'Gehal', district: 'Barnala', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Charandeep Singh (Principal Off.)', email: 'Mskgcgehal@gmail.com', mobile: '9463162877' },
  { branchId: 'sgpc-bhai-behlo-khalsa-girls-college-phaphre-bhai-ke-mansa', branchCode: 'BBKGC-PBK-MNS', code: 'BBKGP', branchName: 'Bhai Behlo Khalsa Girls College, Phaphre Bhai Ke (Mansa)', name: 'Bhai Behlo Khalsa Girls College, Phaphre Bhai Ke (Mansa)', branchType: 'College', city: 'Phaphre Bhai Ke', district: 'Mansa', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Narinder Singh (Incharge)', email: 'sgpcbbkgc@gmail.com', mobile: '9876442759' },

  { branchId: 'sgpc-bibi-sharan-kaur-khalsa-college-sri-chamkaur-sahib', branchCode: 'BSKKC-SCS', code: 'BSKKCS', branchName: 'Bibi Sharan Kaur Khalsa College, Sri Chamkaur Sahib', name: 'Bibi Sharan Kaur Khalsa College, Sri Chamkaur Sahib', branchType: 'College', city: 'Sri Chamkaur Sahib', district: 'Rupnagar', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Baljit Singh (Principal Incharge)', email: 'khalsacollegechamkaursahib@gmail.com', mobile: '8146561981' },
  { branchId: 'sgpc-sri-guru-tegh-bahadur-khalsa-college-for-girls-aakar-patiala', branchCode: 'SGTBKCG-AKR-PTL', code: 'SGTBKA', branchName: 'Sri Guru Tegh Bahadur Khalsa College For Girls, Aakar Patiala', name: 'Sri Guru Tegh Bahadur Khalsa College For Girls, Aakar Patiala', branchType: 'College', city: 'Aakar', district: 'Patiala', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Gurtej Singh (Officiating)', email: 'gtbaakar@gmail.com', mobile: '9463861316' },
  { branchId: 'sgpc-sri-guru-teg-bahadur-khalsa-college-sri-anandpur-sahib', branchCode: 'SGTBKC-SAS', code: 'SGTBKS', branchName: 'Sri Guru Teg Bahadur Khalsa College, Sri Anandpur Sahib', name: 'Sri Guru Teg Bahadur Khalsa College, Sri Anandpur Sahib', branchType: 'College', city: 'Sri Anandpur Sahib', district: 'Rupnagar', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Jasvir Singh', email: 'sgtb321@yahoo.com', mobile: '9417012430' },
  { branchId: 'sgpc-babbar-akali-memorial-khalsa-college-garhshankar-hoshiarpur', branchCode: 'BAMKC-GSK-HSP', code: 'BAMKG', branchName: 'Babbar Akali Memorial Khalsa College, Garhshankar, Hoshiarpur', name: 'Babbar Akali Memorial Khalsa College, Garhshankar, Hoshiarpur', branchType: 'College', city: 'Garhshankar', district: 'Hoshiarpur', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Amandeep Heera', email: 'khalsagsr@yahoo.co.in', mobile: '9463593131' },
  { branchId: 'sgpc-mata-sahib-kaur-khalsa-college-talwandi-bhai-ferozepur', branchCode: 'MSKKC-TWB-FZR', code: 'MSKCT', branchName: 'Mata Sahib Kaur Khalsa College, Talwandi Bhai, Ferozepur', name: 'Mata Sahib Kaur Khalsa College, Talwandi Bhai, Ferozepur', branchType: 'College', city: 'Talwandi Bhai', district: 'Ferozepur', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Prof. Rajwinder Kaur (Officiating)', email: 'mskgc2006@Yahoo.in', mobile: '9417666741' },
  { branchId: 'sgpc-khalsa-college-garhdiwala-hoshiarpur', branchCode: 'KC-GDL-HSP', code: 'KCGD', branchName: 'Khalsa College, Garhdiwala, Hoshiarpur', name: 'Khalsa College, Garhdiwala, Hoshiarpur', branchType: 'College', city: 'Garhdiwala', district: 'Hoshiarpur', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Jaspal Singh', email: 'kcghoshiarpur@gmail.com', mobile: '9855453872' },

  { branchId: 'sgpc-guru-nanak-college-moga', branchCode: 'GNC-MGA', code: 'GNCM', branchName: 'Guru Nanak College, Moga', name: 'Guru Nanak College, Moga', branchType: 'College', city: 'Moga', district: 'Moga', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Gurinderjit Singh (Officiating)', email: 'gnc_moga@yahoo.co.in', mobile: '8968000979' },
  { branchId: 'sgpc-mata-ganga-khalsa-college-manji-sahib-kottan-ludhiana', branchCode: 'MGKC-MS-KTN-LDH', code: 'MGCK', branchName: 'Mata Ganga Khalsa College, Manji Sahib, Kottan, Ludhiana', name: 'Mata Ganga Khalsa College, Manji Sahib, Kottan, Ludhiana', branchType: 'College', city: 'Kottan', district: 'Ludhiana', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Gagandeep Singh', email: 'mgkcollege@yahoo.co.in', mobile: '9988889010' },
  { branchId: 'sgpc-guru-gobind-singh-khalsa-college-for-women-jhar-sahib-ludhiana', branchCode: 'GSKKCW-JHS-LDH', code: 'GSKKJ', branchName: 'Guru Gobind Singh Khalsa College For Women, Jhar Sahib, Ludhiana', name: 'Guru Gobind Singh Khalsa College For Women, Jhar Sahib, Ludhiana', branchType: 'College', city: 'Jhar Sahib', district: 'Ludhiana', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Rajinder Kaur', email: 'ggskhalsa.jharsahib@gmail.com', mobile: '6284661434' },
  { branchId: 'sgpc-guru-nanak-college-sri-muktsar-sahib', branchCode: 'GNC-SMS', code: 'GNCSM', branchName: 'Guru Nanak College, Sri Muktsar Sahib', name: 'Guru Nanak College, Sri Muktsar Sahib', branchType: 'College', city: 'Sri Muktsar Sahib', district: 'Sri Muktsar Sahib', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Sarabjit Kaur', email: 'principal_gnc@yahoo.com', mobile: null },
  { branchId: 'sgpc-guru-arjan-dev-khalsa-college-chohla-sahib-tarn-taran', branchCode: 'GADKC-CHS-TTR', code: 'GADKC', branchName: 'Guru Arjan Dev Khalsa College, Chohla Sahib, Tarn Taran', name: 'Guru Arjan Dev Khalsa College, Chohla Sahib, Tarn Taran', branchType: 'College', city: 'Chohla Sahib', district: 'Tarn Taran', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Harmandeep Singh (Officiating)', email: 'gadkccs@gmail.com', mobile: '8146088188' },
  { branchId: 'sgpc-guru-nanak-khalsa-college-daroli-kalan-jalandhar', branchCode: 'GNKC-DKL-JAL', code: 'GNKCD', branchName: 'Guru Nanak Khalsa College, Daroli Kalan, Jalandhar', name: 'Guru Nanak Khalsa College, Daroli Kalan, Jalandhar', branchType: 'College', city: 'Daroli Kalan', district: 'Jalandhar', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Harpreet Kaur', email: 'gnkcdarolikalan@gmail.com', mobile: '8146200513' },

  { branchId: 'sgpc-bhai-sangat-singh-khalsa-college-banga-sbs-nagar', branchCode: 'BSSKC-BNG-SBS', code: 'BSSCB', branchName: 'Bhai Sangat Singh Khalsa College, Banga, SBS Nagar', name: 'Bhai Sangat Singh Khalsa College, Banga, SBS Nagar', branchType: 'College', city: 'Banga', district: 'SBS Nagar', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Ranjit Singh (Officiating)', email: 'khalsacollegebanga@gmail.com', mobile: '9855453539' },
  { branchId: 'sgpc-sant-baba-dalip-singh-memorial-khalsa-college-domeli-kapurthala', branchCode: 'SBDSMKC-DML-KPT', code: 'SBDSKD', branchName: 'Sant Baba Dalip Singh Memorial Khalsa College, Domeli, Kapurthala', name: 'Sant Baba Dalip Singh Memorial Khalsa College, Domeli, Kapurthala', branchType: 'College', city: 'Domeli', district: 'Kapurthala', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjabi University', mainHead: 'Punjabi University', status: 'active', principal: 'Dr. Amarpal Kaur Sangha (Incharge)', email: 'sbdsmkhalsacollege@yahoo.com', mobile: null },
  // ---------------- Punjab — Guru Nanak Dev University ----------------
  { branchId: 'sgpc-trai-shatabdi-guru-gobind-singh-khalsa-college-sri-amritsar', branchCode: 'TSGKC-ASR', code: 'TSGKA', branchName: 'Trai Shatabdi Guru Gobind Singh Khalsa College, Sri Amritsar', name: 'Trai Shatabdi Guru Gobind Singh Khalsa College, Sri Amritsar', branchType: 'College', city: 'Sri Amritsar', district: 'Amritsar', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Guru Nanak Dev University', mainHead: 'Guru Nanak Dev University', status: 'active', principal: 'Dr. Kulwinder Singh (Officiating)', email: 'tskhalsacollege@gmail.com', mobile: '9814898419' },
  { branchId: 'sgpc-guru-nanak-college-batala-gurdaspur', branchCode: 'GNC-BTL-GDP', code: 'GNCB', branchName: 'Guru Nanak College, Batala, Gurdaspur', name: 'Guru Nanak College, Batala, Gurdaspur', branchType: 'College', city: 'Batala', district: 'Gurdaspur', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Guru Nanak Dev University', mainHead: 'Guru Nanak Dev University', status: 'active', principal: 'Dr. Charanjeet Singh (Officiating)', email: 'gnc.batala@yahoo.co.in', mobile: '8146650488' },
  { branchId: 'sgpc-shaheed-baba-jiwan-singh-khalsa-college-satlani-sahib-amritsar', branchCode: 'SBJSKC-STS-ASR', code: 'SBJSK', branchName: 'Shaheed Baba Jiwan Singh Khalsa College, Satlani Sahib, Sri Amritsar', name: 'Shaheed Baba Jiwan Singh Khalsa College, Satlani Sahib, Sri Amritsar', branchType: 'College', city: 'Satlani Sahib', district: 'Amritsar', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Guru Nanak Dev University', mainHead: 'Guru Nanak Dev University', status: 'active', principal: 'Dr. Rupinder Singh (Officiating)', email: 'sbjskhalsacollege@gmail.com', mobile: '9988096108' },
  { branchId: 'sgpc-baba-ajay-singh-khalsa-college-gurdas-nangal-gurdaspur', branchCode: 'BASKC-GDN-GDP', code: 'BASKG', branchName: 'Baba Ajay Singh Khalsa College, Gurdas Nangal, Gurdaspur', name: 'Baba Ajay Singh Khalsa College, Gurdas Nangal, Gurdaspur', branchType: 'College', city: 'Gurdas Nangal', district: 'Gurdaspur', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Guru Nanak Dev University', mainHead: 'Guru Nanak Dev University', status: 'active', principal: 'Dr. Gurjit Singh (Officiating)', email: 'Prin.baskc@gmail.com', mobile: '9888999791' },
  { branchId: 'sgpc-mata-gujri-khalsa-college-kartarpur-jalandhar', branchCode: 'MGKC-KRT-JAL', code: 'MGCKT', branchName: 'Mata Gujri Khalsa College, Kartarpur, Jalandhar', name: 'Mata Gujri Khalsa College, Kartarpur, Jalandhar', branchType: 'College', city: 'Kartarpur', district: 'Jalandhar', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Guru Nanak Dev University', mainHead: 'Guru Nanak Dev University', status: 'active', principal: 'Dr. Gurpreet Singh (Officiating)', email: 'MGKCKARTARPUR@GMAIL.COM', mobile: '9780004933' },

  // ---------------- Punjab — Punjab Technical University ----------------
  { branchId: 'sgpc-baba-banda-singh-bahadur-engineering-college', branchCode: 'BBSBEC', code: 'BBSBEC', branchName: 'Baba Banda Singh Bahadur Engineering College', name: 'Baba Banda Singh Bahadur Engineering College', branchType: 'Engineering College', city: 'Fatehgarh Sahib', district: 'Fatehgarh Sahib', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjab Technical University', mainHead: 'Punjab Technical University', status: 'active', principal: 'Dr. Lakhvir Singh', email: 'principal@bbsbec.ac.in', mobile: '9814221213' },
  { branchId: 'sgpc-guru-nanak-dev-engineering-college', branchCode: 'GNDEC', code: 'GNDEC', branchName: 'Guru Nanak Dev Engineering College', name: 'Guru Nanak Dev Engineering College', branchType: 'Engineering College', city: 'Ludhiana', district: 'Ludhiana', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjab Technical University', mainHead: 'Punjab Technical University', status: 'active', principal: 'Dr. Sehijpal Singh', email: 'principal@gndec.ac.in', mobile: '9855279865' },
  { branchId: 'sgpc-baba-banda-singh-bahadur-polytechnic-college', branchCode: 'BBSBPC', code: 'BBSBPC', branchName: 'Baba Banda Singh Bahadur Polytechnic College', name: 'Baba Banda Singh Bahadur Polytechnic College', branchType: 'Polytechnic College', city: 'Fatehgarh Sahib', district: 'Fatehgarh Sahib', state: 'Punjab', region: 'Punjab', universityAffiliation: 'Punjab Technical University', mainHead: 'Punjab Technical University', status: 'active', principal: 'Dr. Harbax Singh Bhatti', email: 'bbsbpc@hotmail.com', mobile: '9316610200' },
  // ---------------- Haryana — Kurukshetra University ----------------
  { branchId: 'sgpc-guru-harkrishan-sahib-khalsa-college-panjokhra-sahib-ambala', branchCode: 'GHSKC-PKS-AMB', code: 'GHSKP', branchName: 'Guru Harkrishan Sahib Khalsa College, Panjokhra Sahib, Ambala', name: 'Guru Harkrishan Sahib Khalsa College, Panjokhra Sahib, Ambala', branchType: 'College', city: 'Panjokhra Sahib', district: 'Ambala', state: 'Haryana', region: 'Haryana', universityAffiliation: 'Kurukshetra University', mainHead: 'Kurukshetra University', status: 'active', principal: 'Dr. Sukhdev Singh', email: 'sghskc@gmail.com', mobile: '9915133788' },
  { branchId: 'sgpc-mata-sundri-khalsa-girls-college-nissing-karnal-haryana', branchCode: 'MSKGC-NISS-KNL', code: 'MSKGN', branchName: 'Mata Sundri Khalsa Girls College, Nissing, Karnal, Haryana', name: 'Mata Sundri Khalsa Girls College, Nissing, Karnal, Haryana', branchType: 'College', city: 'Nissing', district: 'Karnal', state: 'Haryana', region: 'Haryana', universityAffiliation: 'Kurukshetra University', mainHead: 'Kurukshetra University', status: 'active', principal: 'Dr. Satwant Kaur Maan', email: 'mskgcn@gmail.com', mobile: '9896084433' },

  // ---------------- Maharashtra — Mumbai University ----------------
  { branchId: 'sgpc-guru-nanak-institute-of-research-development-mumbai', branchCode: 'GNIRD-MUM', code: 'GNIRD', branchName: 'Guru Nanak Institute Of Research & Development, Mumbai', name: 'Guru Nanak Institute Of Research & Development, Mumbai', branchType: 'College', city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', region: 'Maharashtra', universityAffiliation: 'Mumbai University', mainHead: 'Mumbai University', status: 'active', principal: 'Dr. Kiran V Mangaonkar', email: 'drrtsane@rediffmail.com', mobile: '9833835824' },
  { branchId: 'sgpc-guru-nanak-khalsa-college-of-arts-science-commerce-mumbai', branchCode: 'GNKCASC-MUM', code: 'GNKCA', branchName: 'Guru Nanak Khalsa College Of Arts, Science & Commerce, Mumbai', name: 'Guru Nanak Khalsa College Of Arts, Science & Commerce, Mumbai', branchType: 'College', city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', region: 'Maharashtra', universityAffiliation: 'Mumbai University', mainHead: 'Mumbai University', status: 'active', principal: 'Dr. Kiran V Mangaonkar', email: 'gnkhalsa@yahoo.com', mobile: '9833835824' },
  { branchId: 'sgpc-guru-nanak-institute-of-management-studies-mumbai', branchCode: 'GNIMS-MUM', code: 'GNIMS', branchName: 'Guru Nanak Institute Of Management Studies, Mumbai', name: 'Guru Nanak Institute Of Management Studies, Mumbai', branchType: 'College', city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', region: 'Maharashtra', universityAffiliation: 'Mumbai University', mainHead: 'Mumbai University', status: 'active', principal: 'Dr. Dattajirao Y. Patil (Group Director)', email: 'info@gnims.com', mobile: '02224043927' },
  { branchId: 'sgpc-gnims-business-school-mumbai', branchCode: 'GNIMS-BS-MUM', code: 'GNIMS', branchName: 'Gnims Business School, Mumbai', name: 'Gnims Business School, Mumbai', branchType: 'College', city: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', region: 'Maharashtra', universityAffiliation: 'Mumbai University', mainHead: 'Mumbai University', status: 'active', principal: 'Dr. Kiran Yadav (Director)', email: 'info@gnims.com', mobile: '02224043928' },
];

function buildUserProfile(c) {
  const email = c.email || `principal.${c.code.toLowerCase()}@sgpcledger.org`;
  return { uid: c.branchId, username: email.split('@')[0], email, role: 'principal', branchId: c.branchId, branchCode: c.branchCode, branchName: c.branchName, schoolName: c.branchName, branchType: c.branchType, phone: c.mobile, principal: c.principal, region: c.region, universityAffiliation: c.universityAffiliation, mainHead: c.mainHead, city: c.city, district: c.district, state: c.state, status: 'active', createdAt: NOW, createdBy: CB, source: 'sgpc-college-import', demoAccount: false, twoFactorEnabled: false, mustChangePassword: false, emailVerified: false };
}
function buildBranchDoc(c) {
  return { id: c.branchId, branchId: c.branchId, branchCode: c.branchCode, code: c.code, branchName: c.branchName, name: c.branchName, branchType: c.branchType, city: c.city, district: c.district, state: c.state, region: c.region, universityAffiliation: c.universityAffiliation, mainHead: c.mainHead, principal: c.principal, contactEmail: c.email, contactMobile: c.mobile, status: c.status, createdAt: NOW, updatedAt: NOW, createdBy: CB, source: 'sgpc-college-import', demoAccount: false };
}
async function main() {
  const argv = process.argv.slice(2);
  const apply = argv.includes('--apply');
  const dryRun = argv.includes('--dry-run') || !apply;
  console.log(`[SGPC College Seed] ${COLLEGES.length} colleges loaded. Mode: ${dryRun ? 'DRY-RUN' : 'APPLY'}`);
  const byMainHead = {}, byRegion = {};
  for (const c of COLLEGES) {
    byMainHead[c.mainHead] = (byMainHead[c.mainHead] || 0) + 1;
    byRegion[c.region] = (byRegion[c.region] || 0) + 1;
  }
  console.log('[SGPC College Seed] By main head:', JSON.stringify(byMainHead));
  console.log('[SGPC College Seed] By region:', JSON.stringify(byRegion));
  if (dryRun) {
    console.log('[SGPC College Seed] Dry-run complete. Rerun with --apply to write.');
    for (const c of COLLEGES) console.log(`  - ${c.branchName} (${c.branchCode}) | ${c.region} | ${c.mainHead} | ${c.email} | ${c.mobile ?? '(no mobile)'}`);
    return { applied: false, count: COLLEGES.length, colleges: COLLEGES };
  }
  const db = initFirebaseAdmin();
  const results = { created: 0, skipped: 0, errors: [] };
  let batch = db.batch(), batchCount = 0;
  for (const college of COLLEGES) {
    try {
      batch.set(db.collection('users').doc(college.branchId), buildUserProfile(college), { merge: true });
      batch.set(db.collection('branches').doc(college.branchId), buildBranchDoc(college), { merge: true });
      batchCount += 2; results.created += 1;
      if (batchCount >= 400) { await batch.commit(); batch = db.batch(); batchCount = 0; console.log(`[SGPC College Seed] Committed batch (${results.created} colleges so far).`); }
    } catch (err) { results.errors.push({ college: college.branchName, error: err.message }); results.skipped += 1; }
  }
  if (batchCount > 0) await batch.commit();
  try {
    await db.collection('audit_logs').add({ action: 'SGPC_COLLEGES_IMPORTED', resource: 'sgpc-college-registry', resourceId: null, branchId: null, userId: 'sgpc-college-import', success: results.errors.length === 0, timestamp: FieldValue.serverTimestamp(), details: { count: COLLEGES.length, created: results.created, skipped: results.skipped, byMainHead, byRegion, createdBy: CB } });
  } catch (err) { console.warn('[SGPC College Seed] Audit log write failed:', err.message); }
  console.log(JSON.stringify({ applied: true, count: COLLEGES.length, created: results.created, skipped: results.skipped, errors: results.errors }, null, 2));
  if (results.errors.length) process.exitCode = 1;
  return { applied: true, count: COLLEGES.length, created: results.created, skipped: results.skipped, errors: results.errors };
}
main().catch((error) => { console.error('[SGPC college seed failed]', error.message); process.exitCode = 1; });
