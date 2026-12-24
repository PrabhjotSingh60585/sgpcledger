/**
 * SGPC Ledger — Multi-Language Registry & ERP Translation Engine
 *
 * Supports English (en), Hindi (hi), Punjabi (pa), Marathi (mr), Gujarati (gu),
 * Bengali (bn), Tamil (ta), and Urdu (ur, RTL) across every portal and module.
 */

import { translateTextToPunjabi } from './punjabi-dictionary';

export type AppLanguage = 'en' | 'pa' | 'hi' | 'mr' | 'gu' | 'bn' | 'ta' | 'ur';

export interface LanguageMeta {
  code: AppLanguage;
  name: string;
  nativeName: string;
  shortLabel: string;
  tabLabel: string;
  badge: string;
  dir: 'ltr' | 'rtl';
  primary?: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  { code: 'en', name: 'English', nativeName: 'English', shortLabel: 'EN', tabLabel: 'EN', badge: 'EN', dir: 'ltr', primary: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', shortLabel: 'HI', tabLabel: 'हिं', badge: 'HI', dir: 'ltr', primary: true },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', shortLabel: 'PA', tabLabel: 'ਪੰ', badge: 'PA', dir: 'ltr', primary: true },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', shortLabel: 'MR', tabLabel: 'मरा', badge: 'MR', dir: 'ltr' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', shortLabel: 'GU', tabLabel: 'ગુ', badge: 'GU', dir: 'ltr' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', shortLabel: 'BN', tabLabel: 'বাং', badge: 'BN', dir: 'ltr' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', shortLabel: 'TA', tabLabel: 'த', badge: 'TA', dir: 'ltr' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', shortLabel: 'UR', tabLabel: 'اردو', badge: 'UR', dir: 'rtl' },
] as const;

export const PRIMARY_LANGUAGE_CODES: readonly AppLanguage[] = ['en', 'hi', 'pa'];

export function getLanguageMeta(code: string | null | undefined): LanguageMeta {
  const normalized = String(code || 'en').trim().toLowerCase();
  return SUPPORTED_LANGUAGES.find((l) => l.code === normalized) || SUPPORTED_LANGUAGES[0];
}

export function isSupportedLanguage(code: string | null | undefined): code is AppLanguage {
  const normalized = String(code || '').trim().toLowerCase();
  return SUPPORTED_LANGUAGES.some((l) => l.code === normalized);
}

const GURMUKHI_DIGITS = ['੦', '੧', '੨', '੩', '੪', '੫', '੬', '੭', '੮', '੯'];
const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
const GUJARATI_DIGITS = ['૦', '૧', '૨', '૩', '૪', '૫', '૬', '૭', '૮', '૯'];
const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const URDU_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toLocalizedDigitsForLanguage(input: string | number, lang: AppLanguage): string {
  const str = String(input);
  const table =
    lang === 'pa'
      ? GURMUKHI_DIGITS
      : lang === 'hi' || lang === 'mr'
        ? DEVANAGARI_DIGITS
        : lang === 'gu'
          ? GUJARATI_DIGITS
          : lang === 'bn'
            ? BENGALI_DIGITS
            : lang === 'ur'
              ? URDU_DIGITS
              : null;
  if (!table) return str;
  return str.replace(/[0-9]/g, (d) => table[Number(d)] || d);
}

// ---------------------------------------------------------------------------
// Core ERP Phrase Dictionaries (sorted longest-first at runtime for safe matching)
// ---------------------------------------------------------------------------

const HINDI_PHRASES: Record<string, string> = {
  // Brand & Top Chrome
  'Central Financial Ledger & Governance Engine': 'केंद्रीय वित्तीय लेज़र और प्रशासन प्रणाली',
  'Financial Accounting Centre': 'वित्तीय लेखांकन केंद्र',
  'Institutional Governance': 'संस्थागत प्रशासन',
  'Human Resources': 'मानव संसाधन',
  'Procurement & Store': 'खरीद और स्टोर',
  'Finance & Accounts': 'वित्त और लेखा',
  'Institutions & Welfare': 'संस्थाएं और कल्याण',
  'System & Security': 'सिस्टम और सुरक्षा',
  'Help Desk & User Manual': 'सहायता डेस्क और उपयोगकर्ता पुस्तिका',
  'Feedback & Grievance': 'प्रतिक्रिया और शिकायत',
  'Search...': 'खोजें...',
  'Search': 'खोजें',

  // Modules & Navigation
  'Dashboard': 'डैशबोर्ड',
  'Overview': 'अवलोकन',
  'Command Centre': 'कमांड सेंटर',
  'Institution Directory': 'संस्था निर्देशिका',
  'Central Approval Inbox': 'केंद्रीय अनुमोदन इनबॉक्स',
  'Approval Inbox': 'अनुमोदन इनबॉक्स',
  'Approvals': 'अनुमोदन',
  'Accounting Integration': 'लेखांकन एकीकरण',
  'Accounts Management': 'खाता प्रबंधन',
  'Accounts': 'खाते',
  'Chart of Accounts': 'खातों की सूची',
  'Tally Integration': 'टैली एकीकरण',
  'Tally Gateway': 'टैली गेटवे',
  'Voucher Management': 'वाउचर प्रबंधन',
  'Journal Vouchers': 'जर्नल वाउचर',
  'Ledgers & Registers': 'लेज़र और रजिस्टर',
  'Day Book': 'रोकड़ / दिन बही',
  'Cash Book': 'रोकड़ बही',
  'Bank Book': 'बैंक बही',
  'Trial Balance': 'तलपट (Trial Balance)',
  'Balance Sheet': 'तुलन पत्र',
  'Bank & Cash': 'बैंक और नकद',
  'Bank Accounts': 'बैंक खाते',
  'Bank Reconciliation': 'बैंक समाधान',
  'Reconciliation': 'मिलान / समाधान',
  'Controls & Audit': 'नियंत्रण और ऑडिट',
  'Financial Periods': 'वित्तीय अवधि',
  'Financial Reports': 'वित्तीय रिपोर्ट',
  'Financial Year': 'वित्तीय वर्ष',
  'Fee Management': 'शुल्क (फ़ीस) प्रबंधन',
  'Fee Collection': 'शुल्क संग्रह',
  'Outstanding Fees': 'बकाया शुल्क',
  'Fee Demand': 'शुल्क मांग',
  'Fee Receipts': 'शुल्क रसीदें',
  'Institution Budget': 'संस्थागत बजट',
  'Budget Management': 'बजट प्रबंधन',
  'Salary Approval': 'वेतन अनुमोदन',
  'Salary Management': 'वेतन प्रबंधन',
  'Salary Desk': 'वेतन डेस्क',
  'Salary Drafts': 'वेतन ड्राफ्ट',
  'Salary Audit': 'वेतन ऑडिट',
  'Disbursement': 'वितरण / भुगतान',
  'Advance Management': 'अग्रिम प्रबंधन',
  'Advance & Recovery': 'अग्रिम और वसूली',
  'Bills & Purchase': 'बिल और खरीद',
  'Purchase Management': 'खरीद प्रबंधन',
  'Inventory Management': 'इन्वेंट्री प्रबंधन',
  'Inventory': 'इन्वेंट्री',
  'Fixed Assets': 'स्थायी संपत्ति',
  'Transport Management': 'परिवहन प्रबंधन',
  'Transport': 'परिवहन',
  'Student Management': 'छात्र प्रबंधन',
  'Students': 'छात्र',
  'Admissions': 'प्रवेश',
  'Academics': 'शैक्षणिक',
  'Academic Reports': 'शैक्षणिक रिपोर्ट',
  'Timetable Studio': 'समय-सारणी स्टूडियो',
  'Timetable': 'समय-सारणी',
  'Examinations': 'परीक्षाएं',
  'Staff Management': 'कर्मचारी प्रबंधन',
  'Staff': 'कर्मचारी',
  'Attendance Desk': 'उपस्थिति डेस्क',
  'Attendance': 'उपस्थिति',
  'Biometric': 'बायोमेट्रिक',
  'Biometric Attendance': 'बायोमेट्रिक उपस्थिति',
  'Live Logs': 'लाइव लॉग',
  'Leave Management': 'अवकाश प्रबंधन',
  'Leaves': 'अवकाश',
  'Grants': 'अनुदान',
  'Expenses': 'व्यय / ख़र्च',
  'Offerings': 'दान / भेंट',
  'Vendors': 'विक्रेता / पार्टियां',
  'Report Center': 'रिपोर्ट केंद्र',
  'Report Centre': 'रिपोर्ट केंद्र',
  'Report Templates': 'रिपोर्ट टेम्पलेट',
  'Reports': 'रिपोर्ट',
  'Users & Access': 'उपयोगकर्ता और पहुंच',
  'User Management': 'उपयोगकर्ता प्रबंधन',
  'Permissions': 'अनुमतियां',
  'Settings': 'सेटिंग्स',
  'Audit Trail': 'ऑडिट ट्रेल',
  'Event Log': 'इवेंट लॉग',
  'Notifications': 'सूचनाएं',
  'Language': 'भाषा',
  'Administration': 'प्रशासन',
  'Core Governance': 'मुख्य प्रशासन',
  'Security & Access Policies': 'सुरक्षा और पहुंच नीतियां',
  'Audit & System Records': 'ऑडिट और सिस्टम रिकॉर्ड',
  'Branches': 'शाखाएं',
  'All Branches': 'सभी शाखाएं',
  'Branch Locked': 'शाखा लॉक',

  // Common Actions & Statuses
  'Save Configuration': 'कॉन्फ़िगरेशन सहेजें',
  'Save Changes': 'परिवर्तन सहेजें',
  'Save': 'सहेजें',
  'Cancel': 'रद्द करें',
  'Confirm': 'पुष्टि करें',
  'Approve': 'स्वीकृत करें',
  'Approved': 'स्वीकृत',
  'Reject': 'अस्वीकार करें',
  'Rejected': 'अस्वीकृत',
  'Pending': 'लंबित',
  'Pending Approval': 'अनुमोदन लंबित',
  'Return for Correction': 'सुधार हेतु वापस',
  'Edit': 'संपादित करें',
  'Delete': 'हटाएं',
  'Close': 'बंद करें',
  'Submit': 'जमा करें',
  'Reset': 'रीसेट करें',
  'Refresh': 'रीफ्रेश करें',
  'Sync Cloud': 'क्लाउड सिंक',
  'Filter': 'फ़िल्टर',
  'Export': 'निर्यात',
  'Import': 'आयात',
  'Print': 'प्रिंट',
  'Download PDF': 'PDF डाउनलोड करें',
  'Download Excel': 'Excel डाउनलोड करें',
  'Print Official Report': 'आधिकारिक रिपोर्ट प्रिंट करें',
  'Clear Cache & Boost': 'कैश साफ़ करें',
  'Terminate Session': 'सत्र समाप्त करें',
  'Sign Out': 'लॉग आउट',
  'Logout': 'लॉग आउट',
  'Sign In': 'लॉग इन',
  'Login': 'लॉग इन',
  'Loading...': 'लोड हो रहा है...',
  'No records found': 'कोई रिकॉर्ड नहीं मिला',
  'Present': 'उपस्थित',
  'Absent': 'अनुपस्थित',
  'Late': 'विलंब',
  'Half Day': 'आधा दिन',
  'Total': 'कुल',
  'Balance': 'शेष राशि',
  'Amount': 'राशि',
  'Date': 'तिथि',
  'Status': 'स्थिति',
  'Action': 'कार्रवाई',
  'Actions': 'कार्रवाइयां',
  'Name': 'नाम',
  'Description': 'विवरण',
  'Remarks': 'टिप्पणी',
  'Department': 'विभाग',
  'Designation': 'पदनाम',
  'Branch': 'शाखा',
  'Institution': 'संस्था',
  'Principal': 'प्रधानाचार्य',
  'Administrator': 'प्रशासक',
  'Super Administrator': 'मुख्य प्रशासक',
  'Central Administrator': 'केंद्रीय प्रशासक',
  'Staff Member': 'कर्मचारी सदस्य',
  'Secretary Education Portal': 'सचिव शिक्षा पोर्टल',
  'Institution Portal Login': 'संस्था पोर्टल लॉगिन',
  'Student Portal': 'छात्र पोर्टल',
  'Staff Portal': 'कर्मचारी पोर्टल',
  'Admin Portal': 'एडमिन पोर्टल',
  'Theme': 'थीम',
  'Standard Light': 'मानक लाइट',
  'Dark Audit': 'डार्क ऑडिट',
  'System Auto': 'सिस्टम ऑटो',
};

const OTHER_LANGUAGE_PHRASES: Record<Exclude<AppLanguage, 'en' | 'pa' | 'hi'>, Record<string, string>> = {
  mr: {
    'Dashboard': 'डॅशबोर्ड',
    'Overview': 'आढावा',
    'Accounts': 'खाती',
    'Chart of Accounts': 'खात्यांची यादी',
    'Fee Management': 'शुल्क व्यवस्थापन',
    'Salary Management': 'पगार व्यवस्थापन',
    'Salary Approval': 'पगार मंजुरी',
    'Institution Budget': 'संस्था अर्थसंकल्प',
    'Attendance': 'उपस्थिती',
    'Leave Management': 'रजा व्यवस्थापन',
    'Staff Management': 'कर्मचारी व्यवस्थापन',
    'Student Management': 'विद्यार्थी व्यवस्थापन',
    'Inventory': 'इन्व्हेंटरी',
    'Purchase Management': 'खरेदी व्यवस्थापन',
    'Transport Management': 'वाहतूक व्यवस्थापन',
    'Reports': 'अहवाल',
    'Settings': 'सेटिंग्ज',
    'Language': 'भाषा',
    'Approvals': 'मंजुरी',
    'Pending': 'प्रलंबित',
    'Approved': 'मंजूर',
    'Rejected': 'नाकारले',
    'Save': 'जतन करा',
    'Cancel': 'रद्द करा',
    'Search...': 'शोधा...',
    'Search': 'शोधा',
    'Filter': 'फिल्टर',
    'Export': 'निर्यात',
    'Print': 'प्रिंट',
    'Total': 'एकूण',
    'Balance': 'शिल्लक',
    'Amount': 'रक्कम',
    'Date': 'तारीख',
    'Status': 'स्थिती',
    'Logout': 'लॉग आउट',
    'Login': 'लॉग इन',
    'All Branches': 'सर्व शाखा',
    'Branch': 'शाखा',
    'Institution': 'संस्था',
    'Financial Year': 'आर्थिक वर्ष',
  },
  gu: {
    'Dashboard': 'ડેશબોર્ડ',
    'Overview': 'ઝાંખી',
    'Accounts': 'ખાતાઓ',
    'Chart of Accounts': 'ખાતાઓની યાદી',
    'Fee Management': 'ફી વ્યવસ્થાપન',
    'Salary Management': 'પગાર વ્યવસ્થાપન',
    'Salary Approval': 'પગાર મંજૂરી',
    'Institution Budget': 'સંસ્થા બજેટ',
    'Attendance': 'હાજરી',
    'Leave Management': 'રજા વ્યવસ્થાપન',
    'Staff Management': 'સ્ટાફ વ્યવસ્થાપન',
    'Student Management': 'વિદ્યાર્થી વ્યવસ્થાપન',
    'Inventory': 'ઇન્વેન્ટરી',
    'Purchase Management': 'ખરીદી વ્યવસ્થાપન',
    'Transport Management': 'પરિવહન વ્યવસ્થાપન',
    'Reports': 'અહેવાલો',
    'Settings': 'સેટિંગ્સ',
    'Language': 'ભાષા',
    'Approvals': 'મંજૂરીઓ',
    'Pending': 'બાકી',
    'Approved': 'મંજૂર',
    'Rejected': 'નામંજૂર',
    'Save': 'સાચવો',
    'Cancel': 'રદ કરો',
    'Search...': 'શોધો...',
    'Search': 'શોધો',
    'Filter': 'ફિલ્ટર',
    'Export': 'નિકાસ',
    'Print': 'પ્રિન્ટ',
    'Total': 'કુલ',
    'Balance': 'બાકી રકમ',
    'Amount': 'રકમ',
    'Date': 'તારીખ',
    'Status': 'સ્થિતિ',
    'Logout': 'લોગ આઉટ',
    'Login': 'લોગ ઇન',
    'All Branches': 'બધી શાખાઓ',
    'Branch': 'શાખા',
    'Institution': 'સંસ્થા',
    'Financial Year': 'નાણાકીય વર્ષ',
  },
  bn: {
    'Dashboard': 'ড্যাশবোর্ড',
    'Overview': 'সংক্ষিপ্ত বিবরণ',
    'Accounts': 'হিসাব',
    'Chart of Accounts': 'হিসাবের তালিকা',
    'Fee Management': 'ফি ব্যবস্থাপনা',
    'Salary Management': 'বেতন ব্যবস্থাপনা',
    'Salary Approval': 'বেতন অনুমোদন',
    'Institution Budget': 'প্রতিষ্ঠান বাজেট',
    'Attendance': 'উপস্থিতি',
    'Leave Management': 'ছুটি ব্যবস্থাপনা',
    'Staff Management': 'কর্মী ব্যবস্থাপনা',
    'Student Management': 'ছাত্র ব্যবস্থাপনা',
    'Inventory': 'ইনভেন্টরি',
    'Purchase Management': 'ক্রয় ব্যবস্থাপনা',
    'Transport Management': 'পরিবহন ব্যবস্থাপনা',
    'Reports': 'প্রতিবেদন',
    'Settings': 'সেটিংস',
    'Language': 'ভাষা',
    'Approvals': 'অনুমোদন',
    'Pending': 'মুলতুবি',
    'Approved': 'অনুমোদিত',
    'Rejected': 'প্রত্যাখ্যাত',
    'Save': 'সংরক্ষণ করুন',
    'Cancel': 'বাতিল করুন',
    'Search...': 'খুঁজুন...',
    'Search': 'খুঁজুন',
    'Filter': 'ফিল্টার',
    'Export': 'রপ্তানি',
    'Print': 'প্রিন্ট',
    'Total': 'মোট',
    'Balance': 'অবশিষ্ট',
    'Amount': 'পরিমাণ',
    'Date': 'তারিখ',
    'Status': 'অবস্থা',
    'Logout': 'লগ আউট',
    'Login': 'লগ ইন',
    'All Branches': 'সব শাখা',
    'Branch': 'শাখা',
    'Institution': 'প্রতিষ্ঠান',
    'Financial Year': 'অর্থবছর',
  },
  ta: {
    'Dashboard': 'டாஷ்போர்டு',
    'Overview': 'மேலோட்டம்',
    'Accounts': 'கணக்குகள்',
    'Chart of Accounts': 'கணக்குப் பட்டியல்',
    'Fee Management': 'கட்டண மேலாண்மை',
    'Salary Management': 'சம்பள மேலாண்மை',
    'Salary Approval': 'சம்பள ஒப்புதல்',
    'Institution Budget': 'நிறுவன பட்ஜெட்',
    'Attendance': 'வருகைப்பதிவு',
    'Leave Management': 'விடுப்பு மேலாண்மை',
    'Staff Management': 'ஊழியர் மேலாண்மை',
    'Student Management': 'மாணவர் மேலாண்மை',
    'Inventory': 'சரக்கு',
    'Purchase Management': 'கொள்முதல் மேலாண்மை',
    'Transport Management': 'போக்குவரத்து மேலாண்மை',
    'Reports': 'அறிக்கைகள்',
    'Settings': 'அமைப்புகள்',
    'Language': 'மொழி',
    'Approvals': 'ஒப்புதல்கள்',
    'Pending': 'நிலுவையில்',
    'Approved': 'ஒப்புதல் அளிக்கப்பட்டது',
    'Rejected': 'நிராகரிக்கப்பட்டது',
    'Save': 'சேமி',
    'Cancel': 'ரத்து செய்',
    'Search...': 'தேடு...',
    'Search': 'தேடு',
    'Filter': 'வடிகட்டி',
    'Export': 'ஏற்றுமதி',
    'Print': 'அச்சிடு',
    'Total': 'மொத்தம்',
    'Balance': 'மீதி',
    'Amount': 'தொகை',
    'Date': 'தேதி',
    'Status': 'நிலை',
    'Logout': 'வெளியேறு',
    'Login': 'உள்நுழை',
    'All Branches': 'அனைத்து கிளைகள்',
    'Branch': 'கிளை',
    'Institution': 'நிறுவனம்',
    'Financial Year': 'நிதி ஆண்டு',
  },
  ur: {
    'Dashboard': 'ڈیش بورڈ',
    'Overview': 'جائزہ',
    'Accounts': 'کھاتے',
    'Chart of Accounts': 'کھاتوں کی فہرست',
    'Fee Management': 'فیس کا انتظام',
    'Salary Management': 'تنخواہ کا انتظام',
    'Salary Approval': 'تنخواہ کی منظوری',
    'Institution Budget': 'ادارہ جاتی بجٹ',
    'Attendance': 'حاضری',
    'Leave Management': 'چھٹی کا انتظام',
    'Staff Management': 'عملے کا انتظام',
    'Student Management': 'طلبہ کا انتظام',
    'Inventory': 'اسٹاک',
    'Purchase Management': 'خریداری کا انتظام',
    'Transport Management': 'ٹرانسپورٹ کا انتظام',
    'Reports': 'رپورٹس',
    'Settings': 'ترتیبات',
    'Language': 'زبان',
    'Approvals': 'منظوریاں',
    'Pending': 'زیر التواء',
    'Approved': 'منظور شدہ',
    'Rejected': 'مسترد',
    'Save': 'محفوظ کریں',
    'Cancel': 'منسوخ کریں',
    'Search...': 'تلاش کریں...',
    'Search': 'تلاش',
    'Filter': 'فلٹر',
    'Export': 'برآمد',
    'Print': 'پرنٹ',
    'Total': 'کل',
    'Balance': 'بقیہ',
    'Amount': 'رقم',
    'Date': 'تاریخ',
    'Status': 'حالت',
    'Logout': 'لاگ آؤٹ',
    'Login': 'لاگ ان',
    'All Branches': 'تمام شاخیں',
    'Branch': 'شاخ',
    'Institution': 'ادارہ',
    'Financial Year': 'مالی سال',
  },
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const COMPILED_CACHE = new Map<string, { exact: Map<string, string>; regexes: Array<[RegExp, string]> }>();

function getCompiled(lang: Exclude<AppLanguage, 'en' | 'pa'>) {
  const hit = COMPILED_CACHE.get(lang);
  if (hit) return hit;

  const dict = lang === 'hi' ? HINDI_PHRASES : OTHER_LANGUAGE_PHRASES[lang];
  const exact = new Map<string, string>();
  const keys = Object.keys(dict).sort((a, b) => b.length - a.length);
  const regexes: Array<[RegExp, string]> = [];

  for (const key of keys) {
    const val = dict[key];
    exact.set(key.trim().toLowerCase(), val);
    // Word-boundary replacement only for short ASCII labels to prevent corrupting longer words.
    if (key.length >= 4 && /^[a-zA-Z0-9\s&/.()-]+$/.test(key)) {
      regexes.push([new RegExp(`\\b${escapeRegExp(key)}\\b`, 'i'), val]);
    }
  }
  const compiled = { exact, regexes };
  COMPILED_CACHE.set(lang, compiled);
  return compiled;
}

/**
 * Translates an arbitrary UI string into the selected target language while
 * keeping numbers, currency symbols, codes, and unknown identifiers intact.
 */
export function translateText(input: string, lang: AppLanguage): string {
  if (!input || lang === 'en') return input;
  if (lang === 'pa') return translateTextToPunjabi(input);

  const trimmed = input.trim();
  if (!trimmed || trimmed.length < 2) return input;
  if (/^[\d\s,.\-+/₹$%():#@!]+$/.test(trimmed)) return input;

  const { exact, regexes } = getCompiled(lang);
  const exactMatch = exact.get(trimmed.toLowerCase());
  if (exactMatch) {
    return input.replace(trimmed, exactMatch);
  }

  let output = input;
  for (const [pattern, replacement] of regexes) {
    if (pattern.test(output)) {
      output = output.replace(pattern, replacement);
      // Avoid cascading replacements on already translated phrases.
      if (output !== input && output.length <= input.length * 3) {
        return output;
      }
    }
  }
  return output;
}
