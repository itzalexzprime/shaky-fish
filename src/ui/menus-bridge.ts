// Lets the world screens open menu tabs without importing menus.ts (which imports them), avoiding a loop.
import type { Save } from '../../shared/types.ts';
// What a tab gets to steer the menu it is drawn in.
export interface MenuCtx { close(): void; rerender(reset?: boolean): void; refresh(): void }
export type TabView = (state: Save, ctx: MenuCtx) => HTMLElement;
let opener: (tab: string | null) => void = () => {};
export const setMenuOpener = (fn: (tab: string | null) => void) => { opener = fn; };
export const openMenu = (tab: string | null) => opener(tab);
