'use client';

import demo from '@/data/demo-issue.json';
import type { Issue } from '@/lib/types';

const STORAGE_KEY = 'kfc_admin_issues_v1';

function getStoredIssues(): Issue[] {
  if (typeof window === 'undefined') return [demo as Issue];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = [structuredClone(demo) as Issue];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch {
    return [demo as Issue];
  }
}

function saveStoredIssues(issues: Issue[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(issues));
  } catch (err) {
    console.error('Failed to save to localStorage', err);
  }
}

/**
 * Lightweight client that mirrors the Supabase client interface for local dev & demo mode.
 * Enables creating, scheduling, updating, and testing 3D books without requiring live Supabase credentials.
 */
export function createMockAdminClient() {
  const mockUser = { id: 'local-admin-id', email: 'admin@fckalamata.gr' };
  const mockSession = { user: mockUser, access_token: 'mock-token' };

  return {
    auth: {
      getSession: async () => ({ data: { session: mockSession }, error: null }),
      onAuthStateChange: (cb: (event: string, session: typeof mockSession | null) => void) => {
        setTimeout(() => cb('SIGNED_IN', mockSession), 0);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signInWithPassword: async () => ({ data: { session: mockSession }, error: null }),
      signOut: async () => ({ error: null }),
    },
    from: (table: string) => {
      if (table === 'admins') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { user_id: mockUser.id }, error: null }),
            }),
          }),
        };
      }
      if (table === 'subscribers') {
        return {
          select: (_cols?: string, _opts?: { count?: string; head?: boolean }) => ({
            eq: async () => ({ count: 12, error: null }),
          }),
        };
      }
      if (table === 'issues') {
        return {
          select: (_cols = '*') => ({
            order: (_field: string, _opts?: { ascending: boolean }) => ({
              then: (resolve: (res: { data: Issue[]; error: null }) => void) => {
                const issues = getStoredIssues();
                return Promise.resolve({ data: issues, error: null }).then(resolve);
              },
              data: getStoredIssues(),
              error: null,
            }),
            eq: (_field: string, val: string) => ({
              maybeSingle: async () => {
                const issues = getStoredIssues();
                const found = issues.find((i) => String(i.id) === String(val) || String(i.number) === String(val));
                return { data: found ?? null, error: null };
              },
            }),
          }),
          insert: (payload: Partial<Issue>) => {
            const issues = getStoredIssues();
            const id = payload.id || `issue-${Date.now().toString(36)}`;
            const full: Issue = {
              ...(structuredClone(demo) as Issue),
              ...payload,
              id,
              created_at: new Date().toISOString(),
            };
            const updated = [full, ...issues.filter((x) => x.id !== id)];
            saveStoredIssues(updated);
            return {
              select: () => ({
                single: async () => ({ data: { id }, error: null }),
              }),
            };
          },
          update: (patch: Partial<Issue>) => ({
            eq: async (_field: string, val: string) => {
              const issues = getStoredIssues();
              const idx = issues.findIndex((i) => String(i.id) === String(val));
              if (idx >= 0) {
                issues[idx] = { ...issues[idx], ...patch };
                saveStoredIssues(issues);
              }
              return { data: issues[idx], error: null };
            },
          }),
          delete: () => ({
            eq: async (_field: string, val: string) => {
              const issues = getStoredIssues();
              const filtered = issues.filter((i) => String(i.id) !== String(val));
              saveStoredIssues(filtered);
              return { error: null };
            },
          }),
        };
      }
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      };
    },
    storage: {
      from: (_bucket: string) => ({
        upload: async (_path: string, blob: Blob) => {
          // In local mock mode, create an object URL or return data URL
          const url = URL.createObjectURL(blob);
          return { data: { path: _path }, error: null, publicUrl: url };
        },
        getPublicUrl: (path: string) => {
          return { data: { publicUrl: path.startsWith('blob:') || path.startsWith('data:') ? path : `/mock-storage/${path}` } };
        },
      }),
    },
  };
}
