import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getNeonDb, hasNeon, normalizeSubscriber } from '@/lib/neon/db';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const issueId = req.nextUrl.searchParams.get('issueId') ?? '';
  const head = req.nextUrl.searchParams.get('head') === 'true';
  if (!UUID_RE.test(issueId)) return NextResponse.json({ data: [], count: 0 });

  const sql = await getNeonDb();
  if (head) {
    const rows = await sql`select count(*)::int as cnt from public.subscribers where issue_id = ${issueId}::uuid`;
    return NextResponse.json({ count: Number(rows[0]?.cnt ?? 0) });
  }
  const rows = await sql`
    select * from public.subscribers
    where issue_id = ${issueId}::uuid
    order by created_at desc
    limit 10000
  `;
  return NextResponse.json({ data: rows.map((r) => normalizeSubscriber(r)) });
}

export async function PATCH(req: NextRequest) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const sql = await getNeonDb();
  await sql`
    update public.subscribers set
      marketing_consent = ${Boolean(body.marketing_consent)},
      unsubscribed_at = ${body.unsubscribed_at ? String(body.unsubscribed_at) : null}::timestamptz
    where id = ${id}::uuid
  `;
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!UUID_RE.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const sql = await getNeonDb();
  await sql`delete from public.subscribers where id = ${id}::uuid`;
  return NextResponse.json({ ok: true });
}
