import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const fileName = req.nextUrl.searchParams.get('file') || 'SGPC Ledger Update.exe';

    // Whitelist allowed download assets
    const allowedFiles: Record<string, string> = {
      'SGPC Ledger Update.exe': 'SGPC Ledger Update.exe',
      'sgpc-ledger-ota-update.zip': 'sgpc-ledger-ota-update.zip',
      'SGPC Ledger Setup.exe': 'SGPC Ledger Setup.exe',
    };

    const targetFileName = allowedFiles[fileName] || 'SGPC Ledger Update.exe';

    const candidates = [
      path.join(process.cwd(), 'assets', targetFileName),
      path.join(process.cwd(), 'public', 'assets', targetFileName),
      path.join(process.cwd(), 'dist', 'installer', targetFileName),
    ];

    let foundPath: string | null = null;
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        foundPath = c;
        break;
      }
    }

    if (!foundPath) {
      // On serverless deployments where large assets aren't bundled in the function trace,
      // redirect directly to the official GitHub Release v1.0.0 / raw updater mirror.
      if (targetFileName === 'SGPC Ledger Update.exe') {
        const redirectUrl =
          'https://github.com/PrabhjotSingh60585/sgpcledger/raw/v1.0.0/public/assets/SGPC%20Ledger%20Update.exe';
        return NextResponse.redirect(redirectUrl, {
          status: 302,
          headers: { 'Cache-Control': 'no-store' },
        });
      }
      return NextResponse.json(
        { error: `File not found: ${targetFileName}. Run the OTA builder script to generate the asset package.` },
        { status: 404 }
      );
    }

    const stat = fs.statSync(foundPath);
    const stream = fs.createReadStream(foundPath);

    const contentType = targetFileName.endsWith('.zip')
      ? 'application/zip'
      : 'application/vnd.microsoft.portable-executable';

    // Convert Node ReadStream to web ReadableStream
    const webStream = new ReadableStream({
      start(controller) {
        stream.on('data', chunk => controller.enqueue(chunk));
        stream.on('end', () => controller.close());
        stream.on('error', err => controller.error(err));
      },
    });

    return new NextResponse(webStream, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': stat.size.toString(),
        'Content-Disposition': `attachment; filename="${targetFileName}"`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (error: unknown) {
    return NextResponse.json({ error: (error instanceof Error ? error.message : String(error)) || 'Download failed' }, { status: 500 });
  }
}
