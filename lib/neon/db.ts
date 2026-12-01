import 'server-only';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import demo from '@/data/demo-issue.json';
import type { Issue } from '@/lib/types';

export function hasNeon(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

let sqlClient: NeonQueryFunction<false, false> | null = null;
let schemaReady: Promise<void> | null = null;

export function rawSql(): NeonQueryFunction<false, false> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error('DATABASE_URL is not configured');
  if (!sqlClient) sqlClient = neon(url, { fetchOptions: { cache: 'no-store' } });
  return sqlClient;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') return v;
  return '';
}

function toIsoOrNull(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') return v;
  return null;
}

export function normalizeIssue(row: Record<string, unknown>): Issue {
  return {
    ...(row as unknown as Issue),
    kickoff_at: toIso(row.kickoff_at),
    publish_at: toIso(row.publish_at),
    expires_at: toIso(row.expires_at),
    created_at: toIso(row.created_at),
  };
}

export function normalizeSubscriber(row: Record<string, unknown>) {
  return {
    ...row,
    consented_at: toIsoOrNull(row.consented_at),
    privacy_ack_at: toIso(row.privacy_ack_at),
    unsubscribed_at: toIsoOrNull(row.unsubscribed_at),
    created_at: toIso(row.created_at),
  };
}

/** Ensures Neon Postgres tables exist and seeds the initial issue if empty. */
export async function getNeonDb(): Promise<NeonQueryFunction<false, false>> {
  const sql = rawSql();
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`create extension if not exists "pgcrypto"`;

      await sql`
        create table if not exists public.issues (
          id uuid primary key default gen_random_uuid(),
          number int not null,
          season text not null default '2026/27',
          opponent text not null default '',
          opponent_crest_url text not null default '',
          is_home boolean not null default true,
          matchday int not null default 1,
          competition text not null default 'Stoiximan Super League',
          stadium text not null default '',
          kickoff_at timestamptz not null,
          publish_at timestamptz not null,
          expires_at timestamptz not null,
          archive_access text not null default 'gated',
          status text not null default 'draft',
          countdown_sponsor_url text not null default '',
          cover_photo_url text not null default '',
          cover_cutout_url text not null default '',
          cover_tone text not null default 'ink',
          cover_lines jsonb not null default '[]'::jsonb,
          sections jsonb not null default '[]'::jsonb,
          page_manifest jsonb,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now()
        )
      `;
      await sql`create index if not exists issues_publish_idx on public.issues (status, publish_at)`;
      await sql`create index if not exists issues_number_idx on public.issues (number)`;

      await sql`
        create table if not exists public.subscribers (
          id uuid primary key default gen_random_uuid(),
          issue_id uuid not null references public.issues(id) on delete cascade,
          email text not null,
          marketing_consent boolean not null default false,
          consented_at timestamptz,
          privacy_ack_at timestamptz not null default now(),
          user_agent text,
          utm_source text,
          utm_medium text,
          utm_campaign text,
          unsubscribed_at timestamptz,
          created_at timestamptz not null default now(),
          unique (issue_id, email)
        )
      `;
      await sql`create index if not exists subscribers_issue_idx on public.subscribers (issue_id, created_at desc)`;

      await sql`
        create table if not exists public.page_views (
          id bigint generated always as identity primary key,
          issue_id uuid not null references public.issues(id) on delete cascade,
          page_index int not null,
          session_id text not null,
          created_at timestamptz not null default now()
        )
      `;
      await sql`create index if not exists page_views_issue_idx on public.page_views (issue_id, created_at)`;

      await sql`
        create table if not exists public.assets (
          id text primary key,
          content_type text not null,
          data bytea not null,
          created_at timestamptz not null default now()
        )
      `;

      // Auto-seed the initial Match Programme on first database connection
      const rows = await sql`select count(*)::int as cnt from public.issues`;
      if (Number(rows[0]?.cnt ?? 0) === 0) {
        const d = demo as Issue;
        const now = Date.now();
        const kickoff = new Date(now + 4 * 86400000).toISOString();
        const publish = new Date(now - 3600000).toISOString();
        const expires = new Date(now + 10 * 86400000).toISOString();
        await sql`
          insert into public.issues (
            id, number, season, opponent, opponent_crest_url, is_home, matchday, competition, stadium,
            kickoff_at, publish_at, expires_at, archive_access, status,
            countdown_sponsor_url, cover_photo_url, cover_cutout_url, cover_tone,
            cover_lines, sections, page_manifest
          ) values (
            ${d.id}::uuid, ${d.number}, ${d.season}, ${d.opponent}, ${d.opponent_crest_url}, ${d.is_home},
            ${d.matchday}, ${d.competition}, ${d.stadium}, ${kickoff}::timestamptz, ${publish}::timestamptz,
            ${expires}::timestamptz, ${d.archive_access}, ${'published'}, ${d.countdown_sponsor_url},
            ${d.cover_photo_url}, ${d.cover_cutout_url}, ${d.cover_tone},
            ${JSON.stringify(d.cover_lines)}::jsonb, ${JSON.stringify(d.sections)}::jsonb,
            ${d.page_manifest ? JSON.stringify(d.page_manifest) : null}::jsonb
          )
          on conflict (id) do nothing
        `;
      }
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
  return sql;
}
