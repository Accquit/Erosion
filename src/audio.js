export const LFO_RATES = { fresh: 0.22, absent: 0.18, cold: 0.12, abandoned: 0 };

let ctx;
let masterGain, lfoGain, noiseNode, humNode, lfo;

export function initAudio() {
  if (ctx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  ctx = new AudioContext();
  
  masterGain = ctx.createGain();
  masterGain.gain.value = 0.0001; // near-silent start
  masterGain.connect(ctx.destination);
  
  buildNoise();
  buildHum();
  buildBreathing();
}

export function startAudio() {
  if (!ctx) return;
  ctx.resume();
  if (noiseNode) noiseNode.start();
  if (humNode) humNode.start();
  
  masterGain.gain.linearRampToValueAtTime(1, ctx.currentTime + 8);
}

function buildNoise() {
  const sr = ctx.sampleRate;
  const buf = ctx.createBuffer(1, sr * 2, sr);
  const d = buf.getChannelData(0);
  let lastOut = 0;
  
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    d[i] = lastOut = (lastOut + 0.02 * w) / 1.02;
  }
  
  noiseNode = ctx.createBufferSource();
  noiseNode.buffer = buf;
  noiseNode.loop = true;
  
  const g = ctx.createGain();
  g.gain.value = 0.018; // ~ -45dB
  noiseNode.connect(g);
  g.connect(masterGain);
}

function buildHum() {
  humNode = ctx.createOscillator();
  humNode.type = 'sine';
  humNode.frequency.value = 38 + Math.random() * 4; // 38-42hz
  
  const g = ctx.createGain();
  g.gain.value = 0.006; // ~ -52dB
  humNode.connect(g);
  g.connect(masterGain);
}

function buildBreathing() {
  lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = LFO_RATES.fresh;
  
  const depth = ctx.createGain();
  depth.gain.value = 0.015; // ±1.5dB
  
  lfo.connect(depth);
  depth.connect(masterGain.gain);
  lfo.start();
}

export function setGapModeAudio(mode) {
  if (!ctx || !lfo) return;
  const rate = LFO_RATES[mode] ?? 0;
  lfo.frequency.linearRampToValueAtTime(rate, ctx.currentTime + 60);
}

export function triggerIrreversibleAudio() {
  if (!ctx) return;
  // Flatline breathing and hum
  if (lfo) lfo.frequency.linearRampToValueAtTime(0, ctx.currentTime + 2);
  if (humNode) humNode.stop(ctx.currentTime + 2);
}
