import { EXPOSURES } from './calc.js';

const W = 340;
const H = 220;
const PAD = { left: 38, right: 8, top: 10, bottom: 24 };

export function renderChart(container, measures, fit, t, format) {
  if (!fit) {
    container.replaceChildren();
    return;
  }
  const model = (s) => fit.a * s ** fit.b;
  const maxT = 190;
  const maxY = 1.1 * Math.max(measures.bias, model(maxT), ...EXPOSURES.map((e) => measures[e.key]));
  const x = (s) => PAD.left + (s / maxT) * (W - PAD.left - PAD.right);
  const y = (v) => H - PAD.bottom - (v / maxY) * (H - PAD.top - PAD.bottom);
  const curve = Array.from({ length: 96 }, (_, i) => i * 2)
    .filter((s) => s > 0 && model(s) <= maxY)
    .map((s) => `${x(s).toFixed(1)},${y(model(s)).toFixed(1)}`)
    .join(' ');
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxY * f));

  // Uniquement des nombres et des libellés internes : aucun texte saisi n'est injecté.
  container.innerHTML = `
    <p class="note">y = ${format(fit.a, 2)} × t<sup>${format(fit.b, 3)}</sup></p>
    ${fit.b <= 0 ? `<p class="error">${t.badFit}</p>` : ''}
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t.regression}">
      <line class="axis" x1="${PAD.left}" y1="${y(0)}" x2="${W - PAD.right}" y2="${y(0)}"/>
      <line class="axis" x1="${PAD.left}" y1="${PAD.top}" x2="${PAD.left}" y2="${y(0)}"/>
      ${yTicks.map((v) => `<text x="${PAD.left - 4}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
      ${[0, 30, 60, 120, 180].map((s) => `<text x="${x(s)}" y="${H - 8}" text-anchor="middle">${s}s</text>`).join('')}
      <line class="bias" x1="${PAD.left}" y1="${y(measures.bias)}" x2="${W - PAD.right}" y2="${y(measures.bias)}"/>
      <text x="${W - PAD.right}" y="${y(measures.bias) - 4}" text-anchor="end">${t.bias}</text>
      <polyline class="curve" points="${curve}"/>
      ${EXPOSURES.map((e) => `<circle cx="${x(e.seconds)}" cy="${y(measures[e.key])}" r="4"/>`).join('')}
    </svg>
    <table>
      <tr><th>${t.exposureShort}</th><th>${t.measured}</th><th>${t.fitted}</th><th>${t.gap}</th></tr>
      ${EXPOSURES.map((e) => {
        const gap = (measures[e.key] / model(e.seconds) - 1) * 100;
        return `<tr><td>${t[e.key]}</td><td>${format(measures[e.key], 2)}</td><td>${format(model(e.seconds), 2)}</td><td>${gap > 0 ? '+' : ''}${format(gap, 1)} %</td></tr>`;
      }).join('')}
    </table>`;
}
