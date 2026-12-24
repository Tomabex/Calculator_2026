import { DEFAULT_MEASURES, RANGES, measuresAreValid } from './calc.js';

const KEY = 'newthom.v1';

const defaults = () => ({
  lang: (navigator.language || 'fr').startsWith('fr') ? 'fr' : 'en',
  night: false,
  sensor: 'cmos',
  cameraId: '',
  measures: { ...DEFAULT_MEASURES },
  settings: Object.fromEntries(Object.entries(RANGES).map(([k, r]) => [k, r.def])),
  cameras: [],
  sessions: [],
});

export function loadState() {
  const base = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
    return {
      ...base,
      ...saved,
      measures: measuresAreValid(saved.measures ?? {}) ? saved.measures : base.measures,
      settings: { ...base.settings, ...saved.settings },
    };
  } catch {
    return base;
  }
}

export function saveState(state) {
  // Une saisie en cours (incomplète) ne doit pas écraser les dernières mesures valides.
  const measures = measuresAreValid(state.measures) ? state.measures : loadState().measures;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, measures }));
  } catch {
    // Stockage indisponible (navigation privée) : l'application reste utilisable.
  }
}
