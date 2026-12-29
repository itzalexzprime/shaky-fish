import { tr, onLang } from '../systems/lang.ts';

// Every text and label remembers its English original, so changing the language only walks over the page and swaps the words.
const texts = new WeakMap(); // text node -> English
const labels = new WeakMap(); // element -> { attribute: English }
const SPOKEN = new Set(['title', 'aria-label', 'placeholder', 'alt']);
const textNode = (s) => { const n = document.createTextNode(tr(s)); texts.set(n, s); return n; };
// Words that must stay as they are, such as a name somebody typed.
export const raw = (s) => document.createTextNode(String(s));
export function setText(el, s) { el.replaceChildren(textNode(String(s))); }

onLang(() => {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (texts.has(n)) n.data = tr(texts.get(n));
    else if (labels.has(n)) for (const [k, v] of Object.entries(labels.get(n))) n.setAttribute(k, tr(v));
  }
});

// Tiny element builder. Text always goes in as text, never as HTML.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (SPOKEN.has(k) && typeof v === 'string' && v) { el.setAttribute(k, tr(v)); labels.set(el, { ...labels.get(el), [k]: v }); }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : textNode(String(c)));
  }
  return el;
}

// Is the player typing in a text box inside this element right now?
const TEXT_BOX = 'textarea, select, input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"])';
export const isTextBox = (el) => !!el?.matches?.(TEXT_BOX);
export const typingIn = (root) => isTextBox(document.activeElement) && root.contains(document.activeElement);

export const fmt = (n) => Math.round(n).toLocaleString('en-US');
// For the money box, where a billion must fit: 12.3M, 5.04B
export const fmtShort = (n) => { for (const [size, letter] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']]) if (n >= size * (letter === 'M' ? 10 : 1)) return `${(Math.floor((n / size) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: n / size >= 100 ? 0 : n / size >= 10 ? 1 : 2 })}${letter}`; return fmt(n); };
export const fmtKg = (kg) => `${kg >= 100 ? Math.round(kg).toLocaleString('en-US') : kg >= 10 ? kg.toFixed(1) : kg.toFixed(2)} kg`;
