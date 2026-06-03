export const AVG_LIFESPAN_SECONDS = 2_523_600_000; // 80yr * 365.25 * 24 * 3600

// ─── Continuous Human Density Field ───────────────────────────────────────────
//
// Instead of discrete anatomical zones (which produce blob assemblies),
// we define a SINGLE continuous density function over normalized [0,1]² space.
//
// The function evaluates the probability that any given point belongs to the
// figure — using smooth mathematical operations, not geometric shapes.
//
// The result: a coherent mass that reads as human without having visible parts.
// Density is highest in the body's vertical core, tapers naturally at extremities,
// and has just enough lateral variation to imply shoulders and slight hip mass.
//
// nx ∈ [0,1], ny ∈ [0,1]
// Returns: density in [0, 1] — 0 means "outside the figure"
//
export function humanDensity(nx, ny) {
  // ── Normalize to figure-relative coordinates ──────────────────────────────
  // Figure occupies roughly [0.38,0.62] horizontally, [0.15,0.70] vertically
  // Map to figure-local space: cx=0, cy=0 = center of figure mass
  const figCX = 0.500;
  const figTop = 0.168;   // top of head
  const figBot = 0.685;   // bottom of hip
  const figH   = figBot - figTop;

  // Vertical parameter t: 0 = top of head, 1 = bottom of figure
  const t = (ny - figTop) / figH;

  // Outside vertical bounds entirely → zero
  if (t < -0.06 || t > 1.06) return 0;

  // ── Width envelope: how wide is the figure at this vertical position ───────
  // This is the key function — it defines the human silhouette as a smooth curve.
  //
  // The shape:
  //   t=0.00  head crown    — narrow, roughly 0.040 half-width
  //   t=0.10  head mid      — slightly wider: 0.055
  //   t=0.18  chin          — narrowing: 0.032
  //   t=0.24  neck          — narrowest: 0.016
  //   t=0.34  shoulders     — widens significantly: 0.085
  //   t=0.50  mid torso     — slightly tapers: 0.060
  //   t=0.63  waist         — slight narrowing: 0.050
  //   t=0.76  hips          — slight flare: 0.062
  //   t=1.00  legs crop     — tapers to zero

  // Control points (t, half-width-in-normalized-space)
  const pts = [
    [0.00, 0.038],
    [0.10, 0.054],
    [0.18, 0.032],
    [0.24, 0.016],  // neck pinch
    [0.34, 0.085],  // shoulder spread
    [0.45, 0.068],
    [0.56, 0.055],  // waist
    [0.68, 0.062],  // hips
    [0.82, 0.040],  // upper leg crop — quickly taper
    [1.00, 0.000],
  ];

  // Catmull-Rom-style smooth interpolation through control points
  const halfWidth = smoothCurve(pts, t);
  if (halfWidth <= 0) return 0;

  // Horizontal distance from figure centerline
  const dx = Math.abs(nx - figCX);

  // ── Core density column ───────────────────────────────────────────────────
  // Main probability: Gaussian falloff from centerline, envelope-controlled width
  // sigma = half of the half-width (so density is ~0.6 at the boundary)
  const sigma = halfWidth * 0.85;
  if (sigma < 0.001) return 0;
  const coreDensity = Math.exp(-(dx * dx) / (2 * sigma * sigma));

  // ── Vertical density variation ─────────────────────────────────────────────
  // Denser in the mid-torso region (chest/abdomen), slightly thinner at head.
  // Head reads as "lighter presence" — mass is in the body.
  let vertWeight;
  if (t < 0.22) {
    // Head region: moderate density
    vertWeight = 0.72 + t * (1.0 - 0.72) / 0.22;
  } else if (t < 0.60) {
    // Torso: full density
    vertWeight = 1.0;
  } else {
    // Lower body: gradual taper
    vertWeight = 1.0 - (t - 0.60) * 1.25;
  }
  vertWeight = Math.max(0, vertWeight);

  // ── Boundary softening ─────────────────────────────────────────────────────
  // Particles right at the edge of the envelope are much less probable.
  // Creates soft, atmospheric boundary instead of hard edge.
  const edgeRatio = dx / halfWidth; // 0 = center, 1 = at edge
  const edgeSoftening = 1 - edgeRatio * edgeRatio * 0.4;

  return coreDensity * vertWeight * edgeSoftening;
}

// ─── Smooth Curve Interpolation ───────────────────────────────────────────────
// Simple linear interpolation through a set of (t, v) control points.
// Smooth enough for our purposes — not Catmull-Rom, but zero ringing.
function smoothCurve(pts, t) {
  t = Math.max(pts[0][0], Math.min(pts[pts.length - 1][0], t));
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, v0] = pts[i];
    const [t1, v1] = pts[i + 1];
    if (t <= t1) {
      const f = (t - t0) / (t1 - t0);
      const sf = f * f * (3 - 2 * f); // smoothstep
      return v0 + (v1 - v0) * sf;
    }
  }
  return pts[pts.length - 1][1];
}

// ─── Erosion Timing from Position ─────────────────────────────────────────────
//
// Given a particle's normalized position (nx, ny), returns its erosion start
// value (ef threshold when it begins to fail).
//
// Logic: periphery fails first, core fails last.
// "Periphery" = far from vertical centerline AND far from body's center of mass.
//
// This replaces zone.erodeOrder — timing is derived from position, not zone label.
//
export function erodeOrderFromPosition(nx, ny) {
  const figCX = 0.500;
  const figCY = 0.430; // body's center of mass (slightly below mid-torso)
  const figTop = 0.168;
  const figBot = 0.685;

  // Vertical parameter t (same as in humanDensity)
  const t = (ny - figTop) / (figBot - figTop);

  // Horizontal distance from centerline, normalized to shoulder width
  const dxNorm = Math.abs(nx - figCX) / 0.085;

  // Vertical distance from center of mass, normalized to figure height
  const dyNorm = Math.abs(ny - figCY) / ((figBot - figTop) * 0.5);

  // Peripherality: 0 = core, 1 = extreme periphery
  // Weighted: horizontal displacement matters more than vertical
  const peripherality = Math.min(1, dxNorm * 0.65 + dyNorm * 0.35);

  // Head region gets its own timing (fails in middle, not early/late)
  if (t < 0.22) {
    // Head: fails mid-way through (after arms, before core chest)
    return 0.48 + (1 - peripherality) * 0.12; // 0.48–0.60
  }

  // Neck pinch: treated like late-periphery (fails after head)
  if (t < 0.30) {
    return 0.58 + (1 - peripherality) * 0.08; // 0.58–0.66
  }

  // Main body (shoulders down):
  // peripherality=1 → erodeOrder=0.08 (fails early)
  // peripherality=0 → erodeOrder=0.85 (fails late)
  const base = 0.08 + (1 - peripherality) * 0.77;

  // Small asymmetric perturbation: makes left/right failure slightly different
  // Uses nx directly (not abs) — right side of figure fails fractionally earlier
  const asymm = (nx - figCX) * 0.04;

  return Math.max(0.05, Math.min(0.90, base + asymm));
}

// ─── Failure Drift from Position ──────────────────────────────────────────────
//
// When a particle's structural zone fails, where does it drift?
// Instead of per-zone failDx/failDy, we derive drift from position:
// particles drift AWAY from the figure's center of mass.
//
export function failDriftFromPosition(nx, ny) {
  const figCX = 0.500;
  const figCY = 0.430;

  const dx = nx - figCX;
  const dy = ny - figCY;
  const len = Math.sqrt(dx * dx + dy * dy) || 0.01;

  // Normalize and scale: particles drift outward from COM
  // Scale: 0.12–0.22 in normalized space (fairly large displacement)
  const driftMag = 0.10 + (Math.abs(dx) / 0.085) * 0.10; // stronger for peripheral

  return {
    fdx: (dx / len) * driftMag,
    fdy: (dy / len) * driftMag * 1.2 + 0.02, // slight downward bias (gravity)
  };
}

// ─── Core Zone Test ──────────────────────────────────────────────────────────
// A particle is "core" if it's near the figure's central vertical axis
// and in the mid-body region. Core particles hold longest and dim permanently
// on the irreversible event.
export function isCorePosition(nx, ny) {
  const dxNorm = Math.abs(nx - 0.500) / 0.085;
  const figTop = 0.168, figBot = 0.685;
  const t = (ny - figTop) / (figBot - figTop);
  // Core = within 60% of centerline width, between neck and hip (t 0.25–0.75)
  return dxNorm < 0.60 && t > 0.25 && t < 0.78;
}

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
