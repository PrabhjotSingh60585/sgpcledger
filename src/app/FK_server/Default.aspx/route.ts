import { GET as fkGet, POST as fkPost } from '@/app/api/biometric/realtime-fkweb/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return fkGet(req);
}

export async function POST(req: Request) {
  return fkPost(req);
}
