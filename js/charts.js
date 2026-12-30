// Hand-drawn SVG charts: the donut, the split bar and the 6-month trend. Colours come from the
// --cat-* tokens only. Every chart has role="img" and an aria-label that sums it up, and the
// screens show the same numbers as text beside it. No chart library.

import { esc } from './esc.js';
import { euro } from './money.js';

const color = (n) => `var(--cat-${n || 7})`;

// slices: [{ id, label, cents, color }]. Tapping a slice runs data-act="donut" with its data-cat.
export function donut(slices, { centre = '', sub = '', label = '', selected = undefined } = {}) {
  const sum = slices.reduce((s, x) => s + x.cents, 0);
  if (!sum) return '';
  const r = 44; const c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = slices.map((s) => {
    const len = (s.cents / sum) * c;
    const dim = selected !== undefined && selected !== s.id;
    const arc = `<circle class="donut-slice${dim ? ' is-dim' : ''}" cx="60" cy="60" r="${r}" style="stroke:${color(s.color)}" `
      + `stroke-dasharray="${len.toFixed(3)} ${(c - len).toFixed(3)}" stroke-dashoffset="${(-offset).toFixed(3)}" `
      + `data-act="donut" data-cat="${esc(s.id === null ? '__none' : s.id)}"><title>${esc(s.label)}: ${euro(s.cents)} €</title></circle>`;
    offset += len;
    return arc;
  }).join('');
  return `<svg class="donut" viewBox="0 0 120 120" role="img" aria-label="${esc(label)}">`
    + `<g transform="rotate(-90 60 60)">${arcs}</g>`
    + `<text x="60" y="60" class="donut-total">${esc(centre)}</text><text x="60" y="73" class="donut-sub">${esc(sub)}</text></svg>`;
}

// parts: [{ label, cents, color }] -> one horizontal bar in parts.
export function splitBar(parts, label = '') {
  const sum = parts.reduce((s, p) => s + Math.max(0, p.cents), 0);
  if (!sum) return '';
  let x = 0;
  const rects = parts.map((p) => {
    const w = (Math.max(0, p.cents) / sum) * 100;
    const rect = `<rect x="${x.toFixed(3)}" y="0" width="${w.toFixed(3)}" height="10" style="fill:${color(p.color)}"><title>${esc(p.label)}: ${euro(p.cents)} €</title></rect>`;
    x += w;
    return rect;
  }).join('');
  return `<svg class="split-bar" viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label="${esc(label)}">${rects}</svg>`;
}

// months: [{ label, spend, income }] -> bars of spending with a line for income.
export function trend(months, label = '') {
  const max = Math.max(...months.flatMap((m) => [m.spend, m.income]), 0);
  if (!max) return '';
  const W = 300; const H = 150; const top = 16; const base = 128; const slot = W / months.length;
  const y = (cents) => base - (cents / max) * (base - top);
  const bars = months.map((m, i) => {
    const h = base - y(m.spend);
    return `<rect x="${(i * slot + slot * 0.2).toFixed(1)}" y="${y(m.spend).toFixed(1)}" width="${(slot * 0.6).toFixed(1)}" height="${h.toFixed(1)}" style="fill:${color(1)}"><title>${esc(m.label)}: ${euro(m.spend)} € spent</title></rect>`
      + `<text x="${(i * slot + slot / 2).toFixed(1)}" y="${H - 6}" class="chart-label">${esc(m.label)}</text>`;
  }).join('');
  const points = months.map((m, i) => `${(i * slot + slot / 2).toFixed(1)},${y(m.income).toFixed(1)}`).join(' ');
  const dots = months.map((m, i) => `<circle cx="${(i * slot + slot / 2).toFixed(1)}" cy="${y(m.income).toFixed(1)}" r="3.5" style="fill:${color(3)}"><title>${esc(m.label)}: ${euro(m.income)} € in</title></circle>`).join('');
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">`
    + `<line x1="0" y1="${base}" x2="${W}" y2="${base}" class="chart-axis"/>`
    + `<text x="2" y="10" class="chart-label start">${euro(Math.round(max / 100) * 100)} €</text>`
    + bars
    + `<polyline points="${points}" class="trend-line" style="stroke:${color(3)}"/>${dots}</svg>`;
}
