export const KEYS = {
  BIRTHDATE: 'EROSION_BIRTHDATE',
  FIRST_VISIT: 'EROSION_FIRST_VISIT',
  LAST_SEEN: 'EROSION_LAST_SEEN',
  ACTIVE_SECONDS: 'EROSION_ACTIVE_SECONDS',
  VISIT_COUNT: 'EROSION_VISIT_COUNT',
  IRREVERSIBLE: 'EROSION_IRREVERSIBLE',
  SCARS: 'EROSION_SCARS',
  GAP_EROSION: 'EROSION_GAP_EROSION'
};

export function loadState() {
  const birthdate = localStorage.getItem(KEYS.BIRTHDATE);
  if (!birthdate) return null; // Triggers first visit flow

  return {
    birthdate,
    firstVisit: parseInt(localStorage.getItem(KEYS.FIRST_VISIT) ?? Date.now(), 10),
    lastSeen: parseInt(localStorage.getItem(KEYS.LAST_SEEN) ?? Date.now(), 10),
    activeSeconds: parseFloat(localStorage.getItem(KEYS.ACTIVE_SECONDS) ?? '0'),
    visitCount: parseInt(localStorage.getItem(KEYS.VISIT_COUNT) ?? '1', 10),
    irreversible: localStorage.getItem(KEYS.IRREVERSIBLE) === 'true',
    scars: JSON.parse(localStorage.getItem(KEYS.SCARS) ?? '[]'),
    gapErosion: parseFloat(localStorage.getItem(KEYS.GAP_EROSION) ?? '0')
  };
}

export function saveState(state) {
  if (state.birthdate) localStorage.setItem(KEYS.BIRTHDATE, state.birthdate);
  localStorage.setItem(KEYS.FIRST_VISIT, state.firstVisit.toString());
  localStorage.setItem(KEYS.LAST_SEEN, state.lastSeen.toString());
  localStorage.setItem(KEYS.ACTIVE_SECONDS, state.activeSeconds.toString());
  localStorage.setItem(KEYS.VISIT_COUNT, state.visitCount.toString());
  if (state.irreversible) {
    localStorage.setItem(KEYS.IRREVERSIBLE, 'true');
  }
  localStorage.setItem(KEYS.SCARS, JSON.stringify(state.scars));
  localStorage.setItem(KEYS.GAP_EROSION, state.gapErosion.toString());
}

export function saveLastSeen() {
  localStorage.setItem(KEYS.LAST_SEEN, Date.now().toString());
}
