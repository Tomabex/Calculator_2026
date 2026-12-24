import { GAINS, TIMES, evaluate } from './calc.js';

const LEFT = 30;
const RIGHT = 10;
const TOP = 16;
const BOTTOM = 34;

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

function sizeCanvas(canvas, width, height) {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return ctx;
}

// En vision nocturne la teinte ne suffit plus : chaque état a aussi sa forme.
function drawCell(ctx, status, x, y, w, h, night) {
  const color = css(status);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  // Le mode CCD n'a qu'une ligne très haute : il garde ses barres, comme l'original.
  if (h > 2 * w) {
    if (night && status === 'readNoise') {
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 1.2, y + 1.2, w - 2.4, h - 2.4);
    } else if (night && status === 'fewSubs') {
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, w * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
    return;
  }
  const radius = Math.min(w, h) / 2 - 0.5;
  ctx.beginPath();
  if (night && status === 'readNoise') {
    ctx.lineWidth = 1.2;
    ctx.arc(x + w / 2, y + h / 2, radius - 0.6, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.arc(x + w / 2, y + h / 2, night && status === 'fewSubs' ? radius * 0.4 : radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawSwatch(canvas, status) {
  const ctx = sizeCanvas(canvas, 12, 12);
  drawCell(ctx, status, 0, 0, 12, 12, document.documentElement.classList.contains('night'));
}

export function createMatrix(canvas, onSelect) {
  let view = null;
  let geometry = null;

  function draw(next = view) {
    view = next;
    const width = canvas.clientWidth;
    if (!view || !width) return;
    const ccd = view.sensor === 'ccd';
    const rows = ccd ? [null] : GAINS;
    const cellW = (width - LEFT - RIGHT) / TIMES.length;
    const cellH = ccd ? 90 : Math.max(11, Math.min(17, cellW));
    const gridH = cellH * rows.length;
    const height = TOP + gridH + BOTTOM;
    canvas.style.height = `${height}px`;
    const ctx = sizeCanvas(canvas, width, height);
    geometry = { cellW, cellH, rows };
    const night = document.documentElement.classList.contains('night');

    if (view.fit) {
      rows.forEach((gain, row) => TIMES.forEach((time, col) => {
        const { status } = evaluate(view.fit, gain, time, view.params);
        drawCell(ctx, status, LEFT + col * cellW, TOP + row * cellH, cellW, cellH, night);
      }));
    }

    ctx.fillStyle = css('muted');
    ctx.font = '10px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    if (!ccd) {
      ctx.textAlign = 'right';
      for (const g of [0.2, 0.5, 1, 1.5, 2, 2.5, 3]) {
        ctx.fillText(String(g), LEFT - 4, TOP + (GAINS.indexOf(g) + 0.5) * cellH);
      }
      ctx.textAlign = 'left';
      ctx.fillText(view.labels.gainAxis, 0, 7);
    }
    ctx.textAlign = 'center';
    for (let t = 0; t <= 1200; t += 300) {
      const x = LEFT + (t / 30 + 0.5) * cellW;
      ctx.fillText(`${t}s`, Math.min(x, width - 14), TOP + gridH + 10);
    }
    ctx.fillText(view.labels.timeAxis, LEFT + (width - LEFT - RIGHT) / 2, TOP + gridH + 25);

    // Cible
    const x = LEFT + (view.time / 30 + 0.5) * cellW;
    const y = ccd ? TOP + gridH / 2 : TOP + (Math.round(view.gain * 10) - 2 + 0.5) * cellH;
    ctx.beginPath();
    ctx.moveTo(x, TOP);
    ctx.lineTo(x, TOP + gridH);
    if (!ccd) {
      ctx.moveTo(LEFT, y);
      ctx.lineTo(width - RIGHT, y);
    }
    for (const [lineWidth, color] of [[4, css('bg')], [2, css('text')]]) {
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = css('text');
    ctx.fill();
    ctx.strokeStyle = css('bg');
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const clamp = (v, max) => Math.max(0, Math.min(max, v));

  function pick(event) {
    if (!geometry) return;
    const box = canvas.getBoundingClientRect();
    const col = clamp(Math.floor((event.clientX - box.left - LEFT) / geometry.cellW), TIMES.length - 1);
    const row = clamp(Math.floor((event.clientY - box.top - TOP) / geometry.cellH), geometry.rows.length - 1);
    const gain = geometry.rows[row];
    onSelect(gain === null ? { time: TIMES[col] } : { time: TIMES[col], gain });
  }

  // Au doigt, on attend un appui ou un glissement horizontal pour laisser défiler la page.
  let start = null;
  canvas.addEventListener('pointerdown', (e) => {
    start = { x: e.clientX, y: e.clientY, dragging: e.pointerType === 'mouse' && e.button === 0 };
    if (start.dragging) {
      canvas.setPointerCapture(e.pointerId);
      pick(e);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!start) return;
    if (!start.dragging && Math.abs(e.clientX - start.x) > 8) {
      start.dragging = true;
      canvas.setPointerCapture(e.pointerId);
    }
    if (start.dragging) pick(e);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (start && !start.dragging && e.pointerType !== 'mouse') pick(e);
    start = null;
  });
  canvas.addEventListener('pointercancel', () => { start = null; });
  canvas.addEventListener('keydown', (e) => {
    const move = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
    if (!move || !view) return;
    e.preventDefault();
    onSelect({
      time: clamp(view.time + move[0], 1200),
      gain: Math.max(0.2, Math.min(3, Math.round((view.gain + move[1]) * 10) / 10)),
    });
  });

  new ResizeObserver(() => draw()).observe(canvas.parentElement);
  return { draw };
}
