import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { BASKPS_ALIAS_SET, BASKPS_PRIMARY_BRANCH_ID } from '@/lib/public-school-api';
import {
  WEBSITE_MEDIA_BUCKET,
  isSupabaseWebsiteConfigured,
  uploadSupabaseWebsiteMedia,
  upsertSupabaseCmsRow,
} from '@/lib/supabase/website-publication-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'application/pdf'];

export async function POST(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  }

  const isCentral =
    principal.isSuperAdmin ||
    principal.isAdmin ||
    ['developer', 'superadmin', 'super-admin'].includes(String(principal.role || '').toLowerCase());
  const userKeys = [
    principal.uid,
    principal.authEmail,
    principal.profile?.branchId,
    principal.profile?.branchCode,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const isBaskpsBranch = userKeys.some((k) => BASKPS_ALIAS_SET.has(k));

  if (!isCentral && !isBaskpsBranch) {
    return NextResponse.json(
      { success: false, error: 'Only authorised website publishers can upload media.' },
      { status: 403 }
    );
  }

  if (!isSupabaseWebsiteConfigured()) {
    return NextResponse.json(
      { success: false, error: 'Supabase website storage is not configured on the server.' },
      { status: 503 }
    );
  }

  try {
    const form = await req.formData();
    const file = form.get('file');
    const folder = String(form.get('folder') || 'general')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    const branchId = String(form.get('branchId') || BASKPS_PRIMARY_BRANCH_ID).trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: 'No file provided.' }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, error: 'File must be between 1 byte and 25 MB.' },
        { status: 400 }
      );
    }

    const mime = String(file.type || '').toLowerCase();
    if (!ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix))) {
      return NextResponse.json(
        { success: false, error: 'Only images, videos, and PDF documents are permitted.' },
        { status: 400 }
      );
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${branchId}/${folder}/${Date.now()}-${safeName}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const upload = await uploadSupabaseWebsiteMedia({
      storagePath,
      body: bytes,
      contentType: mime,
      upsert: false,
    });

    if (!upload.ok || !upload.publicUrl) {
      return NextResponse.json(
        { success: false, error: upload.error || 'Upload to Supabase Storage failed.' },
        { status: 502 }
      );
    }

    const mediaType = mime.startsWith('video/')
      ? 'video'
      : mime.startsWith('image/')
        ? 'image'
        : 'document';

    await upsertSupabaseCmsRow({
      table: 'website_media_assets',
      row: {
        branch_id: branchId,
        file_name: safeName,
        media_type: mediaType,
        public_url: upload.publicUrl,
        storage_path: upload.storagePath,
        mime_type: mime,
        size_bytes: file.size,
        category: folder,
        uploaded_by: principal.authEmail || principal.uid,
      },
    });

    return NextResponse.json({
      success: true,
      bucket: WEBSITE_MEDIA_BUCKET,
      storagePath: upload.storagePath,
      publicUrl: upload.publicUrl,
      mediaType,
      sizeBytes: file.size,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Media upload failed.' },
      { status: 500 }
    );
  }
}
