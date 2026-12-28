// The characters a player can be. All free. The pictures are src/art/px/c_<art>.png.
export const characters = [
  { id: 'base', name: 'Nico', text: 'Headphones on, phone on silent, fish on the line.' },
  { id: 'frost', name: 'Frosty', text: 'Wears ski goggles in July. Has never skied.' },
  { id: 'pirate', name: 'Cap', text: 'Lost the ship in a card game. Kept the hat.' },
  { id: 'mage', name: 'Merle', text: 'Turned three princes into frogs by accident.' },
  { id: 'diver', name: 'Tank', text: 'Could just swim down and grab one. Refuses.' },
  { id: 'street', name: 'Ghost', text: 'Nobody has seen the face. The fish are not telling.' },
];
export const characterById = Object.fromEntries(characters.map((c) => [c.id, c]));
