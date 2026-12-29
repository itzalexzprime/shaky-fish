import { h, setText } from './dom.ts';
import { tierLabel } from '../data/fish.ts';
import { fish } from '../data/fish.ts';
import { balance } from '../data/balance.ts';
import { bus } from '../systems/bus.ts';
import { icon } from './svg.ts';
import type { Dict, Fish } from '../../shared/types.ts';
import type { On } from './dom.ts';

let panel: HTMLDivElement | null = null;

// Practice reel with live numbers. Nothing here touches your save.
export function openLab() {
  if (panel) return;
  const R = balance.reel;
  const state = { fishId: 'cod', control: 0, haste: 0 };
  const sliders = [
    { key: 'barSize', label: 'Bar size', min: 0.08, max: 0.5, step: 0.01, def: () => R.barSizeByTier[(fish.find((f) => f.id === state.fishId) as Fish).tier] },
    { key: 'fishSpeed', label: 'Fish speed', min: 0.05, max: 1.5, step: 0.01, def: () => R.fishSpeedByTier[(fish.find((f) => f.id === state.fishId) as Fish).tier] },
    { key: 'gravity', label: 'Bar gravity', min: 0.5, max: 4, step: 0.05, def: () => R.bar.gravity },
    { key: 'lift', label: 'Bar lift', min: 1, max: 8, step: 0.05, def: () => R.bar.lift },
    { key: 'fillPerSec', label: 'Fill per second', min: 0.04, max: 0.6, step: 0.01, def: () => R.fillPerSec },
    { key: 'drainPerSec', label: 'Drain per second', min: 0.02, max: 0.6, step: 0.01, def: () => R.drainPerSec },
  ];
  const overrides: Dict<number> = {};
  const outs: Dict<HTMLOutputElement> = {};
  const inputs: Dict<HTMLInputElement> = {};

  const refresh = () => sliders.forEach((s) => {
    const v = overrides[s.key] ?? s.def();
    inputs[s.key].value = String(v);
    outs[s.key].textContent = Number(v).toFixed(2);
  });

  const fishSel = h('select', { onchange: (e: On<HTMLSelectElement>) => { state.fishId = e.target.value; delete overrides.barSize; delete overrides.fishSpeed; refresh(); } },
    fish.map((f) => h('option', { value: f.id }, `${f.name} (${tierLabel(f)})`)));

  const rowOf = (label: string, input: HTMLElement, out: HTMLElement) => h('label', { class: 'lab-row' }, h('span', {}, label), input, out);
  const ctl = h('input', { type: 'range', min: 0, max: 60, step: 1, value: 0, oninput: (e: On<HTMLInputElement>) => { state.control = +e.target.value; setText(ctlOut, state.control); } });
  const ctlOut = h('output', {}, '0');
  const hst = h('input', { type: 'range', min: 0, max: 40, step: 1, value: 0, oninput: (e: On<HTMLInputElement>) => { state.haste = +e.target.value; setText(hstOut, `${state.haste}%`); } });
  const hstOut = h('output', {}, '0%');

  const rows = sliders.map((s) => {
    const input = h('input', { type: 'range', min: s.min, max: s.max, step: s.step, oninput: (e: On<HTMLInputElement>) => { overrides[s.key] = +e.target.value; outs[s.key].textContent = (+e.target.value).toFixed(2); } });
    const out = h('output', {}, '');
    inputs[s.key] = input; outs[s.key] = out;
    return rowOf(s.label, input, out);
  });

  const result = h('p', { class: 'muted center' }, 'Pick a fish, set the sliders, then press Start.');
  const veil = h('div', { class: 'veil', onclick: close });
  function close() {
    const p = panel as HTMLDivElement, v = veil;
    panel = null; offResult(); bus.emit('menu', false);
    p.classList.add('out'); v.classList.add('out');
    setTimeout(() => { p.remove(); v.remove(); }, 170);
  }

  const offResult = bus.on<boolean>('lab-result', (ok) => {
    if (!panel) return;
    panel.style.display = '';
    veil.style.display = '';
    setText(result, ok ? 'Last try: you caught it.' : 'Last try: it got away.');
    bus.emit('menu', true);
  });

  panel = h('div', { class: 'modal lab', role: 'dialog', 'aria-label': 'Reel lab' },
    h('div', { class: 'menu-head' }, h('h2', {}, 'Reel lab'), h('button', { class: 'btn ghost small round', onclick: close, 'aria-label': 'Close' }, icon('close', 18))),
    h('p', { class: 'muted' }, 'Practice the reel with custom numbers. Nothing here is saved. Hold the mouse, touch or Space to lift the bar.'),
    h('label', { class: 'lab-row' }, h('span', {}, 'Fish'), fishSel),
    rowOf('Rod control', ctl, ctlOut),
    rowOf('Rod haste', hst, hstOut),
    ...rows,
    h('div', { class: 'row between' },
      h('button', { class: 'btn ghost small', onclick: () => { Object.keys(overrides).forEach((k) => delete overrides[k]); refresh(); } }, 'Reset sliders'),
      h('button', { class: 'btn', onclick: start }, 'Start reel')),
    result);
  (document.getElementById('ui') as HTMLElement).append(veil, panel);
  bus.emit('menu', true);
  refresh();

  function start() {
    panel!.style.display = 'none';
    veil.style.display = 'none';
    bus.emit('menu', false);
    bus.emit('lab-start', { fishId: state.fishId, stats: { control: state.control, haste: state.haste }, overrides: { ...overrides } });
  }
}
