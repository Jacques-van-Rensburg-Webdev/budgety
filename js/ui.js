// Shared HTML helpers: Tippy's icons and windows, tags, the progress bar, the month picker, the
// category picker and the toast. Buttons carry data-act (handled in js/actions.js).

import { esc } from './esc.js';
import { money } from './money.js';
import { monthName, deDate, period } from './dates.js';

export { esc };

export const ICON = {
  home: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8L8 2l6.5 6" fill="none" stroke="#1B1B1B" stroke-width="1.4"/><rect x="3.5" y="7.5" width="9" height="7" fill="#FBF6EE" stroke="#1B1B1B"/><rect x="7" y="10" width="2.5" height="4.5" fill="#C9302C"/></svg>',
  chart: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="#2C7FB8" stroke="#1B1B1B"/><path d="M8 8V1.5A6.5 6.5 0 0 1 14.5 8z" fill="#C9302C" stroke="#1B1B1B"/><path d="M8 8h6.5A6.5 6.5 0 0 1 10 14.2z" fill="#F6B70F" stroke="#1B1B1B"/></svg>',
  bill: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1h10v14l-2-1.5L9 15l-2-1.5L5 15l-2-1.5z" fill="#FBF6EE" stroke="#1B1B1B"/><rect x="5" y="4" width="6" height="1.4" fill="#1B1B1B"/><rect x="5" y="7" width="6" height="1.4" fill="#1B1B1B"/><rect x="5" y="10" width="3.5" height="1.4" fill="#C9302C"/></svg>',
  more: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="2" width="14" height="12" fill="#E9DFCF" stroke="#1B1B1B"/><rect x="1" y="2" width="14" height="3" fill="#0F3D45"/><rect x="3" y="7" width="3" height="2" fill="#1B1B1B"/><rect x="7" y="7" width="6" height="2" fill="#2E9E4F"/><rect x="3" y="10.5" width="3" height="2" fill="#1B1B1B"/><rect x="7" y="10.5" width="4" height="2" fill="#F6B70F"/></svg>',
  plan: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2" width="11" height="13" fill="#FBF6EE" stroke="#1B1B1B"/><rect x="5.5" y="1" width="5" height="2.5" fill="#E9DFCF" stroke="#1B1B1B"/><path d="M4.5 7l1.2 1.2 2-2.2M4.5 11l1.2 1.2 2-2.2" fill="none" stroke="#2E9E4F" stroke-width="1.4"/><rect x="9" y="7" width="3" height="1.4" fill="#1B1B1B"/><rect x="9" y="11" width="3" height="1.4" fill="#C9302C"/></svg>',
  cash: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="4" width="14" height="9" fill="#2E9E4F" stroke="#1B1B1B"/><circle cx="8" cy="8.5" r="2" fill="#F6B70F" stroke="#1B1B1B"/></svg>',
  file: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1h7l3 3v11H3z" fill="#fff" stroke="#1B1B1B"/><path d="M10 1v3h3" fill="none" stroke="#1B1B1B"/><rect x="5" y="7" width="6" height="1.2" fill="#2E9E4F"/><rect x="5" y="9.5" width="6" height="1.2" fill="#2E9E4F"/><rect x="5" y="12" width="4" height="1.2" fill="#2E9E4F"/></svg>',
  info: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" fill="#2C7FB8" stroke="#1B1B1B"/><rect x="9" y="8" width="2" height="7" fill="#fff"/><rect x="9" y="5" width="2" height="2" fill="#fff"/></svg>',
  folder: (color) => `<svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true"><path d="M1 3h6l2 2h10v10H1z" style="fill:${color}" stroke="#1B1B1B"/></svg>`,
};

export const catColor = (c) => `var(--cat-${(c && c.color) || 7})`;
export const dot = (c) => `<span class="dot" style="background:${catColor(c)}" aria-hidden="true"></span>`;

// A window: title bar (red, or grey), body, optional status line and close button.
export function win(title, body, { label, grey = false, icon = '', close = '', status = '', id = '' } = {}) {
  return `<section class="win"${id ? ` id="${id}"` : ''} aria-label="${esc(label || title)}">`
    + `<div class="title${grey ? ' grey' : ''}">${icon}<h2 class="title-text">${esc(title)}</h2>`
    + (close ? `<button type="button" class="tbtn" data-act="${close}" aria-label="Close">×</button>` : '')
    + `</div><div class="body">${body}</div>`
    + (status ? `<div class="status-line">${status}</div>` : '')
    + '</section>';
}

export const empty = (text, extra = '') => `<div class="empty"><span>${text}</span>${extra}</div>`;

// The striped bar: green, brown from 80%, red stripes when over.
export function progress(pct, label) {
  const cls = pct > 100 ? ' over' : pct >= 80 ? ' near' : '';
  return `<div class="sunken progress${cls}" role="progressbar" aria-valuenow="${Math.min(pct, 999)}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(label)}"><div style="width:${Math.min(100, Math.max(0, pct))}%"></div></div>`;
}

// Where a transaction's category came from.
export function sourceTag(t) {
  if (t.isTransfer) return '<span class="tag grey">Transfer</span>';
  if (!t.categoryId) return '<span class="tag">Uncategorised</span>';
  if (t.categorySource === 'rule') return '<span class="tag blue">Rule</span>';
  if (t.categorySource === 'auto') return '<span class="tag grey">Auto</span>';
  return '';
}

// Category name with its colour; Uncategorised for null.
export const catLabel = (c) => (c ? `${dot(c)}<span>${esc(c.name)}</span>` : `<span class="dot is-none" aria-hidden="true"></span><span>Uncategorised</span>`);

// ‹ December 2026 › with the period's dates when payday isn't the 1st.
export function monthNav(key, payday, current) {
  const p = period(key, payday);
  return '<div class="row">'
    + '<button type="button" class="btn sm" data-act="month" data-n="-1" aria-label="Previous month">‹</button>'
    + `<span class="grow center stack"><span class="b">${esc(monthName(key))}</span>${payday > 1 ? `<span class="xs muted">${deDate(p.start)} – ${deDate(p.end)}</span>` : ''}</span>`
    + '<button type="button" class="btn sm" data-act="month" data-n="1" aria-label="Next month">›</button>'
    + (key === current ? '' : '<button type="button" class="btn sm" data-act="month-now">Now</button>')
    + '</div>';
}

// Category options for a <select>, subcategories indented. none: an "Uncategorised" option.
export function categoryOptions(cats, selected, { none = 'Uncategorised', skip = null, topOnly = false } = {}) {
  const tops = cats.filter((c) => !c.parentId);
  const opt = (c, indent) => (c.id === skip ? '' : `<option value="${esc(c.id)}"${c.id === selected ? ' selected' : ''}>${indent ? '\u00a0\u00a0\u00a0' : ''}${esc(c.icon || '')} ${esc(c.name)}</option>`);
  return (none ? `<option value=""${!selected ? ' selected' : ''}>${esc(none)}</option>` : '')
    + tops.map((c) => opt(c, false) + (topOnly ? '' : cats.filter((k) => k.parentId === c.id).map((k) => opt(k, true)).join(''))).join('');
}

export const moneyHtml = (cents, { sign = false } = {}) => `<span class="num ${cents < 0 ? 'out' : cents > 0 ? 'in' : ''}">${sign && cents > 0 ? '+' : ''}${esc(money(cents))}</span>`;

// The toast: a message, with Undo when an undo is waiting (data-act="undo").
let toastTimer = null;
export function showToast(message, { undo = false } = {}) {
  const toast = document.getElementById('toast');
  toast.innerHTML = `<span>${esc(message)}</span>${undo ? '<button type="button" class="btn sm" data-act="undo">Undo</button>' : ''}`;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, undo ? 8000 : 3200);
}
export function hideToast() {
  const toast = document.getElementById('toast');
  if (toast) toast.hidden = true;
}
