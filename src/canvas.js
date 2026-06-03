import { SILHOUETTE_WEIGHTS, random } from './math.js';

let canvas, ctx;
let particles = [];
let W, H;
let STATE_PARAMS;
let currentParams;

const TARGET_PARAMS = {
  fresh: { drift: 1.0, opacity: 1.0, bgR: 245, bgG: 240, bgB: 235 },
  absent: { drift: 0.7, opacity: 0.9, bgR: 240, bgG: 238, bgB: 240 },
  cold: { drift: 0.4, opacity: 0.75, bgR: 236, bgG: 238, bgB: 242 },
  abandoned: { drift: 0.15, opacity: 0.55, bgR: 232, bgG: 236, bgB: 244 }
};

export function initCanvas(state, mode) {
  canvas = document.getElementById('c');
  ctx = canvas.getContext('2d', { alpha: false }); // optimize
  resize();
  window.addEventListener('resize', resize);
  
  STATE_PARAMS = TARGET_PARAMS[mode];
  currentParams = { ...STATE_PARAMS };
  
  const px = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  let count = 10000;
  if (w < 480) count = 4000;
  else if (w < 768) count = 6500;
  else if (w < 1200) count = 8500;
  
  // Calculate total weight of silhouette grid
  let totalWeight = 0;
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      totalWeight += SILHOUETTE_WEIGHTS[r][c];
    }
  }

  // Pre-bake scars influence
  particles = [];
  for (let i = 0; i < count; i++) {
    // Weighted random selection for grid cell
    let rVal = random() * totalWeight;
    let cellX = 0, cellY = 0;
    
    outer: for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 16; c++) {
        rVal -= SILHOUETTE_WEIGHTS[r][c];
        if (rVal <= 0) {
          cellX = c;
          cellY = r;
          break outer;
        }
      }
    }
    
    // add organic scatter within the cell
    // cell boundaries: cellX/16 to (cellX+1)/16
    // We scale slightly so it centers better
    const nx = (cellX + random()) / 16;
    const ny = (cellY + random()) / 16;
    
    // check scar influence statically at init
    let scarMod = 1.0;
    for (const s of state.scars) {
      const dx = nx - s.x;
      const dy = ny - s.y;
      if (dx * dx + dy * dy < 0.005) {
        scarMod *= 0.85;
      }
    }
    
    particles.push({
      nx, ny,
      size: 0.8 + random() * 1.4,
      baseOp: (0.3 + random() * 0.55) * scarMod,
      dx: (random() - 0.5) * 0.00008,
      dy: (random() - 0.5) * 0.00008,
      phase: random() * Math.PI * 2,
      decayThreshold: random() * 0.95, // organic erosion trigger
      irreversibleCluster: (nx < 0.5 && ny < 0.5) // region to collapse
    });
  }
}

function resize() {
  const px = window.devicePixelRatio || 1;
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * px;
  canvas.height = H * px;
  ctx.scale(px, px);
}

function lerpParams(dt) {
  const factor = Math.min(0.00002 * dt * 1000, 1);
  currentParams.drift += (STATE_PARAMS.drift - currentParams.drift) * factor;
  currentParams.opacity += (STATE_PARAMS.opacity - currentParams.opacity) * factor;
  currentParams.bgR += (STATE_PARAMS.bgR - currentParams.bgR) * factor;
  currentParams.bgG += (STATE_PARAMS.bgG - currentParams.bgG) * factor;
  currentParams.bgB += (STATE_PARAMS.bgB - currentParams.bgB) * factor;
}

function maybeScanGlitch(mode) {
  if (mode !== "cold" && mode !== "abandoned") return;
  if (Math.random() > 0.003) return; // Note: random here is ok for visual glitch timing, doesn't break persistence
  
  const y = Math.random() < 0.5 ? Math.random() * H * 0.15 : H * 0.85 + Math.random() * H * 0.15;
  const op = mode === "abandoned" ? 0.12 : 0.07;
  
  ctx.fillStyle = `rgba(180, 190, 200, ${op})`;
  ctx.fillRect(0, y, W, 1);
}

export function renderFrame(ts, state, getErosionFactor, mode) {
  if (!state.lastTs) state.lastTs = ts;
  const dt = (ts - state.lastTs) / 1000;
  state.lastTs = ts;
  state.activeSeconds += dt;
  
  lerpParams(dt);
  
  ctx.fillStyle = `rgb(${Math.floor(currentParams.bgR)}, ${Math.floor(currentParams.bgG)}, ${Math.floor(currentParams.bgB)})`;
  ctx.fillRect(0, 0, W, H);
  
  const ef = getErosionFactor(state);
  const timeSec = ts / 1000;
  
  ctx.fillStyle = `rgba(40, 41, 46, 1)`; // base dark color

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    
    // Gradual deterioration logic
    const deterioration = Math.max(0, (ef - p.decayThreshold) * 2.0); // scales up rapidly after crossing threshold
    if (deterioration >= 1.0) continue; // fully decayed

    let driftMod = currentParams.drift;
    let op = p.baseOp * currentParams.opacity * (1.0 - deterioration);
    
    // Loss of cohesion
    if (deterioration > 0) {
      driftMod *= (1.0 + deterioration * 5.0); // erratic
    }
    
    // Irreversible structural decay
    if (state.irreversible && p.irreversibleCluster) {
      driftMod *= 15.0; // severe loss of cohesion
      op *= 0.5; // permanently dimmed
    }
    
    // Micro-jitter (Unstable Stillness)
    const jitterX = Math.sin(timeSec * 0.5 + p.phase) * 0.00002;
    const jitterY = Math.cos(timeSec * 0.3 + p.phase) * 0.00002;

    p.nx += (p.dx + jitterX) * driftMod;
    p.ny += (p.dy + jitterY) * driftMod;
    
    ctx.fillStyle = `rgba(40, 41, 46, ${op})`;
    ctx.fillRect(p.nx * W, p.ny * H, p.size, p.size);
  }
  
  maybeScanGlitch(mode);
}
