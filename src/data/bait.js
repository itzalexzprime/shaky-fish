// Bait is used up one per cast while it is selected. lure/luck add to your rod for that cast.
export const baits = [
  { id: 'worm', name: 'Worm', lure: 20, luck: 0, desc: 'Wiggly. Bites come sooner.' },
  { id: 'shiny', name: 'Shiny Lure', lure: 0, luck: 40, desc: 'Fish like shiny things. So do you.' },
  { id: 'golden', name: 'Golden Bait', lure: 10, luck: 120, desc: 'Very fancy. Very rare. Very worth it.' },
];

export const baitById = Object.fromEntries(baits.map((b) => [b.id, b]));
