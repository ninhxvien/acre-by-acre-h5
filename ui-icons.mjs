/**
 * Inline vector SVG icon helpers for Quarantine Cut (video-matched mobile UI).
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  chevron: '<path d="M9 5.5 15.5 12 9 18.5" stroke="currentColor" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="3" fill="#3d6bff" stroke="#9bd0ff" stroke-width="1.6"/><rect x="4" y="5" width="16" height="4.5" rx="2" fill="#7a5cff"/><path d="M8 3v3.5M16 3v3.5" stroke="#cfe4ff" stroke-width="2" stroke-linecap="round"/><path d="m12 11.5 1.05 2.15 2.35.34-1.7 1.66.4 2.35L12 16.9l-2.1 1.1.4-2.35-1.7-1.66 2.35-.34L12 11.5Z" fill="#ffe14d"/>',
  infinityBox: '<rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="#1d50c8" stroke="#7fc8ff" stroke-width="1.6"/><path d="M7.2 15c-1.6 0-2.9-1.2-2.9-2.7s1.3-2.7 2.9-2.7c1.8 0 2.9 2.4 4.8 2.7 1.6 0 2.9-1.2 2.9-2.7s-1.3-2.7-2.9-2.7c-1.8 0-2.9 2.4-4.8 2.7" stroke="#bfe8ff" stroke-width="2" fill="none" stroke-linecap="round"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10.5" rx="2.6" fill="#ffcb3d" stroke="#fff0b0" stroke-width="1.4"/><path d="M8.2 10.5V7.8a3.8 3.8 0 1 1 7.6 0v2.7" stroke="#ffe27a" stroke-width="2.6" fill="none"/><circle cx="12" cy="15.6" r="1.9" fill="#8a5a00"/>',
  skip: '<path d="M4 5.5v13l8-6.5-8-6.5ZM12 5.5v13l8-6.5-8-6.5Z" fill="#ffffff"/><rect x="20.4" y="5.5" width="2.2" height="13" rx="1" fill="#ffffff"/>',
  clapper: '<rect x="3" y="7" width="18" height="13" rx="3" fill="#5a3fd8" stroke="#b7a4ff" stroke-width="1.4"/><path d="M3 7.6 20 4l.9 3.1L4 10.6Z" fill="#3a2a9c"/><path d="m6 7 2.4-2.2M10.5 6.4l2.2-2.2M15 5.8l2.2-2.2" stroke="#fff" stroke-width="1.5"/><path d="m10.8 11.4 5 2.8-5 2.8Z" fill="#fff"/>',
  skull: '<path d="M12 2.6c-4.1 0-7.2 3-7.2 6.9 0 2.2 1 4 2.5 5.2v2.6c0 1 .8 1.8 1.8 1.8h5.8c1 0 1.8-.8 1.8-1.8v-2.6c1.5-1.2 2.5-3 2.5-5.2 0-3.9-3.1-6.9-7.2-6.9Zm-2.8 8.4a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2Zm5.6 0a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2Zm-2.8.8 1 1.8h-2l1-1.8Z" fill="currentColor"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
};

export function svgIcon(name, size = 20, cls = 'ui-svg') {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  s.innerHTML = PATHS[name] || PATHS.check;
  return s;
}

export function svgMarkup(name, size = 20, cls = 'ui-svg') {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}"${cls ? ` class="${cls}"` : ''} aria-hidden="true">${PATHS[name] || PATHS.check}</svg>`;
}
