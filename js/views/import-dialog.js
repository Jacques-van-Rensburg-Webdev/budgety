// The Import CSV dialog: pick the file; Budgety finds the encoding, delimiter, header row and
// bank; the columns (to check, or to choose for other banks); a preview of the first 10 rows as
// they'll be saved, with the counts; Import.

import { FIELDS, FIELD_LABELS, analyse, mappingReady } from '../csv.js';
import { previewImport } from '../ops.js';
import { categories } from '../data.js';
import { deDate } from '../dates.js';
import { ui } from '../ui-state.js';
import { ICON, catLabel, empty, esc, moneyHtml, win } from '../ui.js';

export const openImport = () => { ui.dialog = { type: 'import' }; };

// Reads the picked file into the dialog.
export async function readImportFile(file) {
  if (!file) return;
  const d = { type: 'import', fileName: file.name };
  try {
    const result = analyse(new Uint8Array(await file.arrayBuffer()));
    if (result.error) d.error = result.error;
    else { d.a = result; d.showColumns = !result.preset; }
  } catch {
    d.error = 'Budgety couldn’t read this file.';
  }
  ui.dialog = d;
}

// The preview for the dialog as it stands (null until a file is read and mapped).
export function importPreview(d) {
  if (!d.a || !mappingReady(d.a.mapping)) return null;
  return previewImport(d.a.rows, d.a.mapping);
}

function columns(a) {
  const opts = (field) => `<option value="-1">${field === 'date' || field === 'amount' ? '— choose —' : 'None'}</option>`
    + a.headers.map((h, i) => `<option value="${i}"${a.mapping[field] === i ? ' selected' : ''}>${esc(h || `Column ${i + 1}`)}</option>`).join('');
  return '<fieldset class="group"><legend>Columns</legend><div class="stack gap-8">'
    + FIELDS.map((f) => `<label class="cols-map"><span class="small">${esc(FIELD_LABELS[f])}</span><select class="input" id="map-${f}" data-act="map-field" data-field="${f}">${opts(f)}</select></label>`).join('')
    + '<span class="xs muted">Use Amount for one column with + and −, or Money out and Money in for two columns.</span></div></fieldset>';
}

function preview(p) {
  const cats = new Map(categories().map((c) => [c.id, c]));
  const rows = p.fresh.slice(0, 10);
  const counts = `<div class="info"><span class="b">${p.fresh.length} new, ${p.dupes} already saved, ${p.skipped} ${p.skipped === 1 ? 'row' : 'rows'} skipped</span>`
    + `<span class="xs">${p.skipped ? 'Rows without a date or amount (and pending ones) are skipped. ' : ''}${p.dupes ? 'Transactions you imported before are left out.' : ''}</span></div>`;
  if (!rows.length) return counts + empty(p.dupes ? 'Everything in this file is already saved.' : 'No transactions found in this file.');
  return counts + '<span class="small b">Preview (first 10 new rows)</span><div class="sunken txn-list">'
    + rows.map((t) => '<div class="preview-row">'
      + `<span class="stack grow"><span class="b ellipsis">${esc(t.counterparty || t.description || '—')}</span>`
      + `<span class="xs muted ellipsis">${esc(deDate(t.date))} · ${esc(t.description)}</span>`
      + `<span class="xs row">${t.isTransfer ? '<span class="tag grey">Transfer</span>' : catLabel(cats.get(t.categoryId))}</span></span>`
      + `${moneyHtml(t.amountCents, { sign: true })}</div>`).join('')
    + '</div>';
}

export function viewImportDialog(d) {
  let body = '';
  if (!d.a) {
    body = '<label class="btn primary big file-btn">Choose a CSV file…<input type="file" id="import-file" accept=".csv,text/csv" class="visually-hidden"></label>'
      + (d.fileName ? `<span class="small">File: ${esc(d.fileName)}</span>` : '')
      + (d.error ? `<div class="err" role="alert">${esc(d.error)}</div>` : '')
      + '<span class="xs muted">Sparkasse, N26, DKB, ING and Commerzbank are recognised. Other banks work too: you choose the columns. The file stays on this device.</span>'
      + '<button type="button" class="btn big" data-act="dialog-close">Cancel</button>';
  } else {
    const { a } = d;
    const p = importPreview(d);
    body = `<div class="row between wrap"><span class="b ellipsis">${esc(d.fileName)}</span><span class="tag ${a.preset ? 'blue' : ''}">${esc(a.preset || 'Other bank')}</span></div>`
      + `<span class="xs muted">${esc(a.encoding)} · ${a.delimiter === ';' ? 'semicolons' : a.delimiter === ',' ? 'commas' : 'tabs'} · ${a.rows.length} rows</span>`
      + (a.preset
        ? `<button type="button" class="node flush" data-act="import-columns" aria-expanded="${Boolean(d.showColumns)}"><span class="pm" aria-hidden="true">${d.showColumns ? '−' : '+'}</span><span class="small">Check the columns</span></button>`
        : '<div class="info small">Budgety doesn’t know this bank’s format. Check which column is which.</div>')
      + (d.showColumns ? columns(a) : '')
      + (p ? preview(p) : '<div class="err">Choose the date column and an amount column to see the preview.</div>')
      + '<div class="cols-save">'
      + `<button type="button" class="btn primary big" data-act="import-commit"${p && p.fresh.length ? '' : ' disabled'}>Import${p && p.fresh.length ? ` ${p.fresh.length}` : ''}</button>`
      + '<button type="button" class="btn big" data-act="dialog-close">Cancel</button></div>'
      + '<button type="button" class="link" data-act="import-open">Choose another file</button>';
  }
  return win('Import CSV', body, { icon: ICON.file, close: 'dialog-close' });
}
