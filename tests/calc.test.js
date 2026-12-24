import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MEASURES, GAINS, TIMES, fitPower, evaluate, cameraGain, measuresAreValid,
} from '../docs/js/calc.js';
import { toCsv, fromCsv } from '../docs/js/csv.js';

const params = { bias: 31.5, noiseTarget: 10, minSubs: 20, maxHours: 3, threshold: 3 };

test('la grille reprend celle de la matrice d\'origine', () => {
  assert.equal(GAINS.length, 29);
  assert.equal(GAINS[0], 0.2);
  assert.equal(GAINS.at(-1), 3);
  assert.equal(TIMES.length, 41);
  assert.equal(TIMES.at(-1), 1200);
});

test('la régression retrouve une loi de puissance exacte', () => {
  const f = (t) => 26.4023 * t ** 0.45104;
  const fit = fitPower({
    bias: 1, cinqSec: f(5), dixSec: f(10), trenteSec: f(30), uneMinute: f(60), troisMinutes: f(180),
  });
  assert.ok(Math.abs(fit.a - 26.4023) < 1e-9);
  assert.ok(Math.abs(fit.b - 0.45104) < 1e-12);
});

test('priorité des exclusions identique à l\'application d\'origine', () => {
  const fit = { a: 10, b: 0.5 };
  assert.equal(evaluate(fit, 1, 30, params).status, 'readNoise');
  assert.equal(evaluate(fit, 1, 90, params).status, 'ok');
  assert.equal(evaluate(fit, 0.2, 1200, params).status, 'tooLong');
  assert.equal(evaluate(fit, 3, 60, params).status, 'fewSubs');
  assert.equal(evaluate(fit, 1, 0, params).status, 'fewSubs');
});

test('nombre de poses et durée totale', () => {
  const r = evaluate({ a: 10, b: 0.5 }, 1, 900, params);
  assert.equal(r.noise, 300);
  assert.equal(r.subs, 900);
  assert.equal(r.hours, 225);
});

test('en CCD le gain n\'intervient pas', () => {
  const fit = fitPower(DEFAULT_MEASURES);
  assert.equal(evaluate(fit, null, 300, params).noise, evaluate(fit, 1, 300, params).noise);
});

test('gain caméra', () => {
  assert.equal(cameraGain({ scale: 'zwo', unityGain: 111 }, 1), 111);
  assert.equal(cameraGain({ scale: 'zwo', unityGain: 111 }, 0.5), 171);
  assert.equal(cameraGain({ scale: 'linear', unityGain: 800 }, 0.5), 1600);
  assert.equal(cameraGain(null, 1), null);
});

test('mesures invalides refusées', () => {
  assert.ok(measuresAreValid(DEFAULT_MEASURES));
  assert.ok(!measuresAreValid({ ...DEFAULT_MEASURES, dixSec: 0 }));
  assert.ok(!measuresAreValid({ ...DEFAULT_MEASURES, bias: NaN }));
});

test('lit le fichier defaut.csv d\'origine', () => {
  const [s] = fromCsv('index,date,telescope,F/D,filtre,camera,gain,bias,cinqSec,dixSec,trenteSec,uneMinute,troisMinutes\r\n1,24-4-2020,NEWTHOM,4,L,ASI 183,111,31.5,56.3,73.24,117.92,168.48,279.62\r\n');
  assert.equal(s.camera, 'ASI 183');
  assert.equal(s['F/D'], '4');
  assert.equal(s.troisMinutes, 279.62);
});

test('aller-retour CSV avec virgules et guillemets', () => {
  const session = { date: '1-1-2026', telescope: 'T, "200"', 'F/D': '4', filtre: 'L', camera: 'X', gain: '111', ...DEFAULT_MEASURES };
  assert.deepEqual(fromCsv(toCsv([session])), [session]);
});

test('CSV sans les colonnes de mesures refusé', () => {
  assert.throws(() => fromCsv('a,b\n1,2\n'));
});
