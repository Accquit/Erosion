export const LFO_RATES = { fresh: 0.18, absent: 0.14, cold: 0.09, abandoned: 0 };

let ctx;
let masterGain, noiseGain, humGain, lfo, lfoDepth;
let noiseNode, humNode;
let started = false;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();

  masterGain = ctx.createGain();
  masterGain.gain.value = 0;
  masterGain.connect(ctx.destination);

  buildBrownNoise();
  buildHum();
  buildBreathing();
}

export function startAudio(mode) {
  if (!ctx || started) return;
  started = true;
  ctx.resume();

  // Start source nodes
  if (noiseNode) noiseNode.start();
  if (humNode) humNode.start();

  // Slow fade in — 10 seconds to become perceptible
  masterGain.gain.setValueAtTime(0, ctx.currentTime);
  masterGain.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 10);
}

// ── Brown noise ───────────────────────────────────────────────────────────────
// Richer, more organic than white noise — sounds like distant rain or the body
function buildBrownNoise() {
  const sr = ctx.sampleRate;
  // 4-second buffer, looping
  const buf = ctx.createBuffer(1, sr * 4, sr);
  const d = buf.getChannelData(0);

  let lastOut = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.02 * w) / 1.02;
    d[i] = lastOut * 3.5; // amplify brown noise (it's quiet by nature)
  }

  // Normalize to prevent clipping
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  for (let i = 0; i < d.length; i++) d[i] /= peak;

  noiseNode = ctx.createBufferSource();
  noiseNode.buffer = buf;
  noiseNode.loop = true;

  // Low-pass filter — only sub-200hz rumble
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.value = 180;
  lpf.Q.value = 0.7;

  noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.022;

  noiseNode.connect(lpf);
  lpf.connect(noiseGain);
  noiseGain.connect(masterGain);
}

// ── Sub-bass hum ──────────────────────────────────────────────────────────────
// 36–42Hz — felt more than heard — presence without identifiable pitch
function buildHum() {
  humNode = ctx.createOscillator();
  humNode.type = 'sine';
  humNode.frequency.value = 36 + Math.random() * 6;

  // Second harmonic for richness
  const harm = ctx.createOscillator();
  harm.type = 'sine';
  harm.frequency.value = humNode.frequency.value * 2.02; // slightly detuned

  humGain = ctx.createGain();
  humGain.gain.value = 0.007;

  const harmGain = ctx.createGain();
  harmGain.gain.value = 0.003;

  humNode.connect(humGain);
  humGain.connect(masterGain);

  harm.connect(harmGain);
  harmGain.connect(masterGain);
  harm.start();
}

// ── Breathing LFO ─────────────────────────────────────────────────────────────
// Amplitude modulation at ~0.18Hz (one breath ~5.5s) — creates a living pulse
// Uses a separate gain node (lfoDepth) to avoid additive distortion of masterGain
function buildBreathing() {
  lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = LFO_RATES.fresh;

  // LFO → gain depth node (not directly into masterGain.gain)
  lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.06; // ±6% volume modulation

  // DC offset so LFO stays positive (0 to +0.12), not negative
  const dcOffset = ctx.createConstantSource();
  dcOffset.offset.value = 0.06;

  const breathGain = ctx.createGain();
  breathGain.gain.value = 1.0;

  lfo.connect(lfoDepth);
  dcOffset.connect(breathGain.gain);
  lfoDepth.connect(breathGain.gain);
  breathGain.connect(masterGain.gain);

  lfo.start();
  dcOffset.start();
}

export function setGapModeAudio(mode) {
  if (!ctx || !lfo) return;
  const rate = LFO_RATES[mode] ?? 0;
  lfo.frequency.linearRampToValueAtTime(rate, ctx.currentTime + 60);
}

export function triggerIrreversibleAudio() {
  if (!ctx) return;
  // Breathing stops — very slow fade to silence
  if (lfo) lfo.frequency.linearRampToValueAtTime(0, ctx.currentTime + 4);
  // Hum fades
  if (humGain) humGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 6);
  // Overall drop
  masterGain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 8);
}
