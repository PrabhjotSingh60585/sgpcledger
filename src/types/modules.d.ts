declare module 'lucide-react';

declare module 'date-fns' {
  export const format: (date: any, formatStr?: any, options?: any) => string;
  export const parseISO: (argument: any, options?: any) => Date;
  export const parse: (dateString: any, formatString?: any, referenceDate?: any, options?: any) => Date;
  export const isValid: (date: any) => boolean;
  export const differenceInCalendarDays: (dateLeft: any, dateRight: any) => number;
  export const differenceInYears: (dateLeft: any, dateRight: any) => number;
  export const differenceInDays: (dateLeft: any, dateRight: any) => number;
  export const differenceInMonths: (dateLeft: any, dateRight: any) => number;
  export const isToday: (date: any) => boolean;
  export const isTomorrow: (date: any) => boolean;
  export const isYesterday: (date: any) => boolean;
  export const addDays: (date: any, amount: any) => Date;
  export const addMonths: (date: any, amount: any) => Date;
  export const subDays: (date: any, amount: any) => Date;
  export const subMonths: (date: any, amount: any) => Date;
  export const getDaysInMonth: (date: any) => number;
  export const startOfDay: (date: any) => Date;
  export const endOfDay: (date: any) => Date;
  export const startOfMonth: (date: any) => Date;
  export const endOfMonth: (date: any) => Date;
  export const startOfWeek: (date: any, options?: any) => Date;
  export const endOfWeek: (date: any, options?: any) => Date;
  export const startOfYear: (date: any) => Date;
  export const endOfYear: (date: any) => Date;
  export const startOfQuarter: (date: any) => Date;
  export const endOfQuarter: (date: any) => Date;
  export const isAfter: (date: any, dateToCompare: any) => boolean;
  export const isBefore: (date: any, dateToCompare: any) => boolean;
  export const isSameDay: (dateLeft: any, dateRight: any) => boolean;
  export const isSameMonth: (dateLeft: any, dateRight: any) => boolean;
  export const toDate: (argument: any) => Date;
  export const getDate: (date: any) => number;
  export const getMonth: (date: any) => number;
  export const getYear: (date: any) => number;
  export const getDay: (date: any) => number;
  export const isSunday: (date: any) => boolean;
  export const isWithinInterval: (date: any, interval: any) => boolean;
  export const eachDayOfInterval: (interval: any) => Date[];
  export const formatDistanceToNow: (date: any, options?: any) => string;
  export const min: (...dates: any[]) => Date;
  export const max: (...dates: any[]) => Date;
  export const setDate: (date: any, dayOfMonth: any) => Date;
  export const setMonth: (date: any, month: any) => Date;
  export const setYear: (date: any, year: any) => Date;
}

