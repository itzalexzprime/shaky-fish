import { ru } from '../lang/ru.js';

// The language of the game. English text is written straight into the code and doubles as the key; Russian lives in src/lang/ru.js.
//   'Bag': 'Сумка'                                exact text
//   'Level {}': 'Уровень {0}'                     {} matches anything; what it matched is translated too
//   'Playing as {=}': 'Ты играешь как {0}'        {=} is left exactly as it is (a name somebody typed)
//   '{} casts left': 'Ещё {0} {0:заброс|заброса|забросов}'   the right plural for that number
const KEY = 'shakyfish.lang'; // per device, not part of the save
const LANGS = ['en', 'ru'];
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const fromBrowser = () => (/^(ru|be|uk|kk)\b/i.test(globalThis.navigator?.language ?? '') ? 'ru' : 'en');
const chosen = read();
let lang = LANGS.includes(chosen) ? chosen : fromBrowser();
const listeners = new Set();

export const getLang = () => lang;
export const onLang = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export function setLang(next) {
  if (!LANGS.includes(next)) return;
  try { localStorage.setItem(KEY, next); } catch { /* storage blocked: it lasts until the page closes */ }
  if (next === lang) return;
  lang = next;
  listeners.forEach((fn) => fn(lang));
}

// 1 рыба, 2 рыбы, 5 рыб, 11 рыб, 21 рыба
export function plural(n, one, few, many) {
  const whole = Math.abs(n);
  if (!Number.isInteger(whole)) return few;
  const d = whole % 10, h = whole % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rules = Object.entries(ru).filter(([k]) => /\{=?\}/.test(k)).map(([k, to]) => {
  const raw = [];
  const source = k.split(/(\{=?\})/).map((part) => { if (part !== '{}' && part !== '{=}') return escape(part); raw.push(part === '{=}'); return '([\\s\\S]+?)'; }).join('');
  return { re: new RegExp(`^${source}$`), raw, to, fixed: k.replace(/\{=?\}/g, '').length };
}).sort((a, b) => b.fixed - a.fixed); // the most specific one wins

const NUMBER = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;
const toNumber = (s) => Number(String(s).replace(/[,\s\u00a0+]/g, ''));
const local = (s) => (NUMBER.test(s) ? s.replaceAll(',', '\u00a0') : s); // 1,234 -> 1 234
const seen = new Map();

function lookup(text) {
  if (Object.hasOwn(ru, text)) return ru[text];
  if (!/[A-Za-z]/.test(text)) return local(text);
  for (const r of rules) {
    const m = r.re.exec(text);
    if (!m) continue;
    const parts = m.slice(1).map((p, i) => (r.raw[i] ? p : russian(p)));
    return r.to.replace(/\{(\d)(?::([^|}]*)\|([^|}]*)\|([^}]*))?\}/g, (_, i, one, few, many) => (one === undefined ? parts[i] : plural(toNumber(m[Number(i) + 1]), one, few, many)));
  }
  return null;
}

function russian(text) {
  if (seen.has(text)) return seen.get(text);
  const lead = /^\s*/.exec(text)[0], tail = /\s*$/.exec(text.slice(lead.length))[0];
  const core = text.slice(lead.length, text.length - tail.length);
  const found = core ? lookup(core) : null;
  const out = found === null ? text : lead + found + tail;
  if (seen.size > 4000) seen.clear(); // countdowns and prices make new texts for ever
  seen.set(text, out);
  return out;
}

export const tr = (text) => (lang === 'en' ? text : russian(String(text)));
// For the check that nothing was forgotten: is there a translation for this text?
export const known = (text) => lookup(String(text).trim()) !== null;
