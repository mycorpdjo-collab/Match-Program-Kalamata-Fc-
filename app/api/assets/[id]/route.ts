import { NextResponse } from 'next/server';
import { getNeonDb, hasNeon } from '@/lib/neon/db';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  if (!hasNeon()) return new NextResponse(null, { status: 404 });
  const id = decodeURIComponent(params.id);
  const sql = await getNeonDb();
  const rows = await sql`select content_type, data from public.assets where id = ${id} limit 1`;
  const row = rows[0] as { content_type: string; data: Uint8Array | Buffer | string } | undefined;
  if (!row) return new NextResponse(null, { status: 404 });

  let bytes: Uint8Array;
  if (typeof row.data === 'string') {
    bytes = row.data.startsWith('\\x')
      ? Uint8Array.from(Buffer.from(row.data.slice(2), 'hex'))
      : Uint8Array.from(Buffer.from(row.data, 'base64'));
  } else if (row.data instanceof Uint8Array) {
    bytes = row.data;
  } else {
    bytes = Uint8Array.from((row.data as unknown) as ArrayLike<number>);
  }

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      'content-type': row.content_type || 'application/octet-stream',
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}
