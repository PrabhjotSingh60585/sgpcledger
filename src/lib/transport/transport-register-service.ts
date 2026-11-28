/**
 * SGPC Ledger – Transport 3.0: Complete 13-Register Transport Register Centre
 *
 * All 13 registers share authoritative journey, allocation, fuel, maintenance,
 * document, and Fee Hub records so staff never enter the same data twice.
 */

export type TransportRegisterId =
  | 'vehicle_logbook'
  | 'daily_trip'
  | 'student_transport'
  | 'driver_duty'
  | 'fuel'
  | 'maintenance'
  | 'tyre'
  | 'private_van'
  | 'vehicle_inspection'
  | 'accident_breakdown'
  | 'vehicle_document'
  | 'transport_fee'
  | 'vehicle_movement';

export interface TransportRegisterDefinition {
  id: TransportRegisterId;
  number: number;
  title: string;
  punjabiTitle: string;
  description: string;
}

export const TRANSPORT_13_REGISTERS: TransportRegisterDefinition[] = [
  {
    id: 'vehicle_logbook',
    number: 1,
    title: 'Vehicle Logbook',
    punjabiTitle: 'ਵਾਹਨ ਲਾਗ ਬੁੱਕ',
    description: 'Complete chronological vehicle journey history.',
  },
  {
    id: 'daily_trip',
    number: 2,
    title: 'Daily Trip Register',
    punjabiTitle: 'ਰੋਜ਼ਾਨਾ ਟਰਿੱਪ ਰਜਿਸਟਰ',
    description: 'Scheduled and completed morning and afternoon trips.',
  },
  {
    id: 'student_transport',
    number: 3,
    title: 'Student Transport Register',
    punjabiTitle: 'ਵਿਦਿਆਰਥੀ ਆਵਾਜਾਈ ਰਜਿਸਟਰ',
    description: 'Student allocations, boarding and transport attendance.',
  },
  {
    id: 'driver_duty',
    number: 4,
    title: 'Driver Duty Register',
    punjabiTitle: 'ਡਰਾਈਵਰ ਡਿਊਟੀ ਰਜਿਸਟਰ',
    description: 'Driver and attendant duty assignments.',
  },
  {
    id: 'fuel',
    number: 5,
    title: 'Fuel Register',
    punjabiTitle: 'ਬਾਲਣ ਰਜਿਸਟਰ',
    description: 'Fuel purchases, consumption and verified expenditure.',
  },
  {
    id: 'maintenance',
    number: 6,
    title: 'Maintenance Register',
    punjabiTitle: 'ਵਾਹਨ ਮੁਰੰਮਤ ਰਜਿਸਟਰ',
    description: 'Maintenance requests, repairs, servicing and costs.',
  },
  {
    id: 'tyre',
    number: 7,
    title: 'Tyre Register',
    punjabiTitle: 'ਟਾਇਰ ਰਜਿਸਟਰ',
    description: 'Tyre purchases, installation, replacement and usage.',
  },
  {
    id: 'private_van',
    number: 8,
    title: 'Private Van Register',
    punjabiTitle: 'ਪ੍ਰਾਈਵੇਟ ਵੈਨ ਰਜਿਸਟਰ',
    description: 'Contractor vehicles, agreements, bills and payments.',
  },
  {
    id: 'vehicle_inspection',
    number: 9,
    title: 'Vehicle Inspection Register',
    punjabiTitle: 'ਵਾਹਨ ਨਿਰੀਖਣ ਰਜਿਸਟਰ',
    description: 'Daily and periodic safety inspections.',
  },
  {
    id: 'accident_breakdown',
    number: 10,
    title: 'Accident & Breakdown Register',
    punjabiTitle: 'ਦੁਰਘਟਨਾ ਅਤੇ ਖ਼ਰਾਬੀ ਰਜਿਸਟਰ',
    description: 'Incidents, recovery actions and supporting evidence.',
  },
  {
    id: 'vehicle_document',
    number: 11,
    title: 'Vehicle Document Register',
    punjabiTitle: 'ਵਾਹਨ ਦਸਤਾਵੇਜ਼ ਰਜਿਸਟਰ',
    description: 'Registration, insurance, fitness, permits and expiry dates.',
  },
  {
    id: 'transport_fee',
    number: 12,
    title: 'Transport Fee Register',
    punjabiTitle: 'ਆਵਾਜਾਈ ਫ਼ੀਸ ਰਜਿਸਟਰ',
    description: 'Student-wise transport demand, receipts and outstanding fees.',
  },
  {
    id: 'vehicle_movement',
    number: 13,
    title: 'Vehicle Movement Register',
    punjabiTitle: 'ਵਾਹਨ ਆਉਣ-ਜਾਣ ਰਜਿਸਟਰ',
    description: 'Gate departure, return and institutional vehicle movement.',
  },
];
