import { ru } from '../lang/ru.ts';
import { MUTATIONS, isFeminine } from '../lang/ru-names.ts';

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
  return { re: new RegExp(`^${source}$`), raw, to, fixed: k.replace(/\{=?\}/g, '').length, dotted: k.includes(' · ') };
}).sort((a, b) => b.fixed - a.fixed); // the most specific one wins

const NUMBER = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;
const toNumber = (s) => Number(String(s).replace(/[,\s\u00a0+]/g, ''));
const local = (s) => (NUMBER.test(s) ? s.replaceAll(',', '\u00a0') : s); // 1,234 -> 1 234
const MONEY = /^([+-]?[\d,.]+)([TBM]?)( (?:D|N\$|XP))?$/; // "250,000 D", "5.04B"
const SHORT = { T: '\u00a0трлн', B: '\u00a0млрд', M: '\u00a0млн' };
const seen = new Map();

function lookup(text) {
  if (Object.hasOwn(ru, text)) return ru[text];
  const sum = MONEY.exec(text);
  if (sum) return `${sum[1].replaceAll(',', '\u00a0')}${SHORT[sum[2]] ?? ''}${sum[3] === ' XP' ? ' опыта' : sum[3] ?? ''}`;
  if (!/[A-Za-z]/.test(text)) return local(text);
  // texts joined with a dot are taken apart before a loose rule can swallow the whole line; the loosest rules come last
  const dotted = text.includes(' · ');
  return byRule(text, (r) => (dotted ? r.dotted : r.fixed > 5)) ?? fishName(text) ?? counted(text) ?? pieces(text) ?? byRule(text, () => true);
}

function byRule(text, use) {
  for (const r of rules) {
    const m = use(r) ? r.re.exec(text) : null;
    if (!m) continue;
    const parts = m.slice(1).map((p, i) => (r.raw[i] ? p : russian(p)));
    return r.to.replace(/\{(\d)(?::([^|}]*)\|([^|}]*)\|([^}]*))?\}/g, (_, i, one, few, many) => (one === undefined ? parts[i] : plural(toNumber(m[Number(i) + 1]), one, few, many)));
  }
  return null;
}

// "Golden Shaky Cod": mutations in front of a fish
function fishName(text) {
  const words = text.split(' '), mutations = [];
  while (words.length > 1 && Object.hasOwn(MUTATIONS, words[0]) && !Object.hasOwn(ru, words.join(' '))) mutations.push(words.shift()); // a Golden Sturgeon is a fish of its own
  const fish = words.join(' ');
  if (!mutations.length || !Object.hasOwn(ru, fish)) return null;
  const name = ru[fish], end = isFeminine(name) ? 1 : 0;
  const front = mutations.map((m, i) => { const w = MUTATIONS[m][end]; return i ? w.toLowerCase() : w; }).join(' ');
  return `${front} ${/^(Саша|Маша)$/.test(name) ? name : name[0].toLowerCase() + name.slice(1)}`;
}
// "3 Worm" -> "Червяк x3", "Worm x3", "+3 Worm"
function counted(text) {
  let m = /^(\+?)([\d,.]+) (.+)$/.exec(text);
  if (m && Object.hasOwn(ru, m[3])) return `${m[1]}${ru[m[3]]} x${local(m[2])}`;
  m = /^(.+) ([x÷][\d,.]+)$/.exec(text);
  if (m && known(m[1])) return `${russian(m[1])} ${m[2].replaceAll(',', '\u00a0')}`;
  return null;
}
// Texts joined from parts: "Level 5 · 300 D", "Rain, Night", "Lucky, Comet"
function pieces(text) {
  for (const [gap, ruGap] of [[' · ', ' · '], [': ', ': '], [' + ', ' + '], [', ', ', '], [' or ', ' или '], [' and ', ' и ']]) {
    if (!text.includes(gap)) continue;
    const parts = gap === ': ' ? [text.slice(0, text.indexOf(gap)), text.slice(text.indexOf(gap) + 2)] : text.split(gap), done = parts.map(russian);
    if (done.some((p, i) => p !== parts[i])) return done.join(ruGap);
  }
  return null;
}

function russian(text) {
  if (seen.has(text)) return seen.get(text);
  const lead = /^[\s·]*/.exec(text)[0], tail = /\s*$/.exec(text.slice(lead.length))[0];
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
