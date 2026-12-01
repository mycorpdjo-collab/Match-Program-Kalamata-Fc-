import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getNeonDb, hasNeon } from '@/lib/neon/db';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: 'Missing file' }, { status: 400 });
  }

  const rawPath = String(form?.get('path') || `asset-${Date.now()}`);
  const id = rawPath.replace(/[^a-zA-Z0-9._/-]/g, '_').replace(/\//g, '__');
  const contentType = file.type || 'application/octet-stream';
  const buf = Buffer.from(await file.arrayBuffer());

  const sql = await getNeonDb();
  await sql`
    insert into public.assets (id, content_type, data)
    values (${id}, ${contentType}, ${buf})
    on conflict (id) do update set content_type = excluded.content_type, data = excluded.data
  `;

  return NextResponse.json({ publicUrl: `/api/assets/${encodeURIComponent(id)}` });
}
