import { MEASURE_KEYS, RANGES, measuresAreValid, fitPower, evaluate, cameraGain } from './calc.js';
import { STRINGS } from './i18n.js';
import { createMatrix, drawSwatch } from './matrix.js';
import { renderChart } from './chart.js';
import { toCsv, fromCsv, COLUMNS } from './csv.js';
import { loadState, saveState } from './store.js';

const state = loadState();
const $ = (selector) => document.querySelector(selector);
let t = STRINGS[state.lang] ?? STRINGS.fr;

const format = (value, decimals) => value.toLocaleString(state.lang, {
  minimumFractionDigits: decimals, maximumFractionDigits: decimals,
});
const parseNumber = (text) => (text.trim() === '' ? NaN : Number(text.trim().replace(',', '.')));
const activeCamera = () => state.cameras.find((c) => c.id === state.cameraId) ?? null;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const matrix = createMatrix($('#matrix'), (selection) => {
  Object.assign(state.settings, selection);
  syncSliders();
  update();
});

/* ---------- Saisie ---------- */

for (const key of MEASURE_KEYS) {
  const input = el('input', { id: `m-${key}`, inputMode: 'decimal', autocomplete: 'off' });
  input.addEventListener('input', () => {
    state.measures[key] = parseNumber(input.value);
    update();
  });
  input.addEventListener('focus', () => input.select());
  $('#measureInputs').append(el('label', {}, el('span', { id: `l-${key}` }), input));
}

function syncMeasures() {
  for (const key of MEASURE_KEYS) $(`#m-${key}`).value = String(state.measures[key]);
}

const sliders = {};
function addSlider(container, key) {
  const range = RANGES[key];
  const input = el('input', { type: 'range', id: `s-${key}`, min: range.min, max: range.max, step: range.step });
  const output = el('output');
  input.addEventListener('input', () => {
    state.settings[key] = Number(input.value);
    output.value = format(state.settings[key], key === 'gain' ? 1 : 0);
    update();
  });
  const label = el('span', { id: `l-${key}` });
  const wrapper = el('label', { className: 'slider' }, label, output, input);
  sliders[key] = { input, output, wrapper };
  $(container).append(wrapper);
}
['noiseTarget', 'minSubs', 'maxHours', 'threshold'].forEach((k) => addSlider('#criteria', k));
['gain', 'time'].forEach((k) => addSlider('#target', k));

function syncSliders() {
  for (const [key, { input, output }] of Object.entries(sliders)) {
    input.value = state.settings[key];
    output.value = format(state.settings[key], key === 'gain' ? 1 : 0);
  }
}

/* ---------- Résultat ---------- */

function renderResult(fit, params) {
  const box = $('#result');
  if (!fit) {
    box.replaceChildren(el('p', { className: 'error', textContent: t.invalidMeasures }));
    return;
  }
  const ccd = state.sensor === 'ccd';
  const { gain, time } = state.settings;
  const r = evaluate(fit, ccd ? null : gain, time, params);
  const items = [];
  if (ccd) items.push([t.gain, t.fixedGain]);
  else {
    items.push([t.gain, format(gain, 1)]);
    const setting = cameraGain(activeCamera(), gain);
    if (setting !== null) items.push([t.cameraGain, setting < 0 ? '—' : String(setting)]);
  }
  const minutes = r.hours * 60;
  const hoursText = minutes >= 60 ? ` (${Math.floor(Math.round(minutes) / 60)} h ${String(Math.round(minutes) % 60).padStart(2, '0')})` : '';
  items.push(
    [t.exposure, `${time} s`],
    [t.subs, format(r.subs, 1)],
    [t.total, `${format(minutes, 1)} min${hoursText}`],
    [t.perSub, `${format(r.noise, 1)} ADU`],
    [t.final, `${params.noiseTarget} ADU`],
  );
  const swatch = el('canvas', { width: 12, height: 12 });
  swatch.style.cssText = 'display:inline-block;width:12px;height:12px;margin-right:8px';
  box.replaceChildren(
    el('h3', {}, swatch, t[r.status]),
    el('dl', {}, ...items.map(([name, value]) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: value })))),
  );
  drawSwatch(swatch, r.status);
}

function update() {
  const valid = measuresAreValid(state.measures);
  for (const key of MEASURE_KEYS) {
    const v = state.measures[key];
    $(`#m-${key}`).setAttribute('aria-invalid', String(!(v > 0 && Number.isFinite(v))));
  }
  $('#measureError').hidden = valid;
  $('#save').disabled = !valid;
  const fit = valid ? fitPower(state.measures) : null;
  const params = { ...state.settings, bias: state.measures.bias };
  matrix.draw({
    fit, params, sensor: state.sensor, gain: state.settings.gain, time: state.settings.time, labels: t,
  });
  renderResult(fit, params);
  if ($('#fitCard').open) renderChart($('#chart'), state.measures, fit, t, format);
  saveState(state);
}
$('#fitCard').addEventListener('toggle', update);

/* ---------- Capteur et caméras ---------- */

function renderSensor() {
  const ccd = state.sensor === 'ccd';
  for (const button of document.querySelectorAll('[data-sensor]')) {
    button.setAttribute('aria-pressed', String(button.dataset.sensor === state.sensor));
  }
  sliders.gain.wrapper.hidden = ccd;
  const camera = activeCamera();
  $('#unityNote').textContent = ccd ? '' : camera ? t.unityCmosValue(camera.unityGain) : t.unityCmos;
}

for (const button of document.querySelectorAll('[data-sensor]')) {
  button.addEventListener('click', () => {
    state.sensor = button.dataset.sensor;
    renderSensor();
    update();
  });
}

function renderCameras() {
  $('#activeCamera').replaceChildren(
    el('option', { value: '', textContent: t.noCamera }),
    ...state.cameras.map((c) => el('option', { value: c.id, textContent: c.name })),
  );
  $('#activeCamera').value = activeCamera()?.id ?? '';
  const items = state.cameras.map((c) => {
    const remove = el('button', { type: 'button', textContent: t.remove });
    remove.addEventListener('click', () => {
      if (!confirm(t.confirmRemove)) return;
      state.cameras = state.cameras.filter((other) => other.id !== c.id);
      if (state.cameraId === c.id) state.cameraId = '';
      renderCameras();
      renderSensor();
      update();
    });
    const scale = c.scale === 'zwo' ? t.scaleZwo : t.scaleLinear;
    return el('li', {}, el('div', {}, c.name, el('small', { textContent: `${scale} · ${c.unityGain}` })), remove);
  });
  $('#cameraList').replaceChildren(...(items.length ? items : [el('li', { textContent: t.noCameras })]));
}

$('#activeCamera').addEventListener('change', (e) => {
  state.cameraId = e.target.value;
  renderSensor();
  update();
});

$('#cameraForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const name = form.elements.name.value.trim();
  const unityGain = parseNumber(form.elements.unityGain.value);
  const scale = form.elements.scale.value;
  const valid = Number.isFinite(unityGain) && (scale === 'zwo' ? unityGain >= 0 : unityGain > 0);
  form.elements.unityGain.setAttribute('aria-invalid', String(!valid));
  if (!name || !valid) return;
  const camera = { id: Date.now().toString(36), name, scale, unityGain };
  state.cameras.push(camera);
  state.cameraId = camera.id;
  form.reset();
  renderCameras();
  renderSensor();
  update();
});

/* ---------- Sessions ---------- */

function renderSessions() {
  const items = state.sessions.map((s, i) => {
    const load = el('button', { type: 'button', textContent: t.load });
    load.addEventListener('click', () => {
      state.measures = Object.fromEntries(MEASURE_KEYS.map((k) => [k, s[k]]));
      syncMeasures();
      showView('calc');
    });
    const remove = el('button', { type: 'button', textContent: t.remove });
    remove.addEventListener('click', () => {
      if (!confirm(t.confirmRemove)) return;
      state.sessions.splice(i, 1);
      renderSessions();
      update();
    });
    const title = [s.telescope, s.camera, s.filtre].filter(Boolean).join(' · ');
    const details = [s.date, s['F/D'] && `F/D ${s['F/D']}`, s.gain && `${t.gainUsed} ${s.gain}`,
      MEASURE_KEYS.map((k) => s[k]).join(' / ')].filter(Boolean).join(' — ');
    return el('li', {}, el('div', {}, title, el('small', { textContent: details })), el('div', { className: 'row' }, load, remove));
  }).reverse();
  $('#sessionList').replaceChildren(...(items.length ? items : [el('li', { textContent: t.noSessions })]));
  $('#export').disabled = state.sessions.length === 0;
}

$('#save').addEventListener('click', () => {
  const form = $('#saveForm');
  const last = state.sessions.at(-1) ?? {};
  for (const name of ['telescope', 'F/D', 'filtre', 'camera', 'gain']) form.elements[name].value = last[name] ?? '';
  const camera = activeCamera();
  if (camera) {
    form.elements.camera.value = camera.name;
    form.elements.gain.value = camera.unityGain;
  }
  $('#saveDialog').returnValue = '';
  $('#saveDialog').showModal();
});

$('#saveDialog').addEventListener('close', () => {
  if ($('#saveDialog').returnValue !== 'ok' || !measuresAreValid(state.measures)) return;
  const form = $('#saveForm');
  const now = new Date();
  const session = { date: `${now.getDate()}-${now.getMonth() + 1}-${now.getFullYear()}` };
  for (const name of ['telescope', 'F/D', 'filtre', 'camera', 'gain']) session[name] = form.elements[name].value.trim();
  Object.assign(session, state.measures);
  state.sessions.push(session);
  renderSessions();
  update();
  $('#save').textContent = t.saved;
  setTimeout(() => { $('#save').textContent = t.saveMeasures; }, 2500);
});

$('#export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([toCsv(state.sessions)], { type: 'text/csv;charset=utf-8' }));
  el('a', { href: url, download: 'newthom-mesures.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('#import').addEventListener('change', async (e) => {
  const signature = (s) => JSON.stringify(COLUMNS.slice(1).map((c) => s[c]));
  const known = new Set(state.sessions.map(signature));
  let added = 0;
  let failed = false;
  for (const file of e.target.files) {
    try {
      for (const session of fromCsv(await file.text())) {
        if (known.has(signature(session))) continue;
        known.add(signature(session));
        state.sessions.push(session);
        added++;
      }
    } catch {
      failed = true;
    }
  }
  e.target.value = '';
  $('#sessionStatus').textContent = [t.imported(added), failed ? t.importError : ''].join(' ').trim();
  renderSessions();
  update();
});

/* ---------- Langue, thème, onglets ---------- */

function applyLanguage() {
  t = STRINGS[state.lang] ?? STRINGS.fr;
  document.documentElement.lang = state.lang;
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t[node.dataset.i18n];
  for (const key of MEASURE_KEYS) $(`#l-${key}`).textContent = t[key];
  for (const key of Object.keys(RANGES)) $(`#l-${key}`).textContent = t[key];
  $('#lang').textContent = state.lang === 'fr' ? 'EN' : 'FR';
  $('#matrix').setAttribute('aria-label', t.matrixLabel);
  $('#help').replaceChildren(...t.help.map(([kind, text]) => el(kind === 'h' ? 'h3' : 'p', { textContent: text })));
  $('#sessionStatus').textContent = '';
  renderCameras();
  renderSessions();
  renderSensor();
  syncSliders();
}

function renderTheme() {
  document.documentElement.classList.toggle('night', state.night);
  $('#night').setAttribute('aria-pressed', String(state.night));
  $('meta[name="theme-color"]').content = state.night ? '#000000' : '#0b0e16';
  const statuses = ['ok', 'readNoise', 'tooLong', 'fewSubs'];
  $('#legend').replaceChildren(...statuses.map((status) => {
    const swatch = el('canvas');
    drawSwatch(swatch, status);
    return el('li', {}, swatch, t[status]);
  }));
}

$('#lang').addEventListener('click', () => {
  state.lang = state.lang === 'fr' ? 'en' : 'fr';
  applyLanguage();
  renderTheme();
  update();
});
$('#night').addEventListener('click', () => {
  state.night = !state.night;
  renderTheme();
  update();
});

function showView(name) {
  for (const view of document.querySelectorAll('.view')) view.hidden = view.id !== `view-${name}`;
  for (const tab of document.querySelectorAll('[data-view]')) {
    tab.setAttribute('aria-selected', String(tab.dataset.view === name));
  }
  if (name === 'calc') update();
}
for (const tab of document.querySelectorAll('[data-view]')) {
  tab.addEventListener('click', () => showView(tab.dataset.view));
}

/* ---------- Démarrage, PWA ---------- */

function showSplash() {
  if (state.night || sessionStorage.getItem('newthom.splash')) return;
  sessionStorage.setItem('newthom.splash', '1');
  const splash = $('#splash');
  $('#splashDate').textContent = new Date().toLocaleDateString(state.lang);
  splash.hidden = false;
  const hide = () => { splash.hidden = true; };
  splash.addEventListener('click', hide);
  setTimeout(hide, 2500);
}

let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  $('#install').hidden = false;
});
$('#install').addEventListener('click', async () => {
  await installPrompt?.prompt();
  installPrompt = null;
  $('#install').hidden = true;
});

syncMeasures();
applyLanguage();
renderTheme();
showView('calc');
showSplash();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
