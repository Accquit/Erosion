import { loadState, saveState, saveLastSeen } from './state.js';
import { setSeed, classifyGap, calcGapErosion, getErosionFactor } from './math.js';
import { initAudio, startAudio, setGapModeAudio, triggerIrreversibleAudio } from './audio.js';
import { initCanvas, renderFrame } from './canvas.js';

let state;
let mode;

function bootstrap() {
  state = loadState();
  if (!state) {
    // First visit setup
    showBirthdateInput();
    return;
  }
  
  // Valid state exists, site is mid-sentence
  setSeed(state.birthdate);
  
  const gapMs = Date.now() - state.lastSeen;
  mode = classifyGap(gapMs);
  
  const damage = calcGapErosion(gapMs);
  // Asymptotic accumulation: each gap event closes a fraction of the remaining
  // distance to the ceiling, rather than adding linearly.
  // Effect: early gaps do significant damage; later gaps add diminishing returns.
  // The figure always has something left to lose — the last fraction is never reached.
  // Ceiling: 0.32 (lower than old 0.40 cap, since opacity floor now handles residue)
  const gapCeiling = 0.32;
  const remaining = gapCeiling - state.gapErosion;
  state.gapErosion = gapCeiling - remaining * (1 - damage / (gapCeiling * 0.6));
  state.visitCount += 1;
  
  // Add memory scars — genuinely random per session (not seeded).
  // Scars are external events that accumulate over time, not structural.
  const nScars = 4 + Math.floor(Math.random() * 3);
  const newScars = Array.from({ length: nScars }, () => ({
    x: Math.max(0.1, Math.min(0.9, 0.5 + (Math.random() - 0.5) * 0.5)),
    y: Math.max(0.1, Math.min(0.9, 0.42 + (Math.random() - 0.5) * 0.6)),
  }));
  state.scars = [...state.scars, ...newScars];
  
  saveState(state);
  
  // Init visual graph
  initCanvas(state, mode);
  
  // Init audio (silently pending user interaction according to spec, but usually this assumes returning users don't need gesture again. Actually, autoplay policy still applies. So we must attach a silent resume listener.)
  initAudio();
  const _startOnce = () => { startAudio(mode); };
  window.addEventListener('click', _startOnce, { once: true });
  window.addEventListener('keydown', _startOnce, { once: true });
  
  scheduleIrreversibleCheck();
  
  // Start loop
  requestAnimationFrame(loop);
  
  // Save hook
  window.addEventListener('beforeunload', saveLastSeen);
  setInterval(saveLastSeen, 30000);
}

function showBirthdateInput() {
  const input = document.createElement('input');
  input.placeholder = '';
  document.body.appendChild(input);
  input.focus();
  
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const d = new Date(input.value);
      const valid = !isNaN(d) && d < Date.now() && d.getFullYear() >= 1900;
      
      if (!valid) {
        input.classList.add("shake");
        setTimeout(() => input.classList.remove("shake"), 400);
        return;
      }
      
      // Valid
      initFirstVisit(d.toISOString());
      
      input.animate([{opacity: 1}, {opacity: 0}], {duration: 2000, fill: "forwards"});
      setTimeout(() => input.remove(), 2000);
      
      const canvas = document.getElementById('c');
      canvas.animate([{opacity: 0}, {opacity: 1}], {duration: 3000, fill: "forwards"});
    }
  });
}

function initFirstVisit(dateStr) {
  state = {
    birthdate: dateStr,
    firstVisit: Date.now(),
    lastSeen: Date.now(),
    activeSeconds: 0,
    visitCount: 1,
    irreversible: false,
    scars: [],
    gapErosion: 0
  };
  saveState(state);
  setSeed(state.birthdate);
  
  mode = "fresh";
  initCanvas(state, mode);
  
  initAudio();
  startAudio(mode); // Gesture just happened on 'Enter'
  
  scheduleIrreversibleCheck();
  requestAnimationFrame(loop);
  
  window.addEventListener('beforeunload', saveLastSeen);
  setInterval(saveLastSeen, 30000);
}

function scheduleIrreversibleCheck() {
  if (state.irreversible) return;
  const delay = (180 + Math.random() * 300) * 1000; // 3-8 min
  
  setTimeout(() => {
    const timeThreshold = state.activeSeconds >= 14400; // 4hrs total
    const visitThreshold = state.visitCount >= 30;      // 30 visits
    const minVisits = state.visitCount >= 3;             // safety floor

    if (minVisits && (timeThreshold || visitThreshold)) {
      triggerIrreversible();
    } else {
      // Not yet — check again later
      scheduleIrreversibleCheck();
    }
  }, delay);
}

function triggerIrreversible() {
  state.irreversible = true;
  saveState(state);
  triggerIrreversibleAudio();
}

function loop(ts) {
  renderFrame(ts, state, getErosionFactor, mode);
  requestAnimationFrame(loop);
}

// Suppress right click
document.addEventListener('contextmenu', e => e.preventDefault());

bootstrap();
