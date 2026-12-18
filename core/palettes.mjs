/**
 * Level color palettes sampled from the reference gameplay video.
 * Each palette controls: active border gradient, glow, claimed-region fill,
 * beam/orb color, and progress bar fill/border colors.
 */
export const PALETTES = Object.freeze({
  stairs: Object.freeze({
    id: 'stairs',
    stops: ['#8a4dff', '#c94dff', '#ff4fd8', '#58c8ff', '#3df0c8'],
    glow: 'rgba(165, 80, 255, 0.62)',
    inner: '#f4ecff',
    fill: 'rgba(23, 27, 91, 0.88)',
    fillAccent: 'rgba(60, 90, 220, 0.26)',
    beam: '#58c8ff',
    beamCore: '#eafaff',
    orb: '#5c80ff',
    orbGlow: 'rgba(84, 120, 255, 0.85)',
    barFill: ['#4d63f0', '#5a5aff', '#6a57ff'],
    barBorder: ['#4a48ff', '#8f3dff'],
    enemyTint: '#ff3d9a',
  }),
  circle: Object.freeze({
    id: 'circle',
    stops: ['#ff8a3d', '#ff5c6c', '#ff3fa4', '#b04dff', '#6e6bff'],
    glow: 'rgba(255, 80, 180, 0.58)',
    inner: '#fff0f8',
    fill: 'rgba(65, 17, 75, 0.90)',
    fillAccent: 'rgba(255, 70, 170, 0.16)',
    beam: '#ff4fb0',
    beamCore: '#ffe6f6',
    orb: '#ff6cc0',
    orbGlow: 'rgba(255, 80, 190, 0.85)',
    barFill: ['#d62aa8', '#c51496', '#b61ba8'],
    barBorder: ['#a34dff', '#ff4fd8'],
    enemyTint: '#ff3d9a',
  }),
  stadium: Object.freeze({
    id: 'stadium',
    stops: ['#38e85a', '#b6f23c', '#ffe23c', '#4ae8c8', '#3cc8ff'],
    glow: 'rgba(130, 242, 90, 0.58)',
    inner: '#f4ffe6',
    fill: 'rgba(30, 77, 45, 0.90)',
    fillAccent: 'rgba(140, 240, 80, 0.14)',
    beam: '#d0f24a',
    beamCore: '#fbffe6',
    orb: '#8fe86a',
    orbGlow: 'rgba(150, 240, 110, 0.85)',
    barFill: ['#60f03a', '#69ff41', '#8af03a'],
    barBorder: ['#84e03a', '#e8e03a'],
    enemyTint: '#ff3d9a',
  }),
  hex: Object.freeze({
    id: 'hex',
    stops: ['#ffb32c', '#ff9a1f', '#ff7a1a'],
    glow: 'rgba(255, 150, 30, 0.58)',
    inner: '#fff6d8',
    fill: 'rgba(64, 53, 49, 0.84)',
    fillAccent: 'rgba(255, 180, 60, 0.16)',
    beam: '#ffb63a',
    beamCore: '#fff4d0',
    orb: '#38b8ff',
    orbGlow: 'rgba(60, 190, 255, 0.85)',
    barFill: ['#ffe24a', '#f5c921', '#f5a81c'],
    barBorder: ['#8a4dff', '#c94dff'],
    enemyTint: '#ff3d9a',
  }),
  blue: Object.freeze({
    id: 'blue',
    stops: ['#4cc9f0', '#5a8cff', '#a34dff', '#ff4fd8'],
    glow: 'rgba(90, 140, 255, 0.58)',
    inner: '#eaf4ff',
    fill: 'rgba(20, 32, 96, 0.86)',
    fillAccent: 'rgba(90, 150, 255, 0.16)',
    beam: '#4ce0ff',
    beamCore: '#eefcff',
    orb: '#46c8ff',
    orbGlow: 'rgba(70, 200, 255, 0.85)',
    barFill: ['#3d6ef5', '#5a5cff', '#6a57ff'],
    barBorder: ['#4a48ff', '#8f3dff'],
    enemyTint: '#ff3d9a',
  }),
  magenta: Object.freeze({
    id: 'magenta',
    stops: ['#ff6bb5', '#e65cff', '#7d7bff', '#48d8f0'],
    glow: 'rgba(230, 90, 255, 0.58)',
    inner: '#fff0fb',
    fill: 'rgba(56, 24, 88, 0.86)',
    fillAccent: 'rgba(240, 90, 230, 0.15)',
    beam: '#ff74d0',
    beamCore: '#fff0fa',
    orb: '#ff84dc',
    orbGlow: 'rgba(255, 110, 220, 0.85)',
    barFill: ['#e63cc0', '#c53be8', '#a34dff'],
    barBorder: ['#a34dff', '#ff4fd8'],
    enemyTint: '#ff3d9a',
  }),
});

const CYCLE = ['blue', 'stairs', 'magenta', 'circle', 'hex', 'stadium'];

export function getPaletteForLevel(levelNumber, entry, fields) {
  if (entry?.palette && PALETTES[entry.palette]) return PALETTES[entry.palette];
  if (fields) {
    const f = fields[entry?.fieldIndex || 0];
    if (f?.palette && PALETTES[f.palette]) return PALETTES[f.palette];
  }
  if (levelNumber === 21) return PALETTES.hex;
  return PALETTES[CYCLE[(Math.max(1, levelNumber) - 1) % CYCLE.length]];
}
