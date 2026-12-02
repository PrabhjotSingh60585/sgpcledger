import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { CURRENT_APP_VERSION } from '@/lib/desktop-release-manifest';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const defaultMsi = `SGPC-Ledger-${CURRENT_APP_VERSION}-x64.msi`;
    const requested = req.nextUrl.searchParams.get('file') || defaultMsi;
    const cleanName = path.basename(requested);

    // Strictly serve only native .msi installer files or checksum manifests (never EXE installers)
    const isAllowed = /^SGPC-Ledger-\d+\.\d+\.\d+-x64\.msi$/i.test(cleanName) || cleanName === 'update-manifest.json' || cleanName === 'SHA256SUMS.txt';
    if (!isAllowed) {
      return NextResponse.json({ error: 'Only verified native MSI artifacts may be downloaded.' }, { status: 400 });
    }

    const candidates = [
      path.join(process.cwd(), 'assets', cleanName),
      path.join(process.cwd(), 'public', cleanName),
      path.join(process.cwd(), 'dist', 'installer', cleanName),
    ];

    const foundPath = candidates.find((c) => fs.existsSync(c));
    if (!foundPath) {
      return NextResponse.json(
        { error: `MSI release artifact not found locally: ${cleanName}. Download from GitHub Releases or run desktop build.` },
        { status: 404 }
      );
    }

    const stat = fs.statSync(foundPath);
    const stream = fs.createReadStream(foundPath);
    const contentType = cleanName.endsWith('.msi')
      ? 'application/x-msi'
      : cleanName.endsWith('.json')
      ? 'application/json'
      : 'text/plain; charset=utf-8';

    const webStream = new ReadableStream({
      start(controller) {
        stream.on('data', (chunk) => controller.enqueue(chunk));
        stream.on('end', () => controller.close());
        stream.on('error', (err) => controller.error(err));
      },
    });

    return new NextResponse(webStream, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': stat.size.toString(),
        'Content-Disposition': `attachment; filename="${cleanName}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'MSI download failed' }, { status: 500 });
  }
}
