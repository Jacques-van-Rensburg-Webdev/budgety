// Amounts in cents, shown the German way: 4245 -> "42,45", 123456 -> "1.234,56". No HTML here.
// Money is always integer cents; negative means money out.

const FORMAT = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const euro = (cents) => FORMAT.format(cents / 100);
// "1.234,56 €", "-45,99 €"
export const money = (cents) => `${euro(cents)} €`;
// "+22%" / "−8%" / "0%"
export const pctChange = (now, before) => {
  if (!before) return '';
  const p = Math.round(((now - before) / before) * 100);
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)}%`;
};

// The digits of an amount, without its sign: "1.234,56", "1234.56", "45", "1.234" -> cents; else NaN.
function unsigned(s) {
  if (!s) return NaN;
  if (s.includes(',')) {
    // German: dots group thousands, the comma is the decimal point.
    if (!/^\d{1,3}(\.\d{3})*(,\d{0,2})?$|^\d+(,\d{0,2})?$/.test(s)) return NaN;
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.234" or "12.345.678": thousands only.
    s = s.replace(/\./g, '');
  } else if (!/^\d+(\.\d{0,2})?$/.test(s)) {
    return NaN;
  }
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number((frac + '00').slice(0, 2));
}

// "42,45", "42.45", "1.234,56", "€ 12" -> cents; anything else (or a sign) -> NaN. For typed amounts.
export function parseEuro(text) {
  return unsigned(String(text || '').replace(/[\s€]/g, ''));
}

// Statement amounts with a sign: "-45,99", "45,99-", "+1.234,56 €", "-1234.56", "−12,00" -> cents.
export function parseAmount(text) {
  let s = String(text || '').replace(/[\s\u00a0€]|EUR/gi, '').replace(/\u2212/g, '-');
  let sign = 1;
  if (/^[-+]/.test(s)) { sign = s[0] === '-' ? -1 : 1; s = s.slice(1); }
  else if (/[-+]$/.test(s)) { sign = s.endsWith('-') ? -1 : 1; s = s.slice(0, -1); }
  const cents = unsigned(s);
  return Number.isNaN(cents) ? NaN : sign * cents || 0;
}
