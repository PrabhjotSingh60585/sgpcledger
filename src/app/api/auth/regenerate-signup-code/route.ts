import { POST as handler } from '@/app/api/auth/staff-signup-codes/regenerate/route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = handler;
