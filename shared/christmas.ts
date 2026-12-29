// The Christmas Event. Every number about it lives here; the game, the Worker and the admin panel all read this file.
// There are no fixed dates: the event starts when Itz presses Start in the panel.
const HOUR = 3600000;
const DAY = 24 * HOUR;

export const XMAS = {
  eventId: 'christmas',
  name: 'Christmas Event',
  durationPresetDays: [7, 15, 30],
  defaultDays: 15,
  maxDays: 60, // a run can never be longer than this, extensions included
  extendDays: [1, 3],
  skipMs: DAY, // "Skip to next door" (testing only) moves the event clock by this much
  startText: 'Christmas Event has started!',

  xpMult: 1.5, // on every XP gain (catches and their first-catch bonus, quests, achievements); stacks with other multipliers
  snowWeightMult: 3, // the Snow weight in the weather table is multiplied by this...
  maxSnowShare: 0.6, // ...but Snow never gets a bigger share of the weather than this

  // used by the Advent calendar
  doorCount: 15,
  doorEveryMs: DAY,
  claimGraceMs: 2 * DAY, // unlocked doors stay claimable this long after the event ends
};

export const DAY_MS = DAY;

// Days from a panel request: a whole number inside the limits, or null.
export const cleanDays = (d: unknown, max = XMAS.maxDays): number | null => (Number.isInteger(d) && (d as number) >= 1 && (d as number) <= max ? d as number : null);
