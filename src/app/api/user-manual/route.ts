import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const candidatePaths = [
      path.join(process.cwd(), 'public', 'SGPC_Ledger_Enterprise_User_Manual.pdf'),
      path.join(process.cwd(), 'docs', 'user-manual', 'SGPC_Ledger_Enterprise_User_Manual.pdf'),
    ];

    let foundPath: string | null = null;
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        foundPath = p;
        break;
      }
    }

    if (!foundPath) {
      return new NextResponse('User manual file not found on server.', { status: 404 });
    }

    const fileBuffer = fs.readFileSync(foundPath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="SGPC_Ledger_Enterprise_User_Manual.pdf"',
        'Content-Length': fileBuffer.length.toString(),
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error: unknown) {
    console.error('Error serving user manual download:', error);
    return new NextResponse('Failed to download manual', { status: 500 });
  }
}
