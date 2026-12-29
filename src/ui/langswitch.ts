import { h, raw } from './dom.ts';
import { icon } from './svg.ts';
import { getLang, setLang, onLang } from '../systems/lang.ts';

// Two flags with each language's own name. Used in Settings and on the name screen.
const LANGS = [['en', 'English'], ['ru', 'Русский']] as [string, string][];
export function langSwitch() {
  const buttons = LANGS.map(([id, name]) => h('button', { class: 'chip-btn lang-btn', 'data-lang': id, lang: id, onclick: () => setLang(id) }, icon(`flag_${id}`, 32), raw(name)));
  const paint = () => buttons.forEach((b) => { const on = b.dataset.lang === getLang(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  paint();
  const el = h('div', { class: 'lang-switch', role: 'group', 'aria-label': 'Language' }, buttons);
  const off: () => unknown = onLang(() => (el.isConnected ? paint() : off()));
  return el;
}
