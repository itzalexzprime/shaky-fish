import { h } from './dom.ts';
import { registerWorldView } from './tabs-world.ts';
import { artUrl } from '../art/raster.ts';
import { characters, characterById } from '../data/characters.ts';
import { store } from '../systems/store.ts';
import { audio } from '../systems/audio.ts';

export const characterOf = (state) => characterById[state.cosmetics.character] ?? characters[0];
export const characterImg = (id, cls = '') => h('img', { class: `px-img ${cls}`, src: artUrl[`c_${id}`], alt: '' });

function charactersView(state) {
  const now = characterOf(state);
  return h('div', {},
    h('div', { class: 'char-grid', role: 'group', 'aria-label': 'Characters' }, characters.map((c) => h('button', { class: `char ${c.id === now.id ? 'on' : ''}`, 'aria-pressed': c.id === now.id ? 'true' : 'false',
      onclick: () => { store.set({ cosmetics: { ...store.get().cosmetics, character: c.id } }); audio.play('click'); } },
    h('span', { class: 'char-pic' }, characterImg(c.id)), h('strong', {}, c.name)))),
    h('h3', { class: 'section' }, now.name), h('p', { class: 'muted' }, now.text));
}
registerWorldView('characters', 'Characters', charactersView, { offline: true });
