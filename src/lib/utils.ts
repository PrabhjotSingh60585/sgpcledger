import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { format, parseISO, isValid } from 'date-fns'
import type { Employee } from '@/lib/types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Formats an employee's contract type with expiry date (e.g. "CONTRACT UPTO 31-03-25" or "REGULAR").
 */
export const getExpiryLabel = (emp?: Partial<Employee> | null, formatStr: string = 'dd-MM-yy'): string => {
  if (!emp) return 'REGULAR';
  const contract = emp.contractType || 'Regular';
  if (contract === 'Regular' || contract === 'Bill Mukta') return contract.toUpperCase();
  const rawDate = emp.contractEndDate || emp.endOfContractDate;
  if (!rawDate) return contract.toUpperCase();
  try {
    let parsedDate = parseISO(rawDate);
    if (!isValid(parsedDate)) {
      parsedDate = new Date(rawDate);
    }
    if (isValid(parsedDate)) {
      const dateStr = format(parsedDate, formatStr);
      return `${contract.toUpperCase()} UPTO ${dateStr}`;
    }
  } catch (e) {}
  return contract.toUpperCase();
};

/**
 * Checks if a document URL or file type represents a PDF.
 */
export const isPdf = (url?: string, fileName?: string, fileType?: string) => {
  const lowerUrl = url?.toLowerCase() || '';
  const lowerFileName = fileName?.toLowerCase() || '';
  const lowerFileType = fileType?.toLowerCase() || '';

  if (lowerFileType.includes('pdf')) return true;
  if (lowerUrl.includes('pdf') || lowerUrl.startsWith('data:application/pdf')) return true;
  if (lowerFileName.endsWith('.pdf') || lowerFileName.includes('pdf')) return true;
  
  return false;
};

/**
 * Opens a document in a new tab. 
 * Handles data URIs by converting them to Blobs to bypass browser security restrictions.
 */
export function openDocument(dataUrl: string, fileType?: string) {
  if (!dataUrl) return;

  if (dataUrl.startsWith('data:')) {
    try {
      const parts = dataUrl.split(',');
      if (parts.length < 2) return;
      
      const header = parts[0];
      const b64Data = parts[1];
      const mimeMatch = header.match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : (fileType || 'application/octet-stream');
      
      const byteCharacters = atob(b64Data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      
      window.open(blobUrl, '_blank');
    } catch (e) {
      console.error("Failed to open data URI as Blob", e);
      // Fallback
      const win = window.open();
      if (win) {
        win.document.write(
          `<iframe src="${dataUrl}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`
        );
      }
    }
  } else {
    window.open(dataUrl, '_blank');
  }
}

