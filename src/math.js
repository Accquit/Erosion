export const AVG_LIFESPAN_SECONDS = 2_523_600_000; // 80yr * 365.25 * 24 * 3600
export const HEARTBEATS_PER_SEC = 1.2; // 72bpm
export const BREATHS_PER_SEC = 0.267; // 16/min

// Silhouette density grid (16x16)
// Higher numbers = higher probability of particle spawn
export const SILHOUETTE_WEIGHTS = [
  [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
  [0,0,0,0,0,0,0,2,2,0,0,0,0,0,0,0],
  [0,0,0,0,0,1,5,8,8,5,1,0,0,0,0,0],
  [0,0,0,0,1,3,7,9,9,7,3,1,0,0,0,0],
  [0,0,0,0,1,4,8,9,9,8,4,1,0,0,0,0],
  [0,0,0,0,1,4,7,8,8,7,4,1,0,0,0,0],
  [0,0,0,1,2,5,6,6,6,6,5,2,1,0,0,0],
  [0,0,1,4,6,7,7,7,7,7,7,6,4,1,0,0],
  [0,1,4,7,8,8,8,8,8,8,8,8,7,4,1,0],
  [0,3,6,8,9,9,9,9,9,9,9,9,8,6,3,0],
  [1,5,7,9,9,9,9,9,9,9,9,9,9,7,5,1],
  [1,5,8,9,9,9,9,9,9,9,9,9,9,8,5,1],
  [2,6,8,9,9,9,9,9,9,9,9,9,9,8,6,2],
  [2,6,8,8,9,9,9,9,9,9,9,8,8,6,2,2],
  [2,5,7,8,8,8,9,9,9,8,8,8,7,5,2,2],
  [1,4,6,7,7,7,8,8,8,7,7,7,6,4,1,1]
];

// Seeded PRNG
let seed = 0;
export function setSeed(str) {
  // simple string hash
  let h = 0xdeadbeef;
  for(let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 2654435761);
  }
  seed = (h ^ h >>> 16) >>> 0;
}

export function random() {
  // Mulberry32
  let t = seed += 0x6D2B79F5;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

export function gaussRand(mean, std) {
  const u = 1 - random();
  const v = random();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return mean + z * std;
}

export function getErosionFactor(state) {
  if (!state.birthdate) return 0;
  const birthTs = new Date(state.birthdate).getTime();
  const secondsLived = (Date.now() - birthTs) / 1000;
  const lifeFraction = secondsLived / AVG_LIFESPAN_SECONDS; // e.g. 0.31 at age 25
  const activeBoost = state.activeSeconds / (AVG_LIFESPAN_SECONDS * 0.001);
  const combined = lifeFraction + (activeBoost * 0.15) + state.gapErosion;
  return Math.min(combined, 0.98); // never fully empty until naturally
}

export function classifyGap(gapMs) {
  const h = gapMs / 3_600_000;
  if (h < 1) return "fresh";
  if (h < 336) return "absent"; // 14 days
  if (h < 4380) return "cold"; // 6 months
  return "abandoned";
}

export function calcGapErosion(gapMs) {
  const gapDays = gapMs / 86_400_000;
  let damage = 0;
  if (gapDays > 180) damage = 0.08; // 6mo+ : 8% permanent damage
  else if (gapDays > 14) damage = 0.03; // 2wk+ : 3% permanent damage
  else if (gapDays > 1) damage = 0.005; // 1day+: 0.5% permanent damage
  return damage;
}
