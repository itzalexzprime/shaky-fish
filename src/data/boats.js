// Boats take you to each place's far zone, where the rarer fish live.
//   travelSeconds: how long the trip takes. stormSafe: can stay out in a storm.
export const boats = [
  { id: 'rowboat', name: 'Rowboat', price: 5000, level: 20, travelSeconds: 3.2, stormSafe: false,
    text: 'Slow and wobbly. A storm sends you straight back to shore.', hull: 0x8a5a3c, trim: 0xc8553d },
  { id: 'runner', name: 'Stormrunner', price: 140000, level: 70, travelSeconds: 1.4, stormSafe: true,
    text: 'Fast and sturdy. Rides out storms without a fuss.', hull: 0x2e6577, trim: 0xf2b84b },
];

export const boatById = (id) => boats.find((b) => b.id === id) ?? null;
