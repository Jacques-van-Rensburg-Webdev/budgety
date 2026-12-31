// Categories and rules: the starter categories, the built-in German merchant rules, and giving
// each transaction a category. No HTML and no storage here.
//
// Order of matching:
// 1. A category the user set on that transaction by hand: never overwritten.
// 2. User rules, by priority.
// 3. Built-in rules.
// 4. No match: uncategorised (categoryId null), for the inbox. No guessing.

// type: bill · spending · savings · income. color: one of the 8 --cat-* tokens. need: a spending
// category's money comes from Everyday (true) or Spending money (false) in the plan.
export const STARTER_CATEGORIES = [
  { id: 'rent', name: 'Rent', type: 'bill', color: 1, icon: '🏠' },
  { id: 'utilities', name: 'Utilities', type: 'bill', color: 6, icon: '💡' },
  { id: 'phone', name: 'Phone and internet', type: 'bill', color: 2, icon: '📱' },
  { id: 'insurance', name: 'Insurance', type: 'bill', color: 5, icon: '🛡️' },
  { id: 'subscriptions', name: 'Subscriptions', type: 'bill', color: 8, icon: '🔁' },
  { id: 'transport', name: 'Transport', type: 'spending', need: true, color: 2, icon: '🚆' },
  { id: 'groceries', name: 'Groceries', type: 'spending', need: true, color: 3, icon: '🛒' },
  { id: 'eating-out', name: 'Eating out', type: 'spending', need: false, color: 4, icon: '🍽️' },
  { id: 'shopping', name: 'Shopping', type: 'spending', need: false, color: 1, icon: '🛍️' },
  { id: 'health', name: 'Health', type: 'spending', need: true, color: 8, icon: '💊' },
  { id: 'fun', name: 'Fun', type: 'spending', need: false, color: 5, icon: '🎉' },
  { id: 'gifts', name: 'Gifts', type: 'spending', need: false, color: 6, icon: '🎁' },
  { id: 'savings', name: 'Savings', type: 'savings', color: 3, icon: '🐷' },
  { id: 'income', name: 'Income', type: 'income', color: 3, icon: '💶', locked: true },
  { id: 'other', name: 'Other', type: 'spending', need: false, color: 7, icon: '📦' },
].map((c) => ({ parentId: null, ...c }));

export const TYPES = { bill: 'Bill', spending: 'Spending', savings: 'Savings', income: 'Income' };
export const ICONS = ['🏠', '💡', '📱', '🛡️', '🔁', '🚆', '🚗', '🛒', '🍽️', '☕', '🛍️', '💊', '🎉', '🎁', '🐷', '💶', '📦', '🐶', '👶', '🎓', '✈️', '🏋️', '💇', '🧾'];

// Built-in rules: text that appears in the counterparty (or description) of German merchants.
const BUILTIN = {
  groceries: ['REWE', 'Edeka', 'Lidl', 'Aldi', 'Netto', 'Penny', 'Kaufland', 'Tegut', 'Norma', 'Denns', 'Alnatura', 'Globus', 'Marktkauf'],
  shopping: ['Drogerie', 'Rossmann', 'Müller Handels', 'Zalando', 'IKEA', 'MediaMarkt', 'Saturn', 'Otto Group', 'H&M', 'Decathlon', 'Douglas', 'Amazon', 'Thalia'],
  transport: ['DB Vertrieb', 'Deutsche Bahn', 'BVG', 'MVG', 'HVV', 'RMV', 'KVB', 'VBB', 'Uber', 'FREENOW', 'Bolt', 'Tankstelle', 'Aral', 'Shell', 'Esso', 'Flixbus', 'Deutschlandticket'],
  subscriptions: ['Netflix', 'Spotify', 'Disney Plus', 'DisneyPlus', 'Amazon Prime', 'Prime Video', 'Apple.com', 'YouTube', 'Audible', 'DAZN', 'Sky Deutschland', 'ChatGPT', 'Adobe'],
  phone: ['Vodafone', 'Telekom', 'Telefonica', 'O2 ', '1&1', 'Congstar', 'Freenet', 'Fraenk'],
  utilities: ['Rundfunk', 'ARD ZDF', 'Beitragsservice', 'Stadtwerke', 'Vattenfall', 'E.ON', 'EnBW', 'Lichtblick', 'Tibber', 'Ostrom'],
  rent: ['Miete', 'Hausverwaltung', 'Wohnungsbau', 'Vonovia'],
  insurance: ['Versicherung', 'Allianz', 'HUK-Coburg', 'HUK24', 'ERGO', 'AXA', 'Debeka', 'Signal Iduna', 'Haftpflicht'],
  'eating-out': ['Lieferando', 'Wolt', 'McDonald', 'Burger King', 'Starbucks', 'Restaurant', 'Café', 'Cafe ', 'Bäckerei', 'Backwerk', 'Pizzeria', 'Döner', 'Vapiano'],
  health: ['Apotheke', 'Zahnarzt', 'Arztpraxis', 'Physiotherapie', 'Fielmann', 'Optiker'],
  fun: ['Kino', 'Cinema', 'CinemaxX', 'Eventim', 'Steam', 'PlayStation', 'Nintendo', 'Xbox', 'Urban Sports'],
  income: ['Gehalt', 'Lohn', 'Salary', 'Kindergeld', 'Erstattung Finanzamt'],
  savings: ['Sparplan', 'Tagesgeld', 'Trade Republic', 'Scalable Capital'],
};

// Longer, more specific names first ("Amazon Prime" before "Amazon").
export const BUILTIN_RULES = Object.entries(BUILTIN)
  .flatMap(([categoryId, words]) => words.map((w) => ({ categoryId, w })))
  .sort((a, b) => b.w.length - a.w.length)
  .map(({ categoryId, w }, i) => ({
    id: `b-${categoryId}-${w.toLowerCase().replace(/[^a-z0-9äöü]+/g, '-')}`,
    priority: i + 1,
    match: { field: categoryId === 'rent' || categoryId === 'income' ? 'any' : 'counterparty', contains: w.trim() },
    categoryId,
    createdBy: 'builtin',
  }));

const low = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const cleanIban = (s) => String(s || '').replace(/\s/g, '').toUpperCase();

// User rules above built-in ones; then by priority (1 first).
export const sortRules = (rules) => [...rules].sort((a, b) => (a.createdBy === 'user' ? 0 : 1) - (b.createdBy === 'user' ? 0 : 1) || a.priority - b.priority);

// The text a rule looks in. field 'any': description or counterparty. A built-in counterparty rule
// also looks in the description when the bank gives no counterparty.
function haystacks(rule, t) {
  const { field } = rule.match;
  if (field === 'iban') return [cleanIban(t.counterpartyIban)];
  if (field === 'description') return [low(t.description)];
  if (field === 'counterparty') return rule.createdBy === 'builtin' && !t.counterparty ? [low(t.description)] : [low(t.counterparty)];
  return [low(t.counterparty), low(t.description)];
}

// A rule matches when its field contains its text (any case), within its amount range (in cents,
// on the amount without its sign). Rules for an Income category only match money in.
export function ruleMatches(rule, t, categories = []) {
  const { contains, minCents, maxCents } = rule.match;
  if (!contains) return false;
  const needle = rule.match.field === 'iban' ? cleanIban(contains) : low(contains);
  if (!haystacks(rule, t).some((h) => h && h.includes(needle))) return false;
  const abs = Math.abs(t.amountCents);
  if (minCents != null && abs < minCents) return false;
  if (maxCents != null && abs > maxCents) return false;
  const cat = categories.find((c) => c.id === rule.categoryId);
  if (cat && cat.type === 'income' && t.amountCents <= 0) return false;
  if (cat && cat.type !== 'income' && rule.createdBy === 'builtin' && t.amountCents > 0 && cat.type !== 'savings') return false;
  return true;
}

// -> { categoryId, categorySource } for one transaction. sorted: rules from sortRules().
export function categorise(t, sorted, categories = []) {
  if (t.categorySource === 'user') return { categoryId: t.categoryId, categorySource: 'user' };
  const ids = new Set(categories.map((c) => c.id));
  const rule = sorted.find((r) => (!categories.length || ids.has(r.categoryId)) && ruleMatches(r, t, categories));
  if (!rule) return { categoryId: null, categorySource: null };
  return { categoryId: rule.categoryId, categorySource: rule.createdBy === 'user' ? 'rule' : 'auto' };
}

// All transactions, with categories from the rules. Hand-set ones and transfers are kept as they are.
export function applyRules(txns, rules, categories = []) {
  const sorted = sortRules(rules);
  return txns.map((t) => {
    if (t.isTransfer && t.categorySource !== 'user') return { ...t, categoryId: null, categorySource: null };
    const r = categorise(t, sorted, categories);
    return r.categoryId === t.categoryId && r.categorySource === t.categorySource ? t : { ...t, ...r };
  });
}

// The rule that gave a transaction its category, for "Rule" tags and the rules list.
export const ruleFor = (t, rules, categories = []) => (t.categorySource === 'rule' || t.categorySource === 'auto'
  ? sortRules(rules).find((r) => r.categoryId === t.categoryId && ruleMatches(r, t, categories)) || null
  : null);

export const countMatches = (rule, txns, categories = []) => txns.filter((t) => !t.isTransfer && ruleMatches(rule, t, categories)).length;

// Who a transaction is with, for grouping: the counterparty, or the description without one.
export const whoOf = (t) => low(t.counterparty) || low(t.description);

// Other transactions from the same counterparty that aren't in `categoryId` yet ("Apply to 12 other
// transactions from REWE?").
export const othersLike = (t, txns, categoryId) => txns.filter((x) => x.id !== t.id && !x.isTransfer && whoOf(x) === whoOf(t) && x.categoryId !== categoryId);

// The user rule that "Apply to all" makes: counterparty contains the counterparty's name.
export function ruleFromTxn(t, categoryId, id, priority = 1) {
  return {
    id,
    priority,
    match: t.counterparty ? { field: 'counterparty', contains: t.counterparty.trim() } : { field: 'description', contains: t.description.trim().slice(0, 40) },
    categoryId,
    createdBy: 'user',
  };
}

// A category and its subcategories (one level deep).
export const familyOf = (id, categories) => [id, ...categories.filter((c) => c.parentId === id).map((c) => c.id)];
// The top-level category of a category (itself when it has no parent).
export const topOf = (id, categories) => {
  const c = categories.find((x) => x.id === id);
  return c && c.parentId ? c.parentId : id;
};
