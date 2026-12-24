// Même format que les fichiers du dossier « mesures » de l'application Processing.
import { MEASURE_KEYS, measuresAreValid } from './calc.js';

export const COLUMNS = ['index', 'date', 'telescope', 'F/D', 'filtre', 'camera', 'gain', ...MEASURE_KEYS];

const quote = (value) => {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function toCsv(sessions) {
  const rows = sessions.map((s, i) =>
    COLUMNS.map((c) => quote(c === 'index' ? i + 1 : s[c])).join(','));
  return [COLUMNS.join(','), ...rows].join('\n') + '\n';
}

function parseRows(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (src[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v !== ''));
}

export function fromCsv(text) {
  const [header, ...rows] = parseRows(text);
  if (!header || !MEASURE_KEYS.every((k) => header.includes(k))) throw new Error('bad-csv');
  return rows.map((r) => {
    const session = {};
    for (const c of COLUMNS) {
      if (c === 'index') continue;
      const raw = r[header.indexOf(c)] ?? '';
      session[c] = MEASURE_KEYS.includes(c) ? Number(raw) : raw;
    }
    return session;
  }).filter(measuresAreValid);
}
