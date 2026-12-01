'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function CookieNotice() {
  const [show, setShow] = useState(false);
  const path = usePathname();
  useEffect(() => {
    try { setShow(!localStorage.getItem('kfc_cookie_ok')); } catch { setShow(false); }
  }, []);
  if (!show || path.startsWith('/admin') || path.startsWith('/embed')) return null;
  return (
    <div role="region" aria-label="Cookies" className="fixed inset-x-3 bottom-3 z-[60] flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#161415]/95 p-4 text-xs leading-relaxed text-white/90 shadow-2xl backdrop-blur-xl sm:bottom-5 sm:left-5 sm:right-auto sm:max-w-sm">
      <p className="m-0">Χρησιμοποιούμε ένα απαραίτητο cookie για την πρόσβαση στο πρόγραμμα και ανώνυμη μέτρηση σελίδων. <Link href="/privacy" className="text-gold underline underline-offset-2">Πολιτική Απορρήτου</Link></p>
      <button type="button" className="h-8 self-start rounded-lg bg-white px-4 text-xs font-semibold text-ink hover:bg-neutral-100 transition" onClick={() => { try { localStorage.setItem('kfc_cookie_ok', '1'); } catch {} setShow(false); }}>Εντάξει</button>
    </div>
  );
}
