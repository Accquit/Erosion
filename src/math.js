export const AVG_LIFESPAN_SECONDS = 2_523_600_000; // 80yr * 365.25 * 24 * 3600

// Silhouette density grid (24x24) — human figure, centered, with clear negative space
// Designed to feel like a faded scan of a person — head, neck, shoulders, torso, hips
// Reads top-to-bottom (row 0 = top of canvas)
export const SILHOUETTE_WEIGHTS = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,1,2,3,3,3,2,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,1,4,7,8,8,7,4,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,2,6,9,9,9,9,6,2,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,1,5,8,9,9,8,5,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,2,5,6,6,5,2,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,1,3,4,4,3,1,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,1,3,5,6,7,7,6,5,3,1,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,1,4,7,8,9,9,9,9,8,7,4,1,0,0,0,0,0,0,0],
  [0,0,0,0,0,2,6,8,9,9,9,9,9,9,8,6,2,0,0,0,0,0,0,0],
  [0,0,0,0,0,2,7,9,9,9,9,9,9,9,9,7,2,0,0,0,0,0,0,0],
  [0,0,0,0,1,4,7,9,9,9,9,9,9,9,9,7,4,1,0,0,0,0,0,0],
  [0,0,0,0,1,4,8,9,9,9,9,9,9,9,9,8,4,1,0,0,0,0,0,0],
  [0,0,0,0,1,3,7,9,9,9,9,9,9,9,9,7,3,1,0,0,0,0,0,0],
  [0,0,0,0,0,2,6,8,9,9,9,9,9,9,8,6,2,0,0,0,0,0,0,0],
  [0,0,0,0,0,1,4,7,8,9,9,9,8,7,4,1,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,2,5,7,8,9,8,7,5,2,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,1,3,6,8,8,8,6,3,1,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,2,5,7,8,7,5,2,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,1,4,6,7,6,4,1,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,2,4,5,4,2,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,1,2,1,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
];

export const GRID_SIZE = 24;

// Seeded PRNG — Mulberry32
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

// Smooth noise — value noise with cubic interpolation
const _noiseTable = new Float32Array(512);
let _noiseInit = false;
let _noiseSeedVal = 0;
export function seedNoise(s) { _noiseSeedVal = s; _noiseInit = false; }
function _initNoise() {
  if (_noiseInit) return;
  _noiseInit = true;
  let h = _noiseSeedVal;
  for (let i = 0; i < 256; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    _noiseTable[i] = _noiseTable[i + 256] = (((h >>> 0) / 4294967296) * 2 - 1);
  }
}
function _smoothstep(t) { return t * t * (3 - 2 * t); }
export function noise1d(x) {
  _initNoise();
  const ix = Math.floor(x) & 255;
  const fx = x - Math.floor(x);
  return _noiseTable[ix] + (_noiseTable[ix + 1] - _noiseTable[ix]) * _smoothstep(fx);
}
export function noise2d(x, y) {
  _initNoise();
  const ix = Math.floor(x) & 255;
  const iy = Math.floor(y) & 255;
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const v00 = _noiseTable[ix + _noiseTable[iy] * 31 & 255];
  const v10 = _noiseTable[(ix+1) + _noiseTable[iy] * 31 & 255];
  const v01 = _noiseTable[ix + _noiseTable[(iy+1)&255] * 31 & 255];
  const v11 = _noiseTable[(ix+1) + _noiseTable[(iy+1)&255] * 31 & 255];
  const sx = _smoothstep(fx);
  const sy = _smoothstep(fy);
  return v00 + (v10 - v00) * sx + (v01 - v00) * sy + (v00 - v10 - v01 + v11) * sx * sy;
}

export function getErosionFactor(state) {
  if (!state.birthdate) return 0;
  const birthTs = new Date(state.birthdate).getTime();
  const secondsLived = (Date.now() - birthTs) / 1000;
  const lifeFraction = secondsLived / AVG_LIFESPAN_SECONDS;
  const activeBoost = state.activeSeconds / (AVG_LIFESPAN_SECONDS * 0.001);
  const combined = lifeFraction + (activeBoost * 0.15) + state.gapErosion;
  return Math.min(combined, 0.98);
}

export function classifyGap(gapMs) {
  const h = gapMs / 3_600_000;
  if (h < 1) return 'fresh';
  if (h < 336) return 'absent';   // 14 days
  if (h < 4380) return 'cold';    // 6 months
  return 'abandoned';
}

export function calcGapErosion(gapMs) {
  const gapDays = gapMs / 86_400_000;
  if (gapDays > 180) return 0.08;
  if (gapDays > 14)  return 0.03;
  if (gapDays > 1)   return 0.005;
  return 0;
}
