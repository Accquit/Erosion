import { ZONES, CORE_ZONES, setSeed, random, noise2d } from './math.js';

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
// KEY PRINCIPLE: each particle has a structural anchor (ox, oy) where it lives
// when form is intact, and a failure position (failNx, failNy) where it ends up
// when structure collapses. The figure does NOT fade — it LOSES COHERENCE.
// Opacity only begins falling in the final 35% of structural displacement.
function buildParticles(state) {
  particles = [];

  // CRITICAL: always reset the PRNG to a deterministic state before generating
  // particles, so the figure is identical across every session for this birthdate.
  // This must happen regardless of what random() calls occurred before this point.
  setSeed(_birthdate);

  const scarList = state.scars || [];
  const area = W * H;
  // Particle budget: denser on larger screens, capped for performance
  const totalBudget = Math.min(Math.floor(area / 88), 17000);

  // Total zone density weight
  let totalDensity = 0;
  for (const z of ZONES) totalDensity += z.density;

  // ── Zone Particles ──────────────────────────────────────────────────────
  // 88% of budget — the figure itself
  for (const zone of ZONES) {
    const count = Math.floor(totalBudget * 0.88 * (zone.density / totalDensity));
    const isCoreZone = CORE_ZONES.has(zone.id);

    for (let i = 0; i < count; i++) {
      // Uniform sampling within ellipse — EXACTLY 2 random() calls per particle
      // (angle + radius) — guaranteed deterministic regardless of zone order
      const angle = random() * Math.PI * 2;           // call 1
      const r = Math.sqrt(random());                   // call 2 — sqrt for uniform disk
      const ox = zone.cx + Math.cos(angle) * r * zone.rx;
      const oy = zone.cy + Math.sin(angle) * r * zone.ry;

      // r ∈ [0, 1]: distance from zone center (normalized)
      // Used for density gradient: center of zone is denser, edge is thinner
      const centralityBoost = (1 - r) * 0.35; // adds up to 35% opacity boost at center

      // ── Failure Position ──────────────────────────────────────────────
      // Where this particle ends up when its structural zone collapses.
      // = anchor + zone drift direction + small seeded individual perturbation
      // Individual perturbation makes failure look organic not uniform
      const fPerturbX = (random() - 0.5) * 0.055;    // call 3
      const fPerturbY = (random() - 0.5) * 0.040;    // call 4
      const failNx = ox + zone.failDx + fPerturbX;
      const failNy = oy + zone.failDy + fPerturbY;

      // ── Erosion Window ────────────────────────────────────────────────
      // Per-particle jitter ±7% of ef scale prevents all zone particles
      // moving at exactly the same time — staggered, organic, not a wall of change
      const erodeJitter = (random() - 0.5) * 0.14;   // call 5
      const erodeStart = Math.max(0.02, Math.min(0.92, zone.erodeOrder + erodeJitter));
      // Range: how long (in ef units) the transition takes
      const erodeRange = 0.13 + random() * 0.12;      // call 6 — 13-25% of ef scale

      // ── Particle Visual Properties ────────────────────────────────────
      // Three sub-layers within each zone: fg anchors, mid body, bg dust
      // Chosen proportions differ between core zones and peripheral zones
      const layerRoll = random();                      // call 7

      let size, baseOp;
      if (isCoreZone) {
        if (layerRoll < 0.10) {
          size   = 2.2 + random() * 2.0;              // call 8 — fg anchor
          baseOp = 0.72 + random() * 0.28;            // call 9
        } else if (layerRoll < 0.52) {
          size   = 0.85 + random() * 1.25;            // call 8 — mid body
          baseOp = 0.48 + random() * 0.42;            // call 9
        } else {
          size   = 0.32 + random() * 0.55;            // call 8 — bg dust
          baseOp = 0.20 + random() * 0.28;            // call 9
        }
      } else {
        // Peripheral zones (arms, shoulders) are sparser and lighter
        if (layerRoll < 0.07) {
          size   = 1.8 + random() * 1.8;              // call 8
          baseOp = 0.60 + random() * 0.28;            // call 9
        } else if (layerRoll < 0.44) {
          size   = 0.65 + random() * 1.05;            // call 8
          baseOp = 0.36 + random() * 0.36;            // call 9
        } else {
          size   = 0.28 + random() * 0.42;            // call 8
          baseOp = 0.15 + random() * 0.22;            // call 9
        }
      }

      // Apply centrality boost — dense at zone center
      baseOp *= (1 + centralityBoost);

      // Scar influence: memory scars reduce opacity near scar sites (purely mathematical,
      // no random() calls — doesn't affect PRNG determinism)
      let scarMod = 1.0;
      for (const s of scarList) {
        const dx = ox - s.x, dy = oy - s.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 0.005) scarMod *= 0.68 + 0.32 * (d2 / 0.005);
      }
      baseOp = Math.min(1.0, baseOp * scarMod);

      // Warm-cool tonal variation — gives the figure organic color complexity
      // Core zones lean slightly warmer; arms/periphery lean cooler
      const toneOffset = (random() - 0.5) * 20 * (isCoreZone ? 1.0 : 0.55); // call 10

      // Micro-turbulence phases — unique per particle for "unstable stillness"
      const phaseX = random() * 80;                   // call 11
      const phaseY = random() * 80;                   // call 12
      const phaseSpeed = 0.022 + random() * 0.070;   // call 13 — how fast noise field evolves

      // Total: 13 random() calls per particle, always — DETERMINISTIC ✓

      particles.push({
        ox, oy,           // structural anchor (where particle lives when form is intact)
        nx: ox,           // current x — starts at anchor
        ny: oy,           // current y — starts at anchor
        failNx,           // where particle drifts when zone collapses
        failNy,
        zoneId: zone.id,
        isCoreZone,
        erodeStart,       // ef value when this particle begins moving
        erodeRange,       // ef range over which the drift completes
        size,
        baseOp,
        toneOffset,
        phaseX,
        phaseY,
        phaseSpeed,
        isAmbient: false,
      });
    }
  }

  // ── Ambient Environmental Residue ───────────────────────────────────────
  // 12% of budget — sparse full-canvas dust that predates and outlasts the figure.
  // Does NOT participate in structural failure. Very low opacity.
  // erodeStart=1.5 means progress=0 always (ef capped at 0.98)
  const ambientCount = Math.floor(totalBudget * 0.12);
  for (let i = 0; i < ambientCount; i++) {
    const ox = random();                               // call 1
    const oy = random();                               // call 2
    const dx = (random() - 0.5) * 0.000040;           // call 3 — very slow drift
    const dy = (random() - 0.5) * 0.000025;           // call 4
    const size   = 0.25 + random() * 0.40;            // call 5
    const baseOp = 0.05 + random() * 0.08;            // call 6 — near invisible
    const phaseX = random() * 80;                     // call 7
    const phaseY = random() * 80;                     // call 8
    const phaseSpeed = 0.012 + random() * 0.030;      // call 9
    // Total: 9 calls per ambient particle — DETERMINISTIC ✓

    particles.push({
      ox, oy,
      nx: ox, ny: oy,
      failNx: ox, failNy: oy, // ambient doesn't fail
      zoneId: 'ambient',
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
      // This is the core of the system:
      // At ef < erodeStart, progress=0, particle is AT anchor. Form intact.
      // As ef rises through (erodeStart → erodeStart+erodeRange), particle
      // moves toward its failure position. Opacity holds until progress=0.65.
      const targetNx = p.ox + (p.failNx - p.ox) * progress;
      const targetNy = p.oy + (p.failNy - p.oy) * progress;

      // Micro-turbulence: noise-driven, NOT sine waves (avoids periodic "breathing" feel)
      // Scale grows as structure fails — particles become increasingly unstable
      const nt = tSec * p.phaseSpeed;
      const turbScale = 0.000085 + progress * 0.000280;
      const jX = noise2d(p.phaseX + nt,          p.phaseY       ) * turbScale;
      const jY = noise2d(p.phaseX,          p.phaseY + nt * 0.63) * turbScale * 0.75;

      p.nx = targetNx + jX;
      p.ny = targetNy + jY;
    }

    // ── Opacity ────────────────────────────────────────────────────────
    // CRITICAL DESIGN PRINCIPLE:
    // The particle holds its opacity while it's MOVING (progress 0 → 0.65).
    // Only in the final 35% of displacement does opacity fall to zero.
    // This means: you see the structure MOVING before you see it DISAPPEARING.
    // The horror is coherence loss, not particle loss.
    const opFadeStart = 0.65;
    const opProgress  = Math.max(0, (progress - opFadeStart) / (1 - opFadeStart));
    // Linear fade in the last 35%: still visible at 65% displaced, gone at 100%
    let op = p.baseOp * currentParams.opacity * (1 - opProgress);

    // ── Irreversible Core Collapse ─────────────────────────────────────
    // After the irreversible moment, the core zones lose their anchor opacity.
    // Not a dramatic effect — just the center going very quiet, permanently.
    if (state.irreversible && p.isCoreZone) {
      op *= 0.22;
    }

    if (op <= 0.004) continue; // skip invisible particles

    // ── Color ──────────────────────────────────────────────────────────
    // Near-black base with per-particle warm/cool tonal variation.
    // Warm particles: slightly elevated red channel (not orange, just dark warm)
    // Cool particles: slightly elevated blue channel (not blue, just dark cool)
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
    // Small particles (dust/mid)   → fast rects: performance critical at 17k particles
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
