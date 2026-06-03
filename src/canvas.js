import { SILHOUETTE_WEIGHTS, GRID_SIZE, random, gaussRand, noise2d, seedNoise } from './math.js';

let canvas, ctx;
let particles = [];
let W, H;
let _stateRef, _modeRef;

// Pixel ratio
let PX = 1;

const TARGET_PARAMS = {
  fresh:     { drift: 1.0, opacity: 1.0,  bgR: 245, bgG: 240, bgB: 235 },
  absent:    { drift: 0.7, opacity: 0.88, bgR: 240, bgG: 238, bgB: 240 },
  cold:      { drift: 0.4, opacity: 0.72, bgR: 236, bgG: 238, bgB: 242 },
  abandoned: { drift: 0.15,opacity: 0.50, bgR: 230, bgG: 234, bgB: 244 }
};

let STATE_PARAMS, currentParams;

// ─── Layers ───────────────────────────────────────────────────────────────────
// Three depth layers: background dust, mid-layer body, foreground accents
const LAYER_CONFIG = [
  { weight: 0.18, sizeMin: 0.4,  sizeMax: 0.9,  opMul: 0.35, speed: 0.3,  scatter: 2.0  }, // bg dust
  { weight: 0.62, sizeMin: 0.8,  sizeMax: 2.0,  opMul: 0.80, speed: 1.0,  scatter: 1.0  }, // core body
  { weight: 0.20, sizeMin: 2.0,  sizeMax: 4.0,  opMul: 1.20, speed: 0.5,  scatter: 0.6  }, // fg anchors
];

export function initCanvas(state, mode) {
  canvas = document.getElementById('c');
  ctx = canvas.getContext('2d', { alpha: false });
  _stateRef = state;
  _modeRef = mode;

  // Seed noise with the user's state hash so visual noise is deterministic
  seedNoise(state.firstVisit & 0xFFFF);

  STATE_PARAMS = TARGET_PARAMS[mode];
  currentParams = { ...STATE_PARAMS };

  resize();
  window.addEventListener('resize', () => {
    resize();
    buildParticles(state);
  });

  buildParticles(state);
}

function buildParticles(state) {
  particles = [];

  // Pre-compute silhouette total weight
  let totalWeight = 0;
  for (let r = 0; r < GRID_SIZE; r++)
    for (let c = 0; c < GRID_SIZE; c++)
      totalWeight += SILHOUETTE_WEIGHTS[r][c];

  // Dynamic count based on viewport area
  const area = W * H;
  const baseCount = Math.min(Math.floor(area / 110), 18000);

  // Pre-bake scar distances (O(scars) per particle — cheap)
  const scarList = state.scars || [];

  // ── Build each layer ──
  for (const [layerIdx, layer] of LAYER_CONFIG.entries()) {
    const count = Math.floor(baseCount * layer.weight);

    for (let i = 0; i < count; i++) {
      // Weighted random cell from silhouette grid
      let rVal = random() * totalWeight;
      let cellX = 0, cellY = 0;

      outer: for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          rVal -= SILHOUETTE_WEIGHTS[r][c];
          if (rVal <= 0) { cellX = c; cellY = r; break outer; }
        }
      }

      // Scatter within cell, with layer-specific tightness
      const scatter = layer.scatter;
      const nx = Math.max(0, Math.min(1, (cellX + 0.5 + (random() - 0.5) * scatter) / GRID_SIZE));
      const ny = Math.max(0, Math.min(1, (cellY + 0.5 + (random() - 0.5) * scatter) / GRID_SIZE));

      // Scar influence — reduce base opacity near scar sites
      let scarMod = 1.0;
      for (const s of scarList) {
        const dx = nx - s.x, dy = ny - s.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 0.004) scarMod *= 0.75 + 0.25 * (d2 / 0.004);
      }

      const size = layer.sizeMin + random() * (layer.sizeMax - layer.sizeMin);
      const baseOp = (0.25 + random() * 0.6) * layer.opMul * scarMod;

      // Warm-cool tonal variation: some particles lean slightly warm, some cool
      const toneOffset = (random() - 0.5) * 18;  // ±9 on each channel
      const isWarm = random() > 0.5;

      // Unique drift vector per particle, very slow
      const speed = layer.speed;
      const dx = (random() - 0.5) * 0.00006 * speed;
      const dy = (random() - 0.5) * 0.00004 * speed;

      // Noise phase — unique per particle, drives micro-turbulence
      const phaseX = random() * 100;
      const phaseY = random() * 100;
      const phaseSpeed = 0.04 + random() * 0.12; // how fast noise evolves

      particles.push({
        nx, ny,
        ox: nx, oy: ny, // original position for bounded wander
        size,
        baseOp,
        dx, dy,
        layer: layerIdx,
        phaseX, phaseY, phaseSpeed,
        toneOffset: isWarm ? toneOffset : -toneOffset,
        decayThreshold: 0.1 + random() * 0.88, // staggered, organic die-off
        irreversibleCluster: (nx > 0.3 && nx < 0.7 && ny > 0.2 && ny < 0.8), // core body zone
        wander: random() * Math.PI * 2, // long-timescale wander angle
        wanderRate: (random() - 0.5) * 0.0003,
      });
    }
  }
}

function resize() {
  PX = Math.min(window.devicePixelRatio || 1, 2); // cap at 2x for perf
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.floor(W * PX);
  canvas.height = Math.floor(H * PX);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(PX, 0, 0, PX, 0, 0); // reset transform before scale
}

function lerpParams(dt) {
  const k = 1 - Math.pow(0.001, dt); // exponential lerp — frame-rate independent
  currentParams.drift   += (STATE_PARAMS.drift   - currentParams.drift)   * k;
  currentParams.opacity += (STATE_PARAMS.opacity - currentParams.opacity) * k;
  currentParams.bgR     += (STATE_PARAMS.bgR     - currentParams.bgR)     * k;
  currentParams.bgG     += (STATE_PARAMS.bgG     - currentParams.bgG)     * k;
  currentParams.bgB     += (STATE_PARAMS.bgB     - currentParams.bgB)     * k;
}

function maybeScanGlitch(mode) {
  if (mode !== 'cold' && mode !== 'abandoned') return;
  if (Math.random() > 0.0025) return;

  // Thin horizontal artifact line, positioned near top or bottom
  const band = Math.random() < 0.6 ? Math.random() * H * 0.2 : H * 0.8 + Math.random() * H * 0.2;
  const op = mode === 'abandoned' ? 0.10 : 0.05;
  const thickness = Math.random() < 0.7 ? 1 : 2;

  ctx.fillStyle = `rgba(160, 172, 195, ${op})`;
  ctx.fillRect(0, Math.floor(band), W, thickness);
}

export function renderFrame(ts, state, getErosionFactor, mode) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = Math.min((ts - state.lastTs) / 1000, 0.1); // cap at 100ms
  state.lastTs = ts;
  state.activeSeconds += dt;

  lerpParams(dt);

  // Background
  const bgR = Math.floor(currentParams.bgR);
  const bgG = Math.floor(currentParams.bgG);
  const bgB = Math.floor(currentParams.bgB);
  ctx.fillStyle = `rgb(${bgR},${bgG},${bgB})`;
  ctx.fillRect(0, 0, W, H);

  const ef = getErosionFactor(state);
  const timeSec = ts / 1000;

  // Domain-warp erosion: noise field controls WHERE erosion bites in
  // Erosion front advances from top-down as ef increases, but is warped horizontally
  // Each particle's effective erosion = ef + domain-warped boundary contribution

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];

    // ── Domain-warped erosion boundary ──
    // Noise field displaces the erosion front — looks like fractal fingers eating in
    const warpX = noise2d(p.nx * 4.5 + 1.0, timeSec * 0.004) * 0.15;
    const warpY = noise2d(p.ny * 3.5 + 7.0, timeSec * 0.003) * 0.12;
    const warpedNx = p.nx + warpX;
    const warpedNy = p.ny + warpY;

    // Erosion probability per-particle: particles near center die later
    // Combines life fraction with spatial warp + individual decay threshold
    const spatialErosion = ef * (0.7 + noise2d(warpedNx * 5, warpedNy * 5) * 0.6);
    const deterioration = Math.max(0, (spatialErosion - p.decayThreshold) * 2.5);
    if (deterioration >= 1.0) continue; // fully decayed — skip render

    // ── Opacity ──
    let op = p.baseOp * currentParams.opacity * (1.0 - deterioration);
    if (op <= 0.002) continue;

    // ── Irreversible structural collapse ──
    let driftMod = currentParams.drift;
    if (state.irreversible && p.irreversibleCluster) {
      driftMod *= 18.0;
      op *= 0.4;
    }

    // ── Micro-turbulence: noise-driven micro-jitter (Unstable Stillness) ──
    const nt = timeSec * p.phaseSpeed;
    const noiseJX = noise2d(p.phaseX + nt, p.phaseY)         * 0.00018 * driftMod;
    const noiseJY = noise2d(p.phaseX, p.phaseY + nt * 0.7)   * 0.00014 * driftMod;

    // ── Long-timescale directional wander ──
    p.wander += p.wanderRate;
    const wanderX = Math.cos(p.wander) * 0.000012 * driftMod;
    const wanderY = Math.sin(p.wander) * 0.000009 * driftMod;

    // ── Erratic burst when deteriorating ──
    const erratic = deterioration > 0 ? (1.0 + deterioration * 6.0) : 1.0;

    p.nx += (p.dx + noiseJX + wanderX) * erratic;
    p.ny += (p.dy + noiseJY + wanderY) * erratic;

    // ── Soft boundary wrap — particles fold back from the edges ──
    // Instead of hard wrap, they are gently nudged back, preventing clusters at edge
    const margin = 0.08;
    if (p.nx < -margin) p.nx = 1.0 + margin;
    else if (p.nx > 1.0 + margin) p.nx = -margin;
    if (p.ny < -margin) p.ny = 1.0 + margin;
    else if (p.ny > 1.0 + margin) p.ny = -margin;

    // ── Color: near-black with warm/cool tonal shift, tuned per layer ──
    const base = 38;
    const r = Math.max(0, Math.min(255, base + (p.toneOffset > 0 ? p.toneOffset : 0)));
    const g = Math.max(0, Math.min(255, base + Math.abs(p.toneOffset) * 0.3));
    const b = Math.max(0, Math.min(255, base + (p.toneOffset < 0 ? -p.toneOffset : 0)));

    // ── Render: round dot for organic feel, rect for perf on large count ──
    const size = p.size;
    const px = p.nx * W;
    const py = p.ny * H;

    if (size >= 2.0) {
      // Foreground anchor particles: circles
      ctx.beginPath();
      ctx.arc(px, py, size * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r},${g},${b},${op})`;
      ctx.fill();
    } else {
      // Background/mid dust: fast rects
      ctx.fillStyle = `rgba(${r},${g},${b},${op})`;
      ctx.fillRect(px, py, size, size);
    }
  }

  maybeScanGlitch(mode);
}
