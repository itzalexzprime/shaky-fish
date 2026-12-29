// One fisherman per place, each with four quests. Finishing a quest unlocks a lore page.
//   type: catch (n fish, optionally in one place) | catchFish (a species) | sell (total D) | level
//   reward: { money, bait: {id: count}, title }
import type { Dict, Reward } from '../../shared/types.ts';

export interface Npc { id: string; name: string; loc: string; color: string; hat: string; greeting: string }
export interface Quest { id: string; npc: string; name: string; text: string; type: string; n?: number; loc?: string; fishId?: string; reward: Reward & { rod?: string }; lore?: string }
export interface Lore { id: string; title: string; text: string }
export const npcs: Npc[] = [
  { id: 'barnaby', name: 'Old Barnaby', loc: 'shore', color: '#c8553d', hat: '#6b4a36',
    greeting: 'Sit down, sit down. The fish will wait. They always do.' },
  { id: 'greta', name: 'Greta Icefoot', loc: 'frost', color: '#4f9fd0', hat: '#2e5f7e',
    greeting: 'Cold enough for you? Good. Cold fish are honest fish.' },
  { id: 'mags', name: 'Mags Marsh', loc: 'murk', color: '#5f9a3e', hat: '#3d3226',
    greeting: 'Mind the moss, dear. It has opinions about visitors.' },
  { id: 'iris', name: 'Iris', loc: 'rainbow', color: '#d8579a', hat: '#6a4fa0',
    greeting: 'Welcome to the top. Please admire the view, then the fish, in that order.' },
  { id: 'brine', name: 'Captain Brine', loc: 'palace', color: '#2a8aa8', hat: '#1a2a3a',
    greeting: 'Three jobs and the submarine is yours. Do not scratch the paint.' },
  { id: 'hermes', name: 'Hermes', loc: 'olymp', color: '#e0b43c', hat: '#6a7aa8',
    greeting: 'Quick, quick. The gods are watching and they hate waiting almost as much as I do.' },
];

export const quests: Quest[] = [
  { id: 'b1', npc: 'barnaby', name: 'First tugs', text: 'Catch 10 fish anywhere.', type: 'catch', n: 10, reward: { money: 200, bait: { worm: 3 } }, lore: 'lore1' },
  { id: 'b2', npc: 'barnaby', name: 'A proper cod', text: 'Catch a Cod.', type: 'catchFish', fishId: 'cod', reward: { money: 400, title: 'Cod Wrangler' }, lore: 'lore2' },
  { id: 'b3', npc: 'barnaby', name: 'Market day', text: 'Sell fish for 3,000 D in total.', type: 'sell', n: 3000, reward: { money: 600, bait: { shiny: 2 } }, lore: 'lore3' },
  { id: 'b4', npc: 'barnaby', name: 'Getting somewhere', text: 'Reach level 12.', type: 'level', n: 12, reward: { money: 1500, title: 'Pier Regular' }, lore: 'lore4' },
  // v4.2: needs the world server. A friend you invited counts once they reach level 25 and have played for about an hour.
  { id: 'b5', npc: 'barnaby', name: 'Bring a friend', text: 'Invite a friend who reaches level 25 and plays for about an hour. Your link is behind the Friends button.', type: 'invite', n: 1, reward: { money: 10000, bait: { shiny: 3 } } },

  { id: 'g1', npc: 'greta', name: 'Cold hands', text: 'Catch 15 fish in Frostmere Lake.', type: 'catch', n: 15, loc: 'frost', reward: { money: 500, bait: { worm: 4 } }, lore: 'lore5' },
  { id: 'g2', npc: 'greta', name: 'Frostfin hunt', text: 'Catch a Frostfin Cod. It only comes in winter.', type: 'catchFish', fishId: 'frostfincod', reward: { money: 1000, title: 'Ice Hunter' }, lore: 'lore6' },
  { id: 'g3', npc: 'greta', name: 'Winter stock', text: 'Sell fish for 15,000 D in total.', type: 'sell', n: 15000, reward: { money: 2000, bait: { shiny: 3 } }, lore: 'lore7' },
  { id: 'g4', npc: 'greta', name: 'Deep chill', text: 'Reach level 35.', type: 'level', n: 35, reward: { money: 5000, title: 'Frostbitten' }, lore: 'lore8' },

  { id: 'm1', npc: 'mags', name: 'Wet boots', text: 'Catch 15 fish in Murkwater Swamp.', type: 'catch', n: 15, loc: 'murk', reward: { money: 500, bait: { worm: 4 } }, lore: 'lore9' },
  { id: 'm2', npc: 'mags', name: 'Gar for dinner', text: 'Catch a Gator Gar.', type: 'catchFish', fishId: 'gatorgar', reward: { money: 1200, title: 'Gar Tamer' }, lore: 'lore10' },
  { id: 'm3', npc: 'mags', name: 'Bog trade', text: 'Sell fish for 40,000 D in total.', type: 'sell', n: 40000, reward: { money: 5000, bait: { golden: 1 } }, lore: 'lore11' },
  { id: 'm4', npc: 'mags', name: 'Swamp veteran', text: 'Reach level 60.', type: 'level', n: 60, reward: { money: 20000, title: 'Bog Boss' }, lore: 'lore12' },
];

// v4a: Iris on the Rainbow Islands opens the way to Olymp; Hermes sets the Olymp errands.
quests.push(
  { id: 'i1', npc: 'iris', name: 'Above the weather', text: 'Catch 20 fish on the Rainbow Islands.', type: 'catch', n: 20, loc: 'rainbow', reward: { money: 2000000, bait: { shiny: 4 } }, lore: 'lore13' },
  { id: 'i2', npc: 'iris', name: 'The Koi King', text: 'Catch a Rainbow Koi King. It only holds court in rainbow weather.', type: 'catchFish', fishId: 'rainbowkoiking', reward: { money: 5000000, title: 'Rainbow Rider' }, lore: 'lore14' },
  { id: 'i3', npc: 'iris', name: "Messenger's trial", text: 'Sell fish for 5,000,000 D in total.', type: 'sell', n: 5000000, reward: { money: 8000000, bait: { golden: 3 } }, lore: 'lore15' },
  { id: 'i4', npc: 'iris', name: "The rainbow's end", text: 'Catch a Spectrum Ray. Iris will trade you her Prism Rod for it.', type: 'catchFish', fishId: 'spectrumray', reward: { money: 3000000, rod: 'prism', title: 'Prism Bearer' }, lore: 'lore16' },
  { id: 'h1', npc: 'hermes', name: 'First errand', text: 'Catch 40 fish at Olymp Shore.', type: 'catch', n: 40, loc: 'olymp', reward: { money: 30000000, bait: { golden: 4 } }, lore: 'lore17' },
  { id: 'h2', npc: 'hermes', name: 'Thunder delivery', text: 'Catch a Thunder Sturgeon.', type: 'catchFish', fishId: 'thundersturgeon', reward: { money: 60000000, title: 'Thunder Courier' }, lore: 'lore18' },
);

// v4b: Captain Brine at the Sea Palace hands over the submarine after three jobs.
quests.push(
  { id: 's1', npc: 'brine', name: 'Palace manners', text: "Catch 30 fish at Poseidon's Sea Palace.", type: 'catch', n: 30, loc: 'palace', reward: { money: 200000000, bait: { golden: 5 } }, lore: 'lore19' },
  { id: 's2', npc: 'brine', name: 'The king’s marlin', text: 'Catch a Trident Marlin.', type: 'catchFish', fishId: 'tridentmarlin', reward: { money: 300000000, title: 'Palace Guest' }, lore: 'lore20' },
  { id: 's3', npc: 'brine', name: 'Paying for paint', text: 'Sell fish for 400,000,000 D in total. Brine will hand over the submarine.', type: 'sell', n: 400000000, reward: { money: 500000000, title: 'Submariner' }, lore: 'lore21' },
);
// The story: a Sea Titan sleeps under the ocean. Its heartbeat is why everything is shaky.
export const lore: Lore[] = [
  { id: 'lore1', title: 'The shake', text: 'Every fisher on Shaky Shore knows the shake. The water trembles and nobody can say why. Old Barnaby says it has always been like that, only stronger lately.' },
  { id: 'lore2', title: 'Barnaby\'s first cod', text: 'Barnaby caught his first cod the day the pier first shook. He swears the cod looked frightened. Not of him. Of something far below.' },
  { id: 'lore3', title: 'Prices go up', text: 'Rare fish are surfacing more often and nobody can explain it. The market pays well. Barnaby does not like the reason.' },
  { id: 'lore4', title: 'The heartbeat', text: 'Press an ear to the pier at midnight and you can hear it. Slow. Huge. A heartbeat. Barnaby calls it the Sea Titan, and says it is only asleep.' },
  { id: 'lore5', title: 'Frozen ripples', text: 'On Frostmere Lake the ripples freeze in place mid-shake. Greta says the cold lake remembers every tremor the Titan ever made.' },
  { id: 'lore6', title: 'Frostfin season', text: 'The Frostfin Cod swims up from deep water every winter, as if running from something. Greta thinks the cold gives them courage.' },
  { id: 'lore7', title: 'Old ice', text: 'Deep under the lake there is ice older than the pier. Greta chipped a piece free once. It was humming.' },
  { id: 'lore8', title: 'The first guardian', text: 'Long ago a fish learned to throw lightning to guard the lake. Greta calls it the Zeus Fish. It woke up, she says, when the Titan began to stir.' },
  { id: 'lore9', title: 'Murk and mist', text: 'The fog in Murkwater is not fog. Mags says it is the swamp breathing out in its sleep, and the Titan breathes in time with it.' },
  { id: 'lore10', title: 'Gar teeth', text: 'The Gator Gar has too many teeth for a swamp fish. Mags says it grew them for the day something bigger swims up the river.' },
  { id: 'lore11', title: 'The sunken things', text: 'Boots, hats, keys. Things that sink do not stop at the bottom here. Mags says they keep falling toward a great dark shape.' },
  { id: 'lore12', title: 'What wakes', text: 'The guardians are waking one by one. Zeus Fish. Phantom Ray. Others. Mags says when they are all awake the Sea Titan will open one eye. Until then, fish well and keep your line steady.' },
];

lore.push(
  { id: 'lore13', title: 'Over the clouds', text: 'Iris says the islands float on the Titan’s breath. Each time it exhales, the rainbow stairs appear for a little while, then fold away.' },
  { id: 'lore14', title: 'A court of koi', text: 'The Rainbow Koi King holds court only while the rainbow is up. Iris suspects it is the one who paints it.' },
  { id: 'lore15', title: 'What messengers carry', text: 'Iris carries messages between the old gods and the sea. Lately, she says, the messages are mostly complaints about the shaking.' },
  { id: 'lore16', title: 'The Prism Rod', text: 'Made from a piece of the first rainbow. It splits luck into colours, and sometimes the colours stick to the fish.' },
  { id: 'lore17', title: 'Olymp is listening', text: 'Hermes says Olymp has been quiet since the Titan stirred. Zeus, in particular, has stopped throwing lightning at nothing.' },
  { id: 'lore18', title: 'Thunder in a fish', text: 'Zeus left a piece of his thunder in the sturgeon so it would not go to waste. The sturgeon did not volunteer.' },
);

lore.push(
  { id: 'lore19', title: 'Palace rules', text: 'Brine says the palace has three rules: wipe your feet, bow to the sea king, and never point at the floor. The floor is where the dark starts.' },
  { id: 'lore20', title: 'The marlin’s message', text: 'The marlin carried a note from Poseidon: the Abyss is awake. The note did not say what was awake.' },
  { id: 'lore21', title: 'Down we go', text: 'The submarine is small, loud and very yellow. Brine says it was built to find where the Sea Titan’s heartbeat comes from.' },
);

export const questById: Dict<Quest> = Object.fromEntries(quests.map((q) => [q.id, q]));
export const loreById: Dict<Lore> = Object.fromEntries(lore.map((l) => [l.id, l]));
