// Calculs repris de Newthom_Calculator_v14.pde (mêmes formules, mêmes priorités).

export const EXPOSURES = [
  { key: 'cinqSec', seconds: 5 },
  { key: 'dixSec', seconds: 10 },
  { key: 'trenteSec', seconds: 30 },
  { key: 'uneMinute', seconds: 60 },
  { key: 'troisMinutes', seconds: 180 },
];
export const MEASURE_KEYS = ['bias', ...EXPOSURES.map((e) => e.key)];

export const DEFAULT_MEASURES = {
  bias: 31.5, cinqSec: 56.3, dixSec: 73.24, trenteSec: 117.92, uneMinute: 168.48, troisMinutes: 279.62,
};

export const RANGES = {
  noiseTarget: { min: 10, max: 30, step: 1, def: 10 },
  minSubs: { min: 5, max: 55, step: 5, def: 20 },
  maxHours: { min: 1, max: 20, step: 1, def: 3 },
  threshold: { min: 3, max: 10, step: 1, def: 3 },
  gain: { min: 0.2, max: 3, step: 0.1, def: 0.9 },
  time: { min: 0, max: 1200, step: 30, def: 30 },
};

// Entiers en dixièmes pour éviter les erreurs d'arrondi : 0.2, 0.3 … 3.0 e-/ADU.
export const GAINS = Array.from({ length: 29 }, (_, i) => (i + 2) / 10);
export const TIMES = Array.from({ length: 41 }, (_, i) => i * 30);

export function measuresAreValid(m) {
  return MEASURE_KEYS.every((k) => Number.isFinite(m[k]) && m[k] > 0);
}

/** Régression bruit = a · t^b (moindres carrés en log-log sur les cinq poses). */
export function fitPower(m) {
  const xs = EXPOSURES.map((e) => Math.log(e.seconds));
  const ys = EXPOSURES.map((e) => Math.log(m[e.key]));
  const xMean = xs.reduce((s, v) => s + v, 0) / xs.length;
  const yMean = ys.reduce((s, v) => s + v, 0) / ys.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - xMean) * (ys[i] - yMean);
    den += (x - xMean) ** 2;
  });
  const b = num / den;
  return { a: Math.exp(yMean - b * xMean), b };
}

/**
 * Évalue un réglage. gain en e-/ADU ; null pour un capteur CCD (gain fixe).
 * status : 'fewSubs' > 'tooLong' > 'readNoise' > 'ok'.
 */
export function evaluate(fit, gain, time, params) {
  const noise = (fit.a * Math.pow(time, fit.b)) / (gain ?? 1);
  const subs = (noise / params.noiseTarget) ** 2;
  const hours = (subs * time) / 3600;
  let status = 'ok';
  if (noise < params.threshold * params.bias) status = 'readNoise';
  if (params.maxHours < hours) status = 'tooLong';
  if (subs < params.minSubs) status = 'fewSubs';
  return { noise, subs, hours, status };
}

/**
 * Valeur de gain à saisir dans le logiciel d'acquisition pour obtenir `gain` e-/ADU.
 * scale 'zwo' : réglage en dixièmes de dB ; 'linear' : ISO ou gain multiplicatif.
 */
export function cameraGain(profile, gain) {
  if (!profile || !Number.isFinite(profile.unityGain)) return null;
  if (profile.scale === 'zwo') return Math.round(profile.unityGain + 200 * Math.log10(1 / gain));
  if (profile.scale === 'linear') return Math.round(profile.unityGain / gain);
  return null;
}
