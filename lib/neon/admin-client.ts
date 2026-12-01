'use client';

import type { PageManifest } from '@/lib/types';

async function jsonFetch(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { data: null, count: 0, error: { message: body?.error || `HTTP ${res.status}` } };
  }
  return { data: body.data ?? null, count: body.count ?? 0, error: null };
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, b64] = dataUrl.split(',');
  const mime = head.match(/data:([^;]+)/)?.[1] || 'image/jpeg';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function uploadBlobToNeon(path: string, blob: Blob): Promise<string> {
  const form = new FormData();
  form.append('path', path);
  form.append('file', blob);
  const res = await fetch('/api/admin/upload', { method: 'POST', body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || 'Upload failed');
  return body.publicUrl as string;
}

/** Uploads any inline base64 data: URLs in page_manifest so JSON payloads stay small and assets cache cleanly. */
async function persistManifestAssets(issueId: string, manifest: PageManifest | null | undefined): Promise<PageManifest | null | undefined> {
  if (!manifest) return manifest;
  const uploadIfData = async (val: string, suffix: string) => {
    if (!val || !val.startsWith('data:')) return val;
    const blob = dataUrlToBlob(val);
    return uploadBlobToNeon(`issues/${issueId}/pages/${manifest.version || 'v1'}-${suffix}`, blob);
  };

  const pages = await Promise.all(
    (manifest.pages || []).map((p, idx) => uploadIfData(p, `p${idx + 1}.jpg`)),
  );
  const cover = await uploadIfData(manifest.cover, 'cover.jpg');
  const coverMask = await uploadIfData(manifest.coverMask, 'cover-mask.png');
  const back = await uploadIfData(manifest.back, 'back.jpg');

  return { ...manifest, cover, coverMask, back, pages };
}

/** Client-side adapter matching the Supabase admin interface, backed by Neon API routes. */
export function createNeonAdminClient() {
  const session = { user: { id: 'neon-admin', email: 'admin@fckalamata.gr' }, access_token: 'cookie-session' };

  return {
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signInWithPassword: async () => ({ data: { session }, error: null }),
      signOut: async () => {
        await fetch('/api/admin/auth', { method: 'DELETE' });
        if (typeof window !== 'undefined') window.location.reload();
        return { error: null };
      },
    },
    from: (table: string) => {
      if (table === 'issues') {
        return {
          select: (_cols = '*') => ({
            order: (_field: string, _opts?: { ascending: boolean }) =>
              jsonFetch('/api/admin/issues'),
            eq: (_field: string, val: string) => ({
              maybeSingle: () => jsonFetch(`/api/admin/issues/${encodeURIComponent(val)}`),
            }),
          }),
          insert: (payload: Record<string, unknown>) => ({
            select: (_cols = 'id') => ({
              single: async () => {
                const tempId = String(payload.id || `tmp-${Date.now().toString(36)}`);
                const cleanManifest = await persistManifestAssets(tempId, payload.page_manifest as PageManifest | null);
                const nextPayload = cleanManifest !== undefined ? { ...payload, page_manifest: cleanManifest } : payload;
                return jsonFetch('/api/admin/issues', {
                  method: 'POST',
                  body: JSON.stringify(nextPayload),
                });
              },
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: async (_field: string, id: string) => {
              const cleanManifest = await persistManifestAssets(id, patch.page_manifest as PageManifest | null);
              const nextPatch = cleanManifest !== undefined ? { ...patch, page_manifest: cleanManifest } : patch;
              return jsonFetch(`/api/admin/issues/${encodeURIComponent(id)}`, {
                method: 'PATCH',
                body: JSON.stringify(nextPatch),
              });
            },
          }),
          delete: () => ({
            eq: (_field: string, id: string) =>
              jsonFetch(`/api/admin/issues/${encodeURIComponent(id)}`, { method: 'DELETE' }),
          }),
        };
      }

      if (table === 'subscribers') {
        return {
          select: (_cols?: string, opts?: { count?: string; head?: boolean }) => ({
            eq: (_field: string, issueId: string) => {
              if (opts?.head) {
                return jsonFetch(`/api/admin/subscribers?issueId=${encodeURIComponent(issueId)}&head=true`);
              }
              return {
                order: () => ({
                  limit: () => jsonFetch(`/api/admin/subscribers?issueId=${encodeURIComponent(issueId)}`),
                }),
              };
            },
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: (_field: string, id: string) =>
              jsonFetch(`/api/admin/subscribers?id=${encodeURIComponent(id)}`, {
                method: 'PATCH',
                body: JSON.stringify(patch),
              }),
          }),
          delete: () => ({
            eq: (_field: string, id: string) =>
              jsonFetch(`/api/admin/subscribers?id=${encodeURIComponent(id)}`, {
                method: 'DELETE',
              }),
          }),
        };
      }

      if (table === 'page_views') {
        return {
          select: () => ({
            eq: (_field: string, issueId: string) => ({
              range: (from: number, to: number) =>
                jsonFetch(`/api/admin/page-views?issueId=${encodeURIComponent(issueId)}&from=${from}&to=${to}`),
            }),
          }),
        };
      }

      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      };
    },
    storage: {
      from: (_bucket: string) => ({
        upload: async (path: string, blob: Blob) => {
          try {
            const publicUrl = await uploadBlobToNeon(path, blob);
            return { data: { path }, error: null, publicUrl };
          } catch (err) {
            return { data: null, error: { message: err instanceof Error ? err.message : 'Upload failed' } };
          }
        },
        getPublicUrl: (path: string) => ({
          data: { publicUrl: path.startsWith('/api/assets/') ? path : `/api/assets/${encodeURIComponent(path.replace(/\//g, '__'))}` },
        }),
      }),
    },
  };
}
