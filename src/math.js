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
  const figTop = 0.168;   // top of head
  const figBot = 0.685;   // bottom of hip
  const figH   = figBot - figTop;

  // Vertical parameter t: 0 = top of head, 1 = bottom of figure
  const t = (ny - figTop) / figH;

  // Outside vertical bounds entirely → zero
  if (t < -0.06 || t > 1.06) return 0;

  // ── Posture lean: spine centerline shifts with vertical position ───────────
  // A standing figure is never perfectly vertical — weight shifts slightly,
  // posture creates asymmetric lean. This is NOT anatomy — it's the implied
  // center-of-gravity curve that the brain reads as "someone standing."
  //
  // Upper body (t=0.15 shoulder): shifts 0.006 left — slight left weight carry
  // Mid torso (t=0.50):           shifts 0.002 left — torso gravitational center
  // Lower body (t=0.75 hip):      shifts 0.003 right — hip counter-balance
  //
  // The result is a barely-perceptible S-lean. The viewer can't name it,
  // but the brain registers "someone standing with weight."
  let spineOffset;
  if (t < 0.30) {
    // Head/upper: lean slightly left
    spineOffset = -0.005 * (t / 0.30);
  } else if (t < 0.55) {
    // Shoulder/chest: peak left lean then recovering
    const f = (t - 0.30) / 0.25;
    spineOffset = -0.005 + f * 0.007; // -0.005 → +0.002
  } else {
    // Lower: slight right counter-balance
    const f = Math.min(1, (t - 0.55) / 0.25);
    spineOffset = 0.002 + f * 0.003; // 0.002 → 0.005
  }
  const spineCX = 0.500 + spineOffset;

  // ── Width envelope: how wide is the figure at this vertical position ───────
  // Control points (t, half-width-in-normalized-space)
  // Key changes from previous version:
  //   - neck wider (0.024 not 0.016) — prevents visible gap breaking continuity
  //   - shoulders wider (0.092) — more structural mass at top of torso
  //   - torso wider (0.072) — core column feels more present, less thin
  const pts = [
    [0.00, 0.040],
    [0.10, 0.057],
    [0.18, 0.033],
    [0.24, 0.030],  // neck — wider for vertical continuity (was 0.024)
    [0.34, 0.092],  // shoulders — broader for structural weight
    [0.46, 0.074],  // upper chest — substantial core mass
    [0.57, 0.058],  // waist
    [0.68, 0.065],  // hips — slight flare
    [0.82, 0.042],  // upper leg crop
    [1.00, 0.000],
  ];

  const halfWidth = smoothCurve(pts, t);
  if (halfWidth <= 0) return 0;

  // Horizontal distance from the posture-adjusted spine centerline
  const dx = Math.abs(nx - spineCX);

  // ── Core density column ───────────────────────────────────────────────────
  // sigma increased from 0.85 → 1.05: denser core, particles concentrate more
  // at the structural center rather than being uniformly spread to the edge.
  // This gives the figure a sense of internal mass, not just silhouette.
  const sigma = halfWidth * 1.05;
  if (sigma < 0.001) return 0;
  const coreDensity = Math.exp(-(dx * dx) / (2 * sigma * sigma));

  // ── Vertical density variation ─────────────────────────────────────────────
  // Torso holds at full density longer before tapering.
  // Head region starts stronger (0.78 → 1.0 not 0.72 → 1.0) — more presence.
  let vertWeight;
  if (t < 0.20) {
    // Head: builds from 0.78 to full — less "ghostly" at the top
    vertWeight = 0.78 + t * (1.0 - 0.78) / 0.20;
  } else if (t < 0.66) {
    // Torso/shoulder/waist: full density — the body's structural middle holds
    vertWeight = 1.0;
  } else {
    // Lower body: taper — but less aggressively than before
    vertWeight = 1.0 - (t - 0.66) * 1.15;
  }
  vertWeight = Math.max(0, vertWeight);

  // ── Boundary softening ─────────────────────────────────────────────────────
  // Stronger softening (0.4 → 0.55): boundary particles are less probable,
  // making the core feel denser and more concentrated relative to edges.
  // The figure reads as having INTERNAL MASS, not just an outline.
  const edgeRatio = dx / halfWidth;
  const edgeSoftening = 1 - edgeRatio * edgeRatio * 0.55;

  let density = coreDensity * vertWeight * edgeSoftening;

  // ── Vertical spine connector ───────────────────────────────────────────────
  // A narrow extra-density Gaussian running along the central vertical axis
  // from the base of the head through the upper chest. This is not anatomy —
  // it's a probability boost that ensures the vertical column never has a
  // perceptible gap even where the width envelope narrows at the neck.
  //
  // The brain uses vertical continuity as a primary cue for 'is this one thing?'
  // Without this boost, the narrow neck makes the head feel detached.
  // With it: the figure reads as a single vertical mass despite width variation.
  if (t > 0.12 && t < 0.46) {
    // Narrow central Gaussian: sigma=0.018, so significant only within ~0.036 of center
    const spineGauss = Math.exp(-(dx * dx) / (2 * 0.018 * 0.018));
    // Taper at top (t=0.12–0.20) and bottom (t=0.38–0.46) of connector region
    const spineTop = t < 0.20 ? (t - 0.12) / 0.08 : 1.0;
    const spineBot = t > 0.38 ? 1.0 - (t - 0.38) / 0.08 : 1.0;
    const connectorBoost = spineGauss * spineTop * spineBot * 0.28;
    density = Math.min(1.0, density + connectorBoost);
  }

  // ── Upper chest coherence boost ───────────────────────────────────────────
  // The upper chest (t=0.32–0.50) is where the figure's structural identity
  // concentrates most strongly. A very small extra density boost near the
  // centerline reinforces the sense of mass there without adding any shape.
  if (t > 0.30 && t < 0.52 && dx < 0.055) {
    const chestGauss = Math.exp(-(dx * dx) / (2 * 0.038 * 0.038));
    const chestTaper = (t < 0.38 ? (t - 0.30) / 0.08 : 1.0) *
                       (t > 0.44 ? 1.0 - (t - 0.44) / 0.08 : 1.0);
    density = Math.min(1.0, density + chestGauss * chestTaper * 0.12);
  }

  return density;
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
