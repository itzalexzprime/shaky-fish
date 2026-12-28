// Tiny element builder. Text always goes in as text, never as HTML.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Is the player typing in a text box inside this element right now?
const TEXT_BOX = 'textarea, select, input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"])';
export const isTextBox = (el) => !!el?.matches?.(TEXT_BOX);
export const typingIn = (root) => isTextBox(document.activeElement) && root.contains(document.activeElement);

export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const fmtKg = (kg) => `${kg >= 100 ? Math.round(kg).toLocaleString('en-US') : kg >= 10 ? kg.toFixed(1) : kg.toFixed(2)} kg`;
