import * as XLSX from 'xlsx';
import pako from 'pako';

export interface ExtractedBankDetails {
  success: boolean;
  bankName: string;
  accountNumber: string;
  maskedAccountNumber: string;
  ifscCode: string;
  payeeName: string;
  upiId: string;
  branchName?: string;
  openingBalance?: number | null;
  closingBalance?: number | null;
  statementDate?: string | null;
  rawPreview?: string;
  error?: string;
}

const BANK_PATTERNS: [RegExp, string][] = [
  [/punjab\s*(&|and)\s*sind\s*bank|psb\b/i, 'Punjab & Sind Bank'],
  [/punjab\s*national\s*bank|pnb\b/i, 'Punjab National Bank'],
  [/state\s*bank\s*of\s*india|sbi\b/i, 'State Bank of India'],
  [/hdfc\s*bank|hdfc\b/i, 'HDFC Bank'],
  [/icici\s*bank|icici\b/i, 'ICICI Bank'],
  [/axis\s*bank|axis\b/i, 'Axis Bank'],
  [/bank\s*of\s*baroda|bob\b/i, 'Bank of Baroda'],
  [/canara\s*bank/i, 'Canara Bank'],
  [/union\s*bank\s*of\s*india|union\s*bank/i, 'Union Bank of India'],
  [/kotak\s*mahindra|kotak/i, 'Kotak Mahindra Bank'],
  [/indusind\s*bank/i, 'IndusInd Bank'],
  [/idbi\s*bank/i, 'IDBI Bank'],
  [/indian\s*bank/i, 'Indian Bank'],
  [/central\s*bank\s*of\s*india/i, 'Central Bank of India'],
  [/bank\s*of\s*india|boi\b/i, 'Bank of India'],
  [/yes\s*bank/i, 'Yes Bank'],
  [/federal\s*bank/i, 'Federal Bank'],
  [/uco\s*bank/i, 'UCO Bank'],
];

const IFSC_BANK_MAP: Record<string, string> = {
  PSIB: 'Punjab & Sind Bank',
  PUNB: 'Punjab National Bank',
  SBIN: 'State Bank of India',
  HDFC: 'HDFC Bank',
  ICIC: 'ICICI Bank',
  UTIB: 'Axis Bank',
  BARB: 'Bank of Baroda',
  CNRB: 'Canara Bank',
  UBIN: 'Union Bank of India',
  KKBK: 'Kotak Mahindra Bank',
  INDB: 'IndusInd Bank',
  IBKL: 'IDBI Bank',
  IDIB: 'Indian Bank',
  CBIN: 'Central Bank of India',
  BKID: 'Bank of India',
  YESB: 'Yes Bank',
  FDRL: 'Federal Bank',
  UCBA: 'UCO Bank',
};

/**
 * Extracts plain text chunks from PDF ArrayBuffer or Uint8Array.
 * Handles uncompressed streams, inflated FlateDecode streams, and string tokens.
 */
export function extractTextFromPdfBuffer(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const textDecoder = new TextDecoder('latin1');
  const rawString = textDecoder.decode(bytes);

  const collectedChunks: string[] = [];

  // 1. Direct text in parenthesized strings (...) or hexadecimal <...>
  const stringLiteralRegex = /\((?:\\\(|\\\)|[^()])*\)/g;
  let match: RegExpExecArray | null;
  while ((match = stringLiteralRegex.exec(rawString)) !== null) {
    const rawContent = match[0].slice(1, -1);
    if (rawContent.length > 1) {
      collectedChunks.push(rawContent.replace(/\\([()\\])/g, '$1'));
    }
  }

  // 2. Scan for Flate streams and inflate them using pako
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let streamMatch: RegExpExecArray | null;
  while ((streamMatch = streamRegex.exec(rawString)) !== null) {
    const streamStart = streamMatch.index + streamMatch[0].indexOf('stream') + 6;
    // Normalize line break
    const offset = rawString[streamStart] === '\r' ? (rawString[streamStart + 1] === '\n' ? 2 : 1) : (rawString[streamStart] === '\n' ? 1 : 0);
    const startByte = streamStart + offset;
    const endByte = streamMatch.index + streamMatch[0].lastIndexOf('endstream');
    if (endByte > startByte && endByte - startByte < 5000000) {
      const slice = bytes.subarray(startByte, endByte);
      try {
        const decompressed = pako.inflate(slice);
        const decompressedText = new TextDecoder('utf-8').decode(decompressed);
        collectedChunks.push(decompressedText);
      } catch {
        // Not a zlib stream or raw text stream
      }
    }
  }

  return collectedChunks.join('\n');
}

/**
 * Parses raw text, tabular rows, or file contents into verified bank account metadata.
 */
export function parseBankStatementText(rawText: string, fileName?: string): ExtractedBankDetails {
  let detectedBank = '';
  let detectedAccountNo = '';
  let detectedHolder = '';
  let detectedIfsc = '';
  let detectedUpi = '';
  let detectedBranch = '';
  let closingBalance: number | null = null;
  const openingBalance: number | null = null;
  let statementDate: string | null = null;

  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

  // 1. Detect IFSC code (Very high confidence anchor)
  const ifscMatch = rawText.match(/\b([A-Z]{4}0[A-Z0-9]{6})\b/i);
  if (ifscMatch) {
    detectedIfsc = ifscMatch[1].toUpperCase();
    const prefix = detectedIfsc.slice(0, 4);
    if (IFSC_BANK_MAP[prefix]) {
      detectedBank = IFSC_BANK_MAP[prefix];
    }
  }

  // 2. Detect Bank Name from text if not resolved by IFSC
  if (!detectedBank) {
    for (const [regex, name] of BANK_PATTERNS) {
      if (regex.test(rawText)) {
        detectedBank = name;
        break;
      }
    }
  }

  // Fallback to filename if text didn't match bank
  if (!detectedBank && fileName) {
    for (const [regex, name] of BANK_PATTERNS) {
      if (regex.test(fileName)) {
        detectedBank = name;
        break;
      }
    }
  }

  // 3. Detect Account Number
  // Look for label-prefixed account number
  const acctPatterns = [
    /(?:account\s*(?:no|number|num|#)?|a\/c\s*(?:no|number|num|#)?|acc\s*no\.?|acct\s*no\.?|account)\s*[:.\-]?\s*([0-9]{9,18})\b/i,
    /(?:a\/c|account)[\s/]*([0-9]{9,18})\b/i,
    /\b([0-9]{11,18})\b/, // Standalone institutional account number string
  ];

  for (const pat of acctPatterns) {
    const m = rawText.match(pat);
    if (m && m[1]) {
      const candidate = m[1].trim();
      // Ensure it's not a phone number, pin code, or timestamp
      if (!/^(?:19|20)\d{2}/.test(candidate) && !/^(?:91)?[6-9]\d{9}$/.test(candidate)) {
        detectedAccountNo = candidate;
        break;
      }
    }
  }

  // 4. Detect UPI ID / VPA
  const upiMatch = rawText.match(/\b([a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64})\b/i);
  if (upiMatch && !/^[^\s@]+@(?:gmail|yahoo|outlook|hotmail)\.com$/i.test(upiMatch[1])) {
    detectedUpi = upiMatch[1].trim();
  }

  // 5. Detect Account Holder / School Name
  const holderPatterns = [
    /(?:account\s*holder(?:\s*name)?|customer\s*name|name\s*of\s*account|a\/c\s*(?:holder|name)|holder\s*name|client\s*name|name)\s*[:.\-]\s*([^\r\n|:;]{3,70})/i,
    /(?:m\/s\.?|messrs\.?)\s+([^\r\n|:;]{3,70})/i,
  ];

  for (const pat of holderPatterns) {
    const m = rawText.match(pat);
    if (m && m[1]) {
      const candidate = m[1].replace(/[\r\n].*$/, '').trim();
      const isHeaderNoise = /^(?:balance|statement|account\s*number|acct\s*no|date|ifsc|cheque|branch)$/i.test(candidate);
      if (candidate.length > 3 && !isHeaderNoise) {
        detectedHolder = candidate;
        break;
      }
    }
  }

  // Also check if school keyword exists in lines
  if (!detectedHolder) {
    for (const line of lines.slice(0, 30)) {
      if (/khalsa|school|public\s*school|academy|college|gurdwara|sgpc|educational\s*trust|society/i.test(line)) {
        detectedHolder = line.replace(/^(?:account\s*holder(?:\s*name)?|customer(?:\s*name)?|name|client)\s*[:.\-]\s*/i, '').replace(/[|:;]/g, ' ').replace(/\s+/g, ' ').trim();
        break;
      }
    }
  }

  // 6. Detect Branch Name
  const branchMatch = rawText.match(/(?:branch\s*(?:name)?|sol\s*name)\s*[:.\-]?\s*([^\r\n|:;]{3,50})/i);
  if (branchMatch && branchMatch[1]) {
    const bCand = branchMatch[1].replace(/[\r\n].*$/, '').trim();
    if (bCand && !/statement|account|balance/i.test(bCand)) {
      detectedBranch = bCand;
    }
  }

  // 7. Detect Closing Balance
  const balMatch = rawText.match(/(?:closing\s*balance|clear\s*balance|available\s*balance|balance)\s*[:.\-]?\s*(?:(?:rs|inr|₹)\.?\s*)?([0-9,]+(?:\.[0-9]{2})?)\s*(cr|dr)?/i);
  if (balMatch && balMatch[1]) {
    const cleanNum = Number(balMatch[1].replace(/,/g, ''));
    if (Number.isFinite(cleanNum)) {
      closingBalance = cleanNum;
    }
  }

  // 8. Detect Statement Date
  const dateMatch = rawText.match(/(?:date|statement\s*as\s*on|as\s*at)\s*[:.\-]?\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})/i);
  if (dateMatch && dateMatch[1]) {
    statementDate = dateMatch[1];
  }

  const maskedAccountNumber = detectedAccountNo
    ? `${'•'.repeat(Math.max(0, detectedAccountNo.length - 4))}${detectedAccountNo.slice(-4)}`
    : '';

  return {
    success: Boolean(detectedAccountNo || detectedIfsc || detectedBank),
    bankName: detectedBank || (detectedIfsc ? IFSC_BANK_MAP[detectedIfsc.slice(0, 4)] || '' : ''),
    accountNumber: detectedAccountNo,
    maskedAccountNumber,
    ifscCode: detectedIfsc,
    payeeName: detectedHolder,
    upiId: detectedUpi,
    branchName: detectedBranch,
    openingBalance,
    closingBalance,
    statementDate,
    rawPreview: lines.slice(0, 15).join('\n'),
  };
}

/**
 * High-level parser that takes a File object (.pdf, .xlsx, .xls, .csv, .txt)
 * and returns structured bank account confirmation details.
 */
export async function parseBankStatementFile(file: File): Promise<ExtractedBankDetails> {
  const fileName = file.name || '';
  const ext = fileName.toLowerCase().split('.').pop() || '';

  try {
    if (ext === 'pdf') {
      const buffer = await file.arrayBuffer();
      const extractedText = extractTextFromPdfBuffer(buffer);
      return parseBankStatementText(extractedText, fileName);
    }

    if (['xlsx', 'xls', 'csv'].includes(ext)) {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      const sheetTexts: string[] = [];

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const rawRows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        for (const row of rawRows) {
          if (Array.isArray(row)) {
            sheetTexts.push(row.map(c => String(c ?? '').trim()).join(' | '));
          }
        }
      }

      return parseBankStatementText(sheetTexts.join('\n'), fileName);
    }

    // Default: TXT or plain text
    const text = await file.text();
    return parseBankStatementText(text, fileName);
  } catch (error: unknown) {
    return {
      success: false,
      bankName: '',
      accountNumber: '',
      maskedAccountNumber: '',
      ifscCode: '',
      payeeName: '',
      upiId: '',
      error: (error instanceof Error ? error.message : String(error)) || 'Failed to parse bank statement file.',
    };
  }
}
