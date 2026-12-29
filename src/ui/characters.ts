import { h } from './dom.ts';
import { registerWorldView } from './tabs-world.ts';
import { artUrl } from '../art/raster.ts';
import { characters, characterById } from '../data/characters.ts';
import { store } from '../systems/store.ts';
import { audio } from '../systems/audio.ts';
import type { Save } from '../../shared/types.ts';

export const characterOf = (state: Save) => characterById[state.cosmetics.character as string] ?? characters[0];
export const characterImg = (id: string, cls = '') => h('img', { class: `px-img ${cls}`, src: artUrl[`c_${id}`], alt: '' });

function charactersView(state: Save) {
  const now = characterOf(state);
  return h('div', {},
    h('div', { class: 'char-grid', role: 'group', 'aria-label': 'Characters' }, characters.map((c) => h('button', { class: `char ${c.id === now.id ? 'on' : ''}`, 'aria-pressed': c.id === now.id ? 'true' : 'false',
      onclick: () => { store.set({ cosmetics: { ...store.get().cosmetics, character: c.id } }); audio.play('click'); } },
    h('span', { class: 'char-pic' }, characterImg(c.id)), h('strong', {}, c.name)))),
    h('h3', { class: 'section' }, now.name), h('p', { class: 'muted' }, now.text));
}
registerWorldView('characters', 'Characters', charactersView, { offline: true });
