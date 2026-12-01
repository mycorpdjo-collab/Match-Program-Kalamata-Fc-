import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getNeonDb, hasNeon } from '@/lib/neon/db';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  if (!hasNeon()) return NextResponse.json({ error: 'Neon not configured' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const issueId = req.nextUrl.searchParams.get('issueId') ?? '';
  if (!UUID_RE.test(issueId)) return NextResponse.json({ data: [] });

  const from = Math.max(0, Number(req.nextUrl.searchParams.get('from') ?? '0'));
  const to = Math.max(from, Number(req.nextUrl.searchParams.get('to') ?? String(from + 999)));
  const limit = Math.min(5000, to - from + 1);

  const sql = await getNeonDb();
  const rows = await sql`
    select page_index, session_id from public.page_views
    where issue_id = ${issueId}::uuid
    order by id asc
    limit ${limit} offset ${from}
  `;
  return NextResponse.json({ data: rows });
}
