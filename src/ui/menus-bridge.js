// Lets the world screens open menu tabs without importing menus.js (which imports them), avoiding a loop.
let opener = () => {};
export const setMenuOpener = (fn) => { opener = fn; };
export const openMenu = (tab) => opener(tab);
