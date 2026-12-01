import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getNeonDb, hasNeon, normalizeIssue } from '@/lib/neon/db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const sql = await getNeonDb();
  const rows = await sql`select * from public.issues order by number desc`;
  return NextResponse.json({ data: rows.map((r) => normalizeIssue(r)) });
}

export async function POST(req: Request) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });

  const sql = await getNeonDb();
  const rows = await sql`
    insert into public.issues (
      number, season, opponent, opponent_crest_url, is_home, matchday, competition, stadium,
      kickoff_at, publish_at, expires_at, archive_access, status,
      countdown_sponsor_url, cover_photo_url, cover_cutout_url, cover_tone,
      cover_lines, sections, page_manifest
    ) values (
      ${Number(body.number ?? 1)},
      ${String(body.season ?? '2026/27')},
      ${String(body.opponent ?? '')},
      ${String(body.opponent_crest_url ?? '')},
      ${body.is_home !== false},
      ${Number(body.matchday ?? 1)},
      ${String(body.competition ?? 'Stoiximan Super League')},
      ${String(body.stadium ?? '')},
      ${String(body.kickoff_at ?? new Date().toISOString())}::timestamptz,
      ${String(body.publish_at ?? new Date().toISOString())}::timestamptz,
      ${String(body.expires_at ?? new Date(Date.now() + 7 * 86400000).toISOString())}::timestamptz,
      ${String(body.archive_access ?? 'gated')},
      ${String(body.status ?? 'draft')},
      ${String(body.countdown_sponsor_url ?? '')},
      ${String(body.cover_photo_url ?? '')},
      ${String(body.cover_cutout_url ?? '')},
      ${String(body.cover_tone ?? 'ink')},
      ${JSON.stringify(body.cover_lines ?? [])}::jsonb,
      ${JSON.stringify(body.sections ?? [])}::jsonb,
      ${body.page_manifest ? JSON.stringify(body.page_manifest) : null}::jsonb
    )
    returning *
  `;
  const created = normalizeIssue(rows[0]);
  revalidatePath('/');
  revalidatePath('/embed');
  revalidatePath('/archive');
  revalidatePath(`/issue/${created.number}`);
  return NextResponse.json({ data: created });
}
