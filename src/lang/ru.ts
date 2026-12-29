import fish from './ru-fish.ts';
import things from './ru-things.ts';
import quests from './ru-quests.ts';
import titles from './ru-titles.ts';
import screens from './ru-screens.ts';
import more from './ru-more.ts';

export const ru: Record<string, string> = { ...more, ...screens, ...titles, ...quests, ...things, ...fish };
