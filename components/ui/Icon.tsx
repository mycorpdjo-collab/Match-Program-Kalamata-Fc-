const paths: Record<string, JSX.Element> = {
  prev: <path d="M12.5 4.5 7 10l5.5 5.5" />,
  next: <path d="M7.5 4.5 13 10l-5.5 5.5" />,
  read: <path d="M3 5h14M3 9h14M3 13h9" />,
  more: (
    <>
      <circle cx="4.5" cy="10" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="10" cy="10" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="10" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  close: <path d="M5 5l10 10M15 5 5 15" />,
  lock: (
    <>
      <rect x="4" y="9" width="12" height="9" rx="1.5" />
      <path d="M6.8 9V6.5a3.2 3.2 0 0 1 6.4 0V9" />
    </>
  ),
  alert: (
    <>
      <circle cx="10" cy="10" r="7.5" />
      <path d="M10 6v5M10 13.6v.3" />
    </>
  ),
  first: <path d="M14 4.5 8.5 10l5.5 5.5M5.5 4.5v11" />,
  last: <path d="M6 4.5 11.5 10 6 15.5M14.5 4.5v11" />,
  zoomOut: (
    <>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M6.5 9h5M13 13l4 4" />
    </>
  ),
  download: (
    <>
      <path d="M10 3v9M6.5 8.5 10 12l3.5-3.5" />
      <path d="M4 15h12" />
    </>
  ),
  book: (
    <path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H16v14H6.5A2.5 2.5 0 0 0 4 18.5V4.5zM4 16h12" />
  ),
  scroll: (
    <>
      <rect x="5" y="2.5" width="10" height="15" rx="2" />
      <path d="M10 5.5v3" />
    </>
  ),
  layers: (
    <>
      <path d="M10 2.5 3 6.5 10 10.5 17 6.5 10 2.5z" />
      <path d="M3 10.5 10 14.5 17 10.5" />
      <path d="M3 14.5 10 18.5 17 14.5" />
    </>
  ),
  plus: <path d="M10 4v12M4 10h12" />,
  check: <path d="M4.5 10.5 8.2 14.2 15.5 6" />,
  copy: (
    <>
      <rect x="7" y="7" width="9.5" height="9.5" rx="1.5" />
      <path d="M13 7V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v6.5A1.5 1.5 0 0 0 5 13h2" />
    </>
  ),
  trash: (
    <>
      <path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5" />
      <path d="M5.5 5.5l.8 10a1.5 1.5 0 0 0 1.5 1.4h4.4a1.5 1.5 0 0 0 1.5-1.4l.8-10" />
    </>
  ),
  edit: (
    <path d="M13.5 3.5a2 2 0 0 1 2.8 2.8L7.5 15.1 3.8 16l.9-3.7 8.8-8.8z" />
  ),
  settings: (
    <>
      <circle cx="10" cy="10" r="2.6" />
      <path d="M10 3v1.6M10 15.4V17M3 10h1.6M15.4 10H17M5 5l1.2 1.2M13.8 13.8 15 15M15 5l-1.2 1.2M6.2 13.8 5 15" />
    </>
  ),
  code: (
    <path d="M7 6 3 10l4 4M13 6l4 4-4 4M11 4.5l-2 11" />
  ),
  external: (
    <>
      <path d="M11.5 3.5h5v5M16.5 3.5 9.5 10.5" />
      <path d="M14.5 11v4a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5h4" />
    </>
  ),
  fullscreen: (
    <path d="M3.5 7.5V3.5h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4" />
  ),
  exitFullscreen: (
    <path d="M7.5 3.5v4h-4M12.5 3.5v4h4M16.5 12.5h-4v4M3.5 12.5h4v4" />
  ),
  image: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="1.8" />
      <circle cx="7" cy="8" r="1.2" fill="currentColor" stroke="none" />
      <path d="m4.5 14 3.8-3.8a1 1 0 0 1 1.4 0L12 12.5l1.5-1.5a1 1 0 0 1 1.4 0l1.6 1.6" />
    </>
  ),
  sparkles: (
    <path d="M10 2.5 11.5 7l4.5 1.5-4.5 1.5L10 14.5 8.5 10 4 8.5 8.5 7 10 2.5zM15.5 13l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z" />
  ),
  users: (
    <>
      <circle cx="7.5" cy="7" r="2.5" />
      <path d="M3 16a4.5 4.5 0 0 1 9 0" />
      <circle cx="13.8" cy="7.5" r="2" />
      <path d="M13 11.8a3.8 3.8 0 0 1 4 3.7" />
    </>
  ),
  chart: (
    <path d="M3.5 16.5h13M6 13.5V9M10 13.5V5M14 13.5v-3" />
  ),
  eye: (
    <>
      <path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z" />
      <circle cx="10" cy="10" r="2" />
    </>
  ),
  volume: (
    <>
      <path d="M4 8.2h2.8l3.7-3.2v10l-3.7-3.2H4V8.2z" />
      <path d="M13.5 7.5a3.8 3.8 0 0 1 0 5M15.6 5.5a6.8 6.8 0 0 1 0 9" />
    </>
  ),
  share: (
    <>
      <circle cx="14.5" cy="4.5" r="2" />
      <circle cx="5.5" cy="10" r="2" />
      <circle cx="14.5" cy="15.5" r="2" />
      <path d="M7.3 9 12.7 5.6M7.3 11l5.4 3.4" />
    </>
  ),
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  );
}
