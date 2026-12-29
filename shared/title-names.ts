// What each title is called on the screen. The key is how saves and the server have always stored it, so nobody loses one when a name changes.
const NAMES: Record<string, string> = {
  Newcomer: 'Held the Rod Backwards', Collector: 'Fish Need Names Too', Naturalist: 'Talks to Trout', Ichthyologist: 'Has a Fish Spreadsheet', 'Myth Hunter': 'Told You It Was Real',
  'Legend Seeker': 'Nobody Believed the Photo', 'Lucky Strike': 'That One Looks Wrong', Stormtamer: 'Unplugged a God', 'Triple Threat': 'Three Things Wrong With It', 'Agonoic Survivor': 'Please Do Not Lick It',
  Starfisher: 'Caught a Bit of Space', 'Colossal Catcher': 'Needs a Bigger Bucket', 'Big Fish': 'It Was THIS Big', Regular: 'Has a Usual Spot', Veteran: 'A Thousand Wet Handshakes',
  Wanderer: 'Lost, but Confident', Skipper: 'Mostly Floats', 'Treasure Hunter': 'X Was a Typo', 'Trash Collector': 'Owns Nine Left Boots', 'Friend of the Lake': 'Lake Has My Number',
  Deckhand: 'Slept Through Midnight', 'Veteran Angler': 'Smells Like Work', 'Shaky Master': 'Shakes on Purpose', 'Lake Legend': 'Older Than the Pier',
  'Cod Wrangler': 'Yelled at a Cod', 'Pier Regular': 'Paid Rent in Perch', 'Ice Hunter': 'Lost a Glove Out There', Frostbitten: 'Nine Working Toes', 'Gar Tamer': 'Counted Its Teeth', 'Bog Boss': 'Never Dry Again',
  'Rainbow Rider': 'Took the Stairs', 'Prism Bearer': 'Shiny and Unbearable', 'Thunder Courier': 'Signed for the Lightning', 'Palace Guest': 'Touched the Vases', Submariner: 'Opened the Window Once',
  'Titan Fighter': 'Poked It First', 'Titan Breaker': 'Broke a Titan, Sorry', 'Titan Slayer': 'It Had a Family', 'Weekly Champion': 'Insufferable Until Saturday', 'Weekly Silver': 'Robbed, Honestly', 'Weekly Bronze': 'Still on the Podium',
  Snowflake: 'Melts Under Pressure', 'Jingle Fisher': 'Scares Fish With Bells', 'Frozen Angler': 'Stuck to the Bench', "Santa's Favorite": 'Bribed Santa', 2026: 'Woke Up in 2026',
};
export const titleName = (t: string): string => NAMES[t] ?? t;
