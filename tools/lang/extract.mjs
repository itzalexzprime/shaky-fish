// Lists every text a player can read, so the Russian file can be checked against it.
//   node tools/lang/extract.mjs            texts without a translation
//   node tools/lang/extract.mjs --all      everything, with where it comes from
import fs from 'node:fs';
import path from 'node:path';
import { parseSync } from 'rolldown/utils';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), 'utf8');
const SKIP_FILE = /src\/(dev|lang|art\/px|audio)\//;
const files = ['src', 'shared'].flatMap(function walk(d) { return fs.readdirSync(new URL(`${d}/`, ROOT), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.(js|ts)$/.test(e.name) ? [`${d}/${e.name}`] : [])); }).filter((f) => !SKIP_FILE.test(f));

const found = new Map(); // text -> file
const add = (text, file) => { const t = text.trim(); if (!/[A-Za-z]{2}/.test(t.replace(/\{\}/g, '')) || found.has(t)) return; found.set(t, file); };
// Things that look like code and not like words.
const isCode = (s) => /^[a-z0-9_.:/#%()=+-]+$/.test(s) || /^[a-z][a-zA-Z0-9]+$/.test(s) || /^[MmLl]?[\d\s.,-]+[A-Za-z]/.test(s) || /^(#|\.|\/|https?:|data:|var\(|--|0 0|inset|rgba|<)/.test(s) || /px\b|^[A-Z_]+$|\bnode\b|SELECT|localStorage|application\//.test(s);
const SKIP_KEYS = new Set(['id', 'kind', 'class', 'type', 'role', 'look', 'css', 'color', 'font', 'fontFamily', 'stroke', 'fill', 'd', 'place', 'behavior', 'ease', 'method', 'path', 'viewBox', 'event', 'shop', 'group', 'transform', 'display', 'position', 'mode', 'key', 'autocomplete', 'autocapitalize', 'spellcheck', 'accept', 'art']);
const SKIP_CALLS = new Set(['getElementById', 'querySelector', 'querySelectorAll', 'closest', 'matches', 'addEventListener', 'removeEventListener', 'emit', 'on', 'once', 'icon', 'play', 'createElement', 'createElementNS', 'setAttribute', 'toggle', 'add', 'remove', 'contains', 'warn', 'error', 'log', 'storageKey', 'getItem', 'setItem', 'removeItem', 'getContext', 'get', 'has', 'registerWorldView', 'authed', 'request', 'startsWith', 'includes', 'replace', 'split', 'pStart', 'pEnd', 'addKey', 'Error', 'itemPic', 'funPic', 'act', 'matchMedia', 'test', 'getContextAttributes', 'setFontFamily', 'validateFail', 'fail', 'push_code', 'raw']);
const OK_CALLS = { registerWorldView: 1 }; // the argument that is a label

function visit(node, file, parents) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach((n) => visit(n, file, parents)); return; }
  if (typeof node.type !== 'string') return;
  if (/^(Import|ExportNamed|ExportAll)/.test(node.type) && node.source) return;
  if (node.type === 'Property' && !node.computed && SKIP_KEYS.has(node.key.name ?? node.key.value) && node.value.type !== 'ObjectExpression') return;
  if (node.type === 'Property') { visit(node.value, file, parents); return; } // keys are never shown
  if (node.type === 'SwitchCase') { visit(node.consequent, file, parents); return; }
  if (node.type === 'BinaryExpression' && /^[!=]=/.test(node.operator)) return;
  if (node.type === 'MemberExpression') { visit(node.object, file, parents); return; }
  if (node.type === 'CallExpression' || node.type === 'NewExpression') {
    const name = node.callee.name ?? node.callee.property?.name;
    visit(node.callee, file, parents);
    if (name in OK_CALLS) { visit(node.arguments[OK_CALLS[name]], file, parents); visit(node.arguments.slice(2), file, parents); return; }
    if (SKIP_CALLS.has(name)) { node.arguments.filter((a) => a.type !== 'Literal' && a.type !== 'TemplateLiteral').forEach((a) => visit(a, file, parents)); return; }
    if (name === 'h') { visit(node.arguments.slice(1), file, parents); return; }
    visit(node.arguments, file, parents); return;
  }
  if (node.type === 'TemplateLiteral') {
    const text = node.quasis.map((q) => q.value.cooked).join('{}');
    if (/[A-Za-z]{2}/.test(text) && !isCode(text.replaceAll('{}', '1')) && !/^\{\}[a-z_:/.-]*$|_\{\}$/.test(text)) add(text, file);
    visit(node.expressions, file, parents); return;
  }
  if (node.type === 'Literal') { if (typeof node.value === 'string' && !isCode(node.value)) add(node.value, file); return; }
  for (const [k, v] of Object.entries(node)) if (k !== 'type' && k !== 'start' && k !== 'end') visit(v, file, parents);
}
for (const f of files) visit(parseSync(f, read(f)).program, f, []);
export { found };

if (process.argv[1]?.endsWith('extract.mjs')) {
  globalThis.localStorage = { getItem: () => 'ru', setItem() {} };
  const { known } = await import('../../src/systems/lang.js');
  const all = process.argv.includes('--all');
  for (const [t, f] of found) if (all || !known(t.replaceAll('{}', '7'))) console.log(`${f}\t${JSON.stringify(t)}`);
}
