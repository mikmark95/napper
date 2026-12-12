const paths = {
  moon: '<path d="M20.9 13.4A9 9 0 0 1 10.6 3.1a9 9 0 1 0 10.3 10.3Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  feed: '<path d="m15 4 5 5m-6-4 2-2a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3l-2 2M8 11l5 5m-3-7 4 4m-2-6 7 7-6 6a3 3 0 0 1-4 0l-3-3a3 3 0 0 1 0-4l6-6Z"/>',
  diaper: '<path d="M3 5h18v5c0 5-4 9-9 10-5-1-9-5-9-10V5Z"/><path d="M3 10c4 0 7 3 7 9m11-9c-4 0-7 3-7 9M6 8h3m6 0h3"/>',
  today: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-12 5h6"/>',
  history: '<path d="M4 5h16M4 12h16M4 19h16"/><path d="M4 5h1m-1 7h1m-1 7h1" stroke-width="4"/>',
  chart: '<path d="M4 3v17h17M9 15v-4m5 4V7m5 8v-6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m9 3-.8 2.4-2.5.9-2.3-.2L2 9l1.7 1.8v2.4L2 15l1.4 2.9 2.3-.2 2.5.9L9 21h6l.8-2.4 2.5-.9 2.3.2L22 15l-1.7-1.8v-2.4L22 9l-1.4-2.9-2.3.2-2.5-.9L15 3Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  spark: '<path d="M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="m8 5 12 7-12 7V5Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  drop: '<path d="M12 3c3 4 6 7 6 11a6 6 0 1 1-12 0c0-4 3-7 6-11Z"/>',
  mixed: '<path d="M9 4c2.5 3.5 5 6 5 9a5 5 0 1 1-10 0c0-3 2.5-5.5 5-9Zm9 5v8m-4-4h8"/>',
  solid: '<path d="M4 13h16a8 8 0 0 1-16 0Zm7 7h2m1-7 4-8"/>',
  note: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6m-6 4h6m-6 4h3"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',
};
export function icon(name, size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? ''}</svg>`;
}
