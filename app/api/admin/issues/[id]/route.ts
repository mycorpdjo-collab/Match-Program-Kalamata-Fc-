import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getNeonDb, hasNeon, normalizeIssue } from '@/lib/neon/db';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!UUID_RE.test(params.id)) return NextResponse.json({ data: null });

  const sql = await getNeonDb();
  const rows = await sql`select * from public.issues where id = ${params.id}::uuid limit 1`;
  const updated = rows[0] ? normalizeIssue(rows[0]) : null;
  revalidatePath('/');
  revalidatePath('/embed');
  revalidatePath('/archive');
  if (updated) revalidatePath(`/issue/${updated.number}`);
  return NextResponse.json({ data: updated });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!UUID_RE.test(params.id)) return NextResponse.json({ error: 'Invalid issue id' }, { status: 400 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });

  const sql = await getNeonDb();
  const existingRows = await sql`select * from public.issues where id = ${params.id}::uuid limit 1`;
  if (!existingRows[0]) return NextResponse.json({ error: 'Issue not found' }, { status: 404 });

  const merged = { ...normalizeIssue(existingRows[0]), ...body };
  const rows = await sql`
    update public.issues set
      number = ${Number(merged.number ?? 1)},
      season = ${String(merged.season ?? '2026/27')},
      opponent = ${String(merged.opponent ?? '')},
      opponent_crest_url = ${String(merged.opponent_crest_url ?? '')},
      is_home = ${merged.is_home !== false},
      matchday = ${Number(merged.matchday ?? 1)},
      competition = ${String(merged.competition ?? 'Stoiximan Super League')},
      stadium = ${String(merged.stadium ?? '')},
      kickoff_at = ${String(merged.kickoff_at)}::timestamptz,
      publish_at = ${String(merged.publish_at)}::timestamptz,
      expires_at = ${String(merged.expires_at)}::timestamptz,
      archive_access = ${String(merged.archive_access ?? 'gated')},
      status = ${String(merged.status ?? 'draft')},
      countdown_sponsor_url = ${String(merged.countdown_sponsor_url ?? '')},
      cover_photo_url = ${String(merged.cover_photo_url ?? '')},
      cover_cutout_url = ${String(merged.cover_cutout_url ?? '')},
      cover_tone = ${String(merged.cover_tone ?? 'ink')},
      cover_lines = ${JSON.stringify(merged.cover_lines ?? [])}::jsonb,
      sections = ${JSON.stringify(merged.sections ?? [])}::jsonb,
      page_manifest = ${merged.page_manifest ? JSON.stringify(merged.page_manifest) : null}::jsonb,
      updated_at = now()
    where id = ${params.id}::uuid
    returning *
  `;
  const updated = rows[0] ? normalizeIssue(rows[0]) : null;
  revalidatePath('/');
  revalidatePath('/embed');
  revalidatePath('/archive');
  if (updated) revalidatePath(`/issue/${updated.number}`);
  return NextResponse.json({ data: updated });
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!UUID_RE.test(params.id)) return NextResponse.json({ error: 'Invalid issue id' }, { status: 400 });

  const sql = await getNeonDb();
  await sql`delete from public.issues where id = ${params.id}::uuid`;
  revalidatePath('/');
  revalidatePath('/embed');
  revalidatePath('/archive');
  return NextResponse.json({ ok: true });
}
