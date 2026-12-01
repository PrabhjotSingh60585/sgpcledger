import { format, isValid, parseISO } from 'date-fns';
import type { Employee } from '@/lib/types';

export function getEmployeeServiceEndDate(employee?: Pick<Employee, 'contractEndDate' | 'endOfContractDate'> | null): string {
  const rawDate = String(employee?.contractEndDate || employee?.endOfContractDate || '').trim();
  if (!rawDate) return '';

  const parsedDate = parseISO(rawDate);
  return isValid(parsedDate) ? format(parsedDate, 'dd-MM-yyyy') : rawDate.slice(0, 10);
}
