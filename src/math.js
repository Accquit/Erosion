export const AVG_LIFESPAN_SECONDS = 2_523_600_000; // 80yr * 365.25 * 24 * 3600

// ─── Anatomical Zones ──────────────────────────────────────────────────────────
// The human figure is defined as a collection of overlapping elliptic zones.
// Each zone has:
//   cx, cy  — center as fraction of viewport (0-1)
//   rx, ry  — radii as fraction of viewport
//   density — relative particle count weight
//   erodeOrder — ef value when structural failure BEGINS (0=first, 1=last)
//   failDx/Dy  — normalized drift direction when structure collapses
//
// Erosion order reasoning:
//   Arms (extremities) fail first — periphery dissolves
//   Shoulders droop next — posture weakens
//   Head loses boundary — identity failing
//   Neck severs — structural connector gone
//   Core (chest/abdomen/waist) holds last — the body's mass center is the last to go
//
export const ZONES = [
  // ── Head ─────────────────────────────────────────────────────────────────
  // Slightly off-center to feel less perfect, head tilts subtly
  { id: 'head',      cx: 0.499, cy: 0.208, rx: 0.054, ry: 0.068, density: 10,
    erodeOrder: 0.55, failDx:  0.000, failDy: -0.20 },

  // ── Neck ──────────────────────────────────────────────────────────────────
  // Narrow connector — visually creates the crucial head-shoulder negative space
  { id: 'neck',      cx: 0.500, cy: 0.284, rx: 0.018, ry: 0.030, density:  5,
    erodeOrder: 0.60, failDx:  0.000, failDy: -0.08 },

  // ── Shoulders ─────────────────────────────────────────────────────────────
  // Asymmetric: right shoulder (viewer's left) slightly higher — more human
  { id: 'lshoulder', cx: 0.403, cy: 0.332, rx: 0.052, ry: 0.030, density:  7,
    erodeOrder: 0.38, failDx: -0.16, failDy:  0.13 },
  { id: 'rshoulder', cx: 0.597, cy: 0.327, rx: 0.052, ry: 0.030, density:  7,
    erodeOrder: 0.35, failDx:  0.18, failDy:  0.15 },

  // ── Chest ─────────────────────────────────────────────────────────────────
  // Widest zone, densest — the body's anchor point, last visible structure
  { id: 'chest',     cx: 0.500, cy: 0.392, rx: 0.070, ry: 0.062, density: 10,
    erodeOrder: 0.78, failDx:  0.018, failDy:  0.04 },

  // ── Upper Arms ────────────────────────────────────────────────────────────
  // Vertical ellipses hanging from shoulder mass — begin detaching early
  { id: 'larm_u',    cx: 0.368, cy: 0.418, rx: 0.024, ry: 0.060, density:  5,
    erodeOrder: 0.28, failDx: -0.22, failDy:  0.10 },
  { id: 'rarm_u',    cx: 0.632, cy: 0.412, rx: 0.024, ry: 0.060, density:  5,
    erodeOrder: 0.25, failDx:  0.24, failDy:  0.12 },

  // ── Lower Arms ────────────────────────────────────────────────────────────
  // First to fail — the furthest extremities scatter away earliest
  { id: 'larm_l',    cx: 0.345, cy: 0.522, rx: 0.019, ry: 0.062, density:  4,
    erodeOrder: 0.12, failDx: -0.28, failDy:  0.22 },
  { id: 'rarm_l',    cx: 0.655, cy: 0.516, rx: 0.019, ry: 0.062, density:  4,
    erodeOrder: 0.10, failDx:  0.30, failDy:  0.24 },

  // ── Abdomen ───────────────────────────────────────────────────────────────
  { id: 'abdomen',   cx: 0.500, cy: 0.492, rx: 0.055, ry: 0.060, density:  9,
    erodeOrder: 0.82, failDx:  0.000, failDy:  0.06 },

  // ── Waist ─────────────────────────────────────────────────────────────────
  // Narrow — the last surviving connector between chest and hip
  { id: 'waist',     cx: 0.500, cy: 0.570, rx: 0.040, ry: 0.028, density:  7,
    erodeOrder: 0.87, failDx:  0.000, failDy:  0.05 },

  // ── Hips ──────────────────────────────────────────────────────────────────
  // Wider than waist, provides base mass / grounding — fails before core
  { id: 'hip',       cx: 0.500, cy: 0.632, rx: 0.060, ry: 0.038, density:  6,
    erodeOrder: 0.70, failDx:  0.000, failDy:  0.10 },
];

// Zone IDs that represent the structural core of the figure
// These hold longest and are the last to become unreadable
export const CORE_ZONES = new Set(['head', 'neck', 'chest', 'abdomen', 'waist']);

// ─── Seeded PRNG ──────────────────────────────────────────────────────────────
// Mulberry32 — fast, good quality, deterministic from birthdate hash
let seed = 0;

export function setSeed(str) {
  let h = 0xdeadbeef;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 2654435761);
  }
  seed = (h ^ (h >>> 16)) >>> 0;
}

export function random() {
  let t = (seed += 0x6D2B79F5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function gaussRand(mean, std) {
  const u = 1 - random();
  const v = random();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return mean + z * std;
}

// ─── Smooth 2D Value Noise ────────────────────────────────────────────────────
// Used for micro-turbulence field — NOT seeded per session, intentionally
// consistent across sessions (same spatial noise everywhere = structural noise)
// Returns approximately -0.5 to +0.5
function _nhash(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return (n - Math.floor(n)) - 0.5;
}
function _smoothstep(t) { return t * t * (3 - 2 * t); }

export function noise2d(x, y) {
  const ix = Math.floor(x) | 0;
  const iy = Math.floor(y) | 0;
  const fx = x - ix;
  const fy = y - iy;
  const sx = _smoothstep(fx);
  const sy = _smoothstep(fy);
  const v00 = _nhash(ix,     iy);
  const v10 = _nhash(ix + 1, iy);
  const v01 = _nhash(ix,     iy + 1);
  const v11 = _nhash(ix + 1, iy + 1);
  return v00 + (v10 - v00) * sx + (v01 - v00) * sy + (v00 - v10 - v01 + v11) * sx * sy;
}

// ─── Erosion / State ──────────────────────────────────────────────────────────
export function getErosionFactor(state) {
  if (!state.birthdate) return 0;
  const birthTs = new Date(state.birthdate).getTime();
  const secondsLived = (Date.now() - birthTs) / 1000;
  const lifeFraction = secondsLived / AVG_LIFESPAN_SECONDS;
  const activeBoost = state.activeSeconds / (AVG_LIFESPAN_SECONDS * 0.001);
  return Math.min(lifeFraction + (activeBoost * 0.15) + state.gapErosion, 0.98);
}

export function classifyGap(gapMs) {
  const h = gapMs / 3_600_000;
  if (h < 1)    return 'fresh';
  if (h < 336)  return 'absent';   // 14 days
  if (h < 4380) return 'cold';     // 6 months
  return 'abandoned';
}

export function calcGapErosion(gapMs) {
  const gapDays = gapMs / 86_400_000;
  if (gapDays > 180) return 0.08;
  if (gapDays > 14)  return 0.03;
  if (gapDays > 1)   return 0.005;
  return 0;
}
