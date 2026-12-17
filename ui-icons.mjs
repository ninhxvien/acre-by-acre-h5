/**
 * Crisp unified vector SVG icons for Acre by Acre (Dark Neon mobile game UI).
 * Replaces inconsistent OS emojis on navigation, mode cards, settings & HUD.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H4.5A1.5 1.5 0 0 1 3 20v-9.5Z" fill="currentColor"/>',
  shop: '<path d="M6.5 8h11l1.2 11a2 2 0 0 1-2 2.2H7.3a2 2 0 0 1-2-2.2L6.5 8Z" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
  stages: '<rect x="3.5" y="3.5" width="7" height="7" rx="2" fill="currentColor"/><rect x="13.5" y="3.5" width="7" height="7" rx="2" fill="currentColor" opacity="0.72"/><rect x="3.5" y="13.5" width="7" height="7" rx="2" fill="currentColor" opacity="0.72"/><rect x="13.5" y="13.5" width="7" height="7" rx="2" fill="currentColor"/>',
  hexLevels: '<path d="M12 3 16.5 5.6v5.2L12 13.4 7.5 10.8V5.6L12 3Z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M7.5 10.8 12 13.4v5.2L7.5 21.2 3 18.6v-5.2l4.5-2.6Z" stroke="currentColor" stroke-width="2" fill="none"/><path d="M16.5 10.8 21 13.4v5.2l-4.5 2.6-4.5-2.6v-5.2l4.5-2.6Z" stroke="currentColor" stroke-width="2" fill="none"/>',
  daily: '<rect x="3.5" y="5" width="17" height="15.5" rx="3" stroke="currentColor" stroke-width="2" fill="none"/><path d="M8 3v3.5M16 3v3.5M3.5 9.5h17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="m12 12 1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 17.5l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35L12 12Z" fill="currentColor"/>',
  infinity: '<path d="M7.5 16c-2.5 0-4.5-1.8-4.5-4s2-4 4.5-4c2.8 0 4.5 3.6 9 4 2.5 0 4.5-1.8 4.5-4s-2-4-4.5-4c-2.8 0-4.5 3.6-9 4Z" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  play: '<path d="M7 5.2v13.6a1.2 1.2 0 0 0 1.85 1l10.6-6.8a1.2 1.2 0 0 0 0-2L8.85 4.2A1.2 1.2 0 0 0 7 5.2Z" fill="currentColor"/>',
  retry: '<path d="M20 12a8 8 0 1 1-2.35-5.65L20 8.5" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 4v4.5h-4.5" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  soundOn: '<path d="M4 9.5h4l5-4v13l-5-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
  soundOff: '<path d="M4 9.5h4l5-4v13l-5-4H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z" fill="currentColor"/><path d="m16.5 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  musicOn: '<path d="M9 17.5V6.5l11-2v11" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2.5" fill="currentColor"/><circle cx="17.5" cy="15.5" r="2.5" fill="currentColor"/>',
  musicOff: '<path d="M9 17.5V6.5l11-2v11" stroke="currentColor" stroke-width="2" fill="none" opacity="0.45"/><path d="m4 4 16 16" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>',
  vibrateOn: '<rect x="7" y="4" width="10" height="16" rx="2.2" stroke="currentColor" stroke-width="2.1" fill="none"/><path d="M3.5 8.5v7M20.5 8.5v7" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',
  vibrateOff: '<rect x="7" y="4" width="10" height="16" rx="2.2" stroke="currentColor" stroke-width="2" fill="none" opacity="0.45"/><path d="m4 4 16 16" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>',
  eyeCare: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" stroke="currentColor" stroke-width="2.1" fill="none"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  vivid: '<path d="m12 2.5 2.2 6.3 6.3 2.2-6.3 2.2-2.2 6.3-2.2-6.3-6.3-2.2 6.3-2.2L12 2.5Z" fill="currentColor"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8.5 10.5V7.5a3.5 3.5 0 1 1 7 0v3" stroke="currentColor" stroke-width="2.2" fill="none"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z" fill="currentColor"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  next: '<path d="m6 6 6 6-6 6M13 6l6 6-6 6" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
};

export function svgIcon(name, size = 20, cls = 'ui-svg') {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  s.innerHTML = PATHS[name] || PATHS.star;
  return s;
}
