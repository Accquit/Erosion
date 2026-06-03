import {
  setSeed, random, noise2d,
  humanDensity, erodeOrderFromPosition, failDriftFromPosition, isCorePosition
} from './math.js';

let canvas, ctx;
let particles = [];
let W, H;
let PX = 1;
let STATE_PARAMS, currentParams;
let _birthdate = 'default';

// ─── Background Colors by Mode ───────────────────────────────────────────────
// Slight desaturation and cooling as mode degrades — barely perceptible,
// just enough to change the emotional register without being legible as "effect"
const TARGET_PARAMS = {
  fresh:     { opacity: 1.00, bgR: 245, bgG: 240, bgB: 235 },
  absent:    { opacity: 0.90, bgR: 241, bgG: 239, bgB: 240 },
  cold:      { opacity: 0.74, bgR: 237, bgG: 238, bgB: 242 },
  abandoned: { opacity: 0.52, bgR: 231, bgG: 234, bgB: 244 },
};

// ─── Init ────────────────────────────────────────────────────────────────────
export function initCanvas(state, mode) {
  canvas = document.getElementById('c');
  ctx = canvas.getContext('2d', { alpha: false });
  _birthdate = state.birthdate || 'default';

  STATE_PARAMS = TARGET_PARAMS[mode];
  currentParams = { ...STATE_PARAMS };

  resize();
  window.addEventListener('resize', () => { resize(); buildParticles(state); });
  buildParticles(state);
}

// ─── Particle Generation ──────────────────────────────────────────────────────
//
// KEY PRINCIPLE — NO ZONES:
// Particles are placed using rejection sampling against humanDensity(nx, ny).
// A candidate point is accepted with probability = humanDensity(point).
// This creates a continuous, atmospheric cloud whose density naturally implies
// human proportions without assembling discrete blobs.
//
// Each particle's erosion timing is derived from its position (how peripheral it
// is), not from a zone label. Particles right at the edge of the silhouette erode
// first; the dense center-mass holds last.
//
// KEY PRINCIPLE — STRUCTURAL COHESION:
// Each particle has an anchor (ox, oy) where it lives when form is intact,
// and a failure position (failNx, failNy) where it ends up when structure
// collapses. The figure does NOT fade — it LOSES COHERENCE.
// Opacity only begins falling in the final 35% of structural displacement.
//
function buildParticles(state) {
  particles = [];

  // CRITICAL: always reset the PRNG to a deterministic state before generating
  // particles, so the figure is identical across every session for this birthdate.
  setSeed(_birthdate);

  const scarList = state.scars || [];
  const area = W * H;
  // Particle budget: denser on larger screens, capped for performance
  const totalBudget = Math.min(Math.floor(area / 90), 16000);

  // ── Figure Particles (88% of budget) ────────────────────────────────────
  // Rejection sampling: generate candidates in the figure's bounding box,
  // accept each with probability proportional to humanDensity at that point.
  //
  // Bounding box in normalized space (matches humanDensity's figure region):
  const bboxLeft  = 0.300;
  const bboxRight = 0.700;
  const bboxTop   = 0.130;
  const bboxBot   = 0.720;
  const bboxW = bboxRight - bboxLeft;
  const bboxH = bboxBot   - bboxTop;

  const figureTarget = Math.floor(totalBudget * 0.88);
  let figureCount = 0;
  let attempts = 0;
  const maxAttempts = figureTarget * 28; // generous upper bound for rejection sampling

  while (figureCount < figureTarget && attempts < maxAttempts) {
    attempts++;

    // ── Candidate position ──────────────────────────────────────────────
    // call 1, 2: uniform sample within bounding box
    const cx = bboxLeft + random() * bboxW;
    const cy = bboxTop  + random() * bboxH;

    // ── Rejection test ──────────────────────────────────────────────────
    // call 3: acceptance threshold
    const threshold = random();
    const density = humanDensity(cx, cy);

    if (threshold > density) continue; // rejected

    // ── Position accepted ───────────────────────────────────────────────
    // Derive all particle properties from its position (not a zone label)

    // ── Failure position ────────────────────────────────────────────────
    // Where this particle ends up when its structural region collapses.
    const { fdx, fdy } = failDriftFromPosition(cx, cy);
    // call 4, 5: individual perturbation prevents uniform drift
    const fPerturbX = (random() - 0.5) * 0.048;
    const fPerturbY = (random() - 0.5) * 0.034;
    const failNx = cx + fdx + fPerturbX;
    const failNy = cy + fdy + fPerturbY;

    // ── Erosion timing ──────────────────────────────────────────────────
    const baseErodeOrder = erodeOrderFromPosition(cx, cy);
    // call 6: per-particle jitter ±7% prevents wall-of-change effect
    const erodeJitter = (random() - 0.5) * 0.14;
    const erodeStart = Math.max(0.02, Math.min(0.92, baseErodeOrder + erodeJitter));
    // call 7: transition duration varies per particle
    const erodeRange = 0.12 + random() * 0.13;

    // ── Visual properties ───────────────────────────────────────────────
    // The figure has three depth layers: fg anchors, mid body, bg dust.
    // Layer distribution depends on density at this point:
    // Dense (center) → richer mix of all layers
    // Sparse (edge)  → mostly fine dust
    //
    // call 8
    const layerRoll = random();

    // Density at this point (accepted density ≥ threshold, so density > threshold)
    // Use it to modulate layer distribution
    const isRich = density > 0.55; // high-density region

    let size, baseOp;
    if (isRich) {
      if (layerRoll < 0.09) {
        size   = 2.1 + random() * 1.8;   // call 9 — fg anchor
        baseOp = 0.70 + random() * 0.28;  // call 10
      } else if (layerRoll < 0.50) {
        size   = 0.80 + random() * 1.20;  // call 9 — mid body
        baseOp = 0.45 + random() * 0.40;  // call 10
      } else {
        size   = 0.30 + random() * 0.52;  // call 9 — bg dust
        baseOp = 0.18 + random() * 0.26;  // call 10
      }
    } else {
      // Sparse regions: lighter, finer
      if (layerRoll < 0.06) {
        size   = 1.6 + random() * 1.6;    // call 9
        baseOp = 0.55 + random() * 0.26;  // call 10
      } else if (layerRoll < 0.40) {
        size   = 0.55 + random() * 0.95;  // call 9
        baseOp = 0.30 + random() * 0.32;  // call 10
      } else {
        size   = 0.24 + random() * 0.40;  // call 9
        baseOp = 0.11 + random() * 0.18;  // call 10
      }
    }

    // Density gradient: denser regions get opacity boost
    // Continuous falloff — no zone boundary artifacts
    baseOp *= (0.75 + density * 0.35);

    // Scar influence: memory scars reduce opacity near scar sites
    // (purely mathematical, no random() calls — doesn't affect PRNG determinism)
    let scarMod = 1.0;
    for (const s of scarList) {
      const dx = cx - s.x, dy = cy - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 0.005) scarMod *= 0.68 + 0.32 * (d2 / 0.005);
    }
    baseOp = Math.min(1.0, baseOp * scarMod);

    // Warm-cool tonal variation — organic color complexity without zones
    // call 11
    const toneOffset = (random() - 0.5) * 18;

    // Micro-turbulence phases — unique per particle for "unstable stillness"
    // call 12
    const phaseX = random() * 80;
    // call 13
    const phaseY = random() * 80;
    // call 14
    const phaseSpeed = 0.020 + random() * 0.065;

    // Is this particle in the structural core?
    const isCore = isCorePosition(cx, cy);

    // ── Residual opacity floor ────────────────────────────────────────────────
    // The fraction of baseOp this particle ALWAYS retains, no matter how
    // degraded the structure becomes. Asymptotic decay: opacity approaches
    // the floor but mathematically cannot reach zero.
    //
    // Core particles: 12–20% floor — faint but perceptible traces
    //   At worst (abandoned mode, full erosion): op = baseOp * 0.52 * 0.16 ≈ 0.06
    //   Still above the 0.004 render threshold. Always visible as residue.
    //
    // Peripheral particles: 4–8% floor — most will fall below render threshold
    //   At worst: op = baseOp * 0.52 * 0.06 ≈ 0.009
    //   Very borderline. Some persist as dust. Most vanish. This is correct:
    //   periphery disappears, but the structural core never fully does.
    //
    // call 15: per-particle jitter so not all core particles have the same floor
    const residualFloor = isCore
      ? 0.12 + random() * 0.08   // core: 12–20%
      : 0.04 + random() * 0.04;  // peripheral: 4–8%
    // Total: 15 random() calls per accepted particle — DETERMINISTIC ✓
    // (rejected particles used exactly 3 calls — call 1, 2, 3)

    particles.push({
      ox: cx, oy: cy,    // structural anchor
      nx: cx, ny: cy,    // current position — starts at anchor
      failNx,
      failNy,
      isCoreZone: isCore,
      erodeStart,
      erodeRange,
      size,
      baseOp,
      residualFloor,
      toneOffset,
      phaseX,
      phaseY,
      phaseSpeed,
      isAmbient: false,
    });

    figureCount++;
  }

  // ── Ambient Environmental Residue ───────────────────────────────────────
  // 9% of budget — sparse full-canvas dust that predates and outlasts the figure.
  // Reduced from 12% so more particles go to the figure for structural density.
  // Does NOT participate in structural failure. Very low opacity.
  const ambientCount = Math.floor(totalBudget * 0.09);
  for (let i = 0; i < ambientCount; i++) {
    const ox = random();                               // call 1
    const oy = random();                               // call 2
    const dx = (random() - 0.5) * 0.000040;           // call 3 — very slow drift
    const dy = (random() - 0.5) * 0.000025;           // call 4
    const size   = 0.25 + random() * 0.40;            // call 5
    const baseOp = 0.04 + random() * 0.07;            // call 6 — near invisible
    const phaseX = random() * 80;                     // call 7
    const phaseY = random() * 80;                     // call 8
    const phaseSpeed = 0.010 + random() * 0.028;      // call 9
    // Total: 9 calls per ambient particle — DETERMINISTIC ✓

    particles.push({
      ox, oy,
      nx: ox, ny: oy,
      failNx: ox, failNy: oy, // ambient doesn't fail
      isCoreZone: false,
      erodeStart: 1.5,  // never triggers (ef max = 0.98)
      erodeRange: 0.10,
      size,
      baseOp,
      toneOffset: 0,
      phaseX,
      phaseY,
      phaseSpeed,
      dx, dy,           // slow persistent drift
      isAmbient: true,
    });
  }
}

// ─── Resize ───────────────────────────────────────────────────────────────────
function resize() {
  PX = Math.min(window.devicePixelRatio || 1, 2); // cap at 2x — retina, not 3x
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width  = Math.floor(W * PX);
  canvas.height = Math.floor(H * PX);
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(PX, 0, 0, PX, 0, 0); // RESET before scale — prevents accumulation bug
}

// ─── State Lerp ───────────────────────────────────────────────────────────────
// Frame-rate independent exponential lerp — settles quickly, never snaps
function lerpParams(dt) {
  const k = 1 - Math.pow(0.0005, dt);
  currentParams.opacity += (STATE_PARAMS.opacity - currentParams.opacity) * k;
  currentParams.bgR     += (STATE_PARAMS.bgR     - currentParams.bgR)     * k;
  currentParams.bgG     += (STATE_PARAMS.bgG     - currentParams.bgG)     * k;
  currentParams.bgB     += (STATE_PARAMS.bgB     - currentParams.bgB)     * k;
}

// ─── Scan Artifact ────────────────────────────────────────────────────────────
// In cold/abandoned states, very rare thin horizontal artifact lines appear.
// Not dramatic — just a trace of something slightly wrong.
function maybeScanGlitch(mode) {
  if (mode !== 'cold' && mode !== 'abandoned') return;
  if (Math.random() > 0.0015) return;
  const top = Math.random() < 0.55;
  const band = top
    ? Math.random() * H * 0.22
    : H * 0.78 + Math.random() * H * 0.22;
  const op = mode === 'abandoned' ? 0.07 : 0.035;
  ctx.fillStyle = `rgba(148, 160, 184, ${op})`;
  ctx.fillRect(0, Math.floor(band), W, Math.random() < 0.72 ? 1 : 2);
}

// ─── Render Loop ──────────────────────────────────────────────────────────────
export function renderFrame(ts, state, getErosionFactor, mode) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = Math.min((ts - state.lastTs) / 1000, 0.1); // cap at 100ms
  state.lastTs = ts;
  state.activeSeconds += dt;

  lerpParams(dt);

  // ── Background ──────────────────────────────────────────────────────────
  ctx.fillStyle = `rgb(${Math.floor(currentParams.bgR)},${Math.floor(currentParams.bgG)},${Math.floor(currentParams.bgB)})`;
  ctx.fillRect(0, 0, W, H);

  const ef    = getErosionFactor(state);
  const tSec  = ts / 1000;

  // ── Particle Render ─────────────────────────────────────────────────────
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    // ── Structural Cohesion Progress ──────────────────────────────────
    // 0.0 = structure intact (particle at anchor)
    // 1.0 = structure failed (particle at failure position)
    const progress = p.isAmbient ? 0 :
      Math.max(0, Math.min(1, (ef - p.erodeStart) / p.erodeRange));

    // ── Position Update ────────────────────────────────────────────────
    if (p.isAmbient) {
      // Ambient: slow continuous drift, soft boundary wrap
      p.ox += p.dx;
      p.oy += p.dy;
      if (p.ox < -0.06) p.ox = 1.06; else if (p.ox > 1.06) p.ox = -0.06;
      if (p.oy < -0.06) p.oy = 1.06; else if (p.oy > 1.06) p.oy = -0.06;
      p.nx = p.ox;
      p.ny = p.oy;
    } else {
      // ── Structural lerp: anchor → failure position ─────────────────
      // At ef < erodeStart, progress=0, particle is AT anchor. Form intact.
      // As ef rises through (erodeStart → erodeStart+erodeRange), particle
      // moves toward its failure position. Opacity holds until progress=0.65.
      const targetNx = p.ox + (p.failNx - p.ox) * progress;
      const targetNy = p.oy + (p.failNy - p.oy) * progress;

      // Micro-turbulence: noise-driven, NOT sine waves (avoids periodic "breathing" feel)
      // Scale grows as structure fails — particles become increasingly unstable
      const nt = tSec * p.phaseSpeed;
      const turbScale = 0.000082 + progress * 0.000270;
      const jX = noise2d(p.phaseX + nt,          p.phaseY       ) * turbScale;
      const jY = noise2d(p.phaseX,          p.phaseY + nt * 0.63) * turbScale * 0.75;

      // ── Localized structural stress ─────────────────────────────────
      // A structure under load is never perfectly still. Different regions
      // experience different levels of cohesion strain simultaneously.
      // Individual particles oscillate within their regional stress context.
      //
      // Two independent noise layers:
      let bX = 0, bY = 0;
      if (progress < 0.40) {
        const fade = 1.0 - progress / 0.40; // 1.0 at intact, 0.0 at erosion start

        // ── Layer 1: Regional stress (slow, position-based) ────────────
        const rt = tSec * 0.0031;
        const rX = noise2d(p.ox * 9.0 + rt,        p.oy * 9.0 + rt * 0.58) * 0.00048;
        const rY = noise2d(p.ox * 9.0 + rt * 0.73, p.oy * 9.0 + rt        ) * 0.00036;

        // ── Layer 2: Micro-instability (faster, per-particle) ──────────
        // Higher frequency than regional layer (~0.016 Hz) but much smaller
        // amplitude. Creates the sense of individual particles being unable
        // to perfectly hold position — statistical assembly under strain.
        const mt = tSec * 0.016;
        const mX = noise2d(p.phaseX * 0.038 + mt,        p.phaseY * 0.038        ) * 0.00022;
        const mY = noise2d(p.phaseX * 0.038,        p.phaseY * 0.038 + mt * 0.79) * 0.00016;

        // ── Regional stress modulates micro amplitude ──────────────────
        // In high-stress regions (large regional displacement), micro-
        // instability is slightly amplified — particles in strained regions
        // oscillate more. In calm regions, micro-instability is damped.
        // This is the key to "localized cohesion stress" — it's not uniform.
        const stressMag = Math.sqrt(rX * rX + rY * rY) / 0.00060; // 0-1 approx
        const microScale = 1.0 + stressMag * 0.55;

        bX = (rX + mX * microScale) * fade;
        bY = (rY + mY * microScale) * fade;
      }

      p.nx = targetNx + jX + bX;
      p.ny = targetNy + jY + bY;
    }

    // ── Opacity ────────────────────────────────────────────────────────
    // The particle holds its opacity while it's MOVING (progress 0 → 0.65).
    // Only in the final 35% of displacement does opacity fall toward its floor.
    //
    // ASYMPTOTIC DEGRADATION — opacity never reaches zero:
    //   opScale = floor + (1 - floor) * (1 - opProgress)
    //   At opProgress=0: opScale = floor + (1-floor) = 1.0    (full opacity)
    //   At opProgress=1: opScale = floor               (minimum — permanent residue)
    //
    // Core particles hold 12–20% of baseOp permanently.
    // Peripheral particles hold 4–8% (many fall below 0.004 render threshold).
    // The structural core never fully disappears — only becomes harder to read.
    const opFadeStart = 0.65;
    const opProgress  = Math.max(0, (progress - opFadeStart) / (1 - opFadeStart));
    const floor = p.isAmbient ? 0 : p.residualFloor;
    const opScale = floor + (1.0 - floor) * (1.0 - opProgress);
    let op = p.baseOp * currentParams.opacity * opScale;

    // ── Irreversible Core Collapse ─────────────────────────────────────
    // After the irreversible moment, core dims permanently to 22% of op.
    // The residual floor still applies beneath this — the absolute minimum
    // is baseOp * currentParams.opacity * floor * 0.22, not zero.
    if (state.irreversible && p.isCoreZone) {
      op *= 0.22;
    }

    if (op <= 0.004) continue; // skip invisible particles

    // ── Color ──────────────────────────────────────────────────────────
    // Near-black base with per-particle warm/cool tonal variation.
    // The variation is subtle — all particles read as "dark" — but the mix
    // creates organic density that doesn't read as "monochrome dots"
    const base = 36;
    const tone = p.toneOffset;
    const r = Math.max(10, Math.min(255, Math.round(base + (tone > 0 ? tone * 0.9 : 0))));
    const g = Math.max(10, Math.min(255, Math.round(base + Math.abs(tone) * 0.22)));
    const b = Math.max(10, Math.min(255, Math.round(base + (tone < 0 ? -tone * 0.9 : 0))));

    const px = p.nx * W;
    const py = p.ny * H;

    ctx.fillStyle = `rgba(${r},${g},${b},${op})`;

    // Render method depends on size:
    // Large particles (fg anchors) → circles: gives organic feeling, less "pixel grid"
    // Small particles (dust/mid)   → fast rects: performance critical at 16k particles
    if (p.size >= 2.0) {
      ctx.beginPath();
      ctx.arc(px, py, p.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(px, py, p.size, p.size);
    }
  }

  maybeScanGlitch(mode);
}
