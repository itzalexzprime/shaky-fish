import { sha256 } from './sha256.ts';
// Player identity helpers. There are no accounts: a random secret key lives in the browser, and the
// shareable public ID ("friend code") is a hash of it, so sharing the code never shares the key.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; // base32

export const KEY_RE = /^[a-f0-9]{32,64}$/;
export const CODE_RE = /^[A-Z2-7]{12}$/;

export function randomKey() {
  const bytes = new Uint8Array(24);
  (globalThis as unknown as { crypto: Crypto }).crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function base32(bytes: Uint8Array, length: number) {
  let bits = 0, value = 0, out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && out.length < length) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    if (out.length >= length) break;
  }
  return out;
}

// publicId (12 characters) from the secret key.
export async function publicIdFromKey(key: string) {
  const data = new TextEncoder().encode(`shaky-fish:${key}`);
  // Browsers only offer crypto.subtle on https and localhost. Elsewhere (a phone testing over Wi-Fi) the bundled
  // SHA-256 gives the same bytes, so the id does not change.
  const hash = (globalThis as unknown as { crypto: Crypto }).crypto.subtle
    ? new Uint8Array(await (globalThis as unknown as { crypto: Crypto }).crypto.subtle.digest('SHA-256', data))
    : Uint8Array.from(sha256(`shaky-fish:${key}`).match(/../g) as RegExpMatchArray, (h) => parseInt(h, 16)); // 64 hex characters always match
  return base32(hash, 12);
}

export const formatCode = (id: string) => `${id.slice(0, 4)}-${id.slice(4, 8)}-${id.slice(8, 12)}`;

// Accepts "abcd-efgh-jklm", spaces, any case. Returns the clean 12 characters or null.
export function parseCode(input: unknown): string | null {
  const clean = String(input ?? '').toUpperCase().replace(/[\s-]/g, '');
  return CODE_RE.test(clean) ? clean : null;
}

// ---- display names ----
export const NAME_MIN = 3;
export const NAME_MAX = 16;
const LETTER = 'A-Za-z0-9А-Яа-яЁё';
const NAME_RE = new RegExp(`^[${LETTER}](?:[${LETTER} _-]*[${LETTER}])?$`);
// What a name search may contain.
export const SEARCH_RE = new RegExp(`^[${LETTER} _-]{2,16}$`);
const MIXED_RE = /(?=[^\s_-]*[A-Za-z])[^\s_-]*[А-Яа-яЁё]/; // one word in two alphabets: "Сhris" with a Russian С

// Very basic filter, a speed bump and not a guarantee. Strong words are blocked anywhere in a name. Short words that sit
// inside innocent ones (Spicy, Grape, Peacock, Dickens) are only blocked as a whole word, so those names stay allowed.
const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'pussy', 'whore', 'nazi', 'hitler', 'asshole', 'retard', 'porn', 'penis', 'vagina'];
const BLOCKED_WORDS = new Set(['dick', 'dicks', 'dickhead', 'cock', 'cocks', 'cockhead', 'rape', 'raped', 'rapist', 'spic', 'spics', 'kike', 'kikes', 'twat', 'twats', 'slut', 'sluts', 'bastard', 'bastards']);
const SWAPS: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };
// Names that would pass as the admin or staff. Compared after swapping lookalikes (a capital I and a small l look the same).
// The same for Russian. The stems are long enough to stay out of ordinary words (наблюдатель, хулиган, ортопед).
const BLOCKED_RU = ['хуй', 'хуе', 'хуя', 'хую', 'пизд', 'пезд', 'еблан', 'уебищ', 'долбое', 'бляд', 'блят', 'мудак', 'мудил', 'мудозвон', 'гандон', 'гондон', 'пидор', 'пидр', 'залуп', 'шлюх', 'сучар', 'минет', 'дроч', 'говн', 'гитлер', 'нацист', 'фашист', 'порно', 'изнасил', 'педофил'];
const RUDE_ROOT_RU = /(?:^|[^и]|[^к]и|[^с]ки)пидар|^(?:за|вы|на|по|отъ?|у|при|про|пере|разъ?|съ|до|не)?еб(?:ат|ан|ал|ну|уч|ыр|ок|и|л[оаи])/; // only at the start of a word or after a prefix: колебание and хлебало are fine
const BLOCKED_WORDS_RU = new Set(['сука', 'суки', 'суку', 'сучка', 'бля', 'хер', 'хрен', 'жопа', 'жопы', 'член', 'манда', 'педик', 'педики', 'нигер', 'ниггер', 'негр', 'хач', 'хачи', 'чурка', 'жид', 'жиды', 'хохол', 'хохлы', 'кацап', 'ебу', 'еби', 'трах', 'секс']);
// Russian swear words spelled with Latin letters
const BLOCKED_TRANSLIT = ['pizd', 'blyat', 'blyad', 'bliat', 'pidor', 'pidar', 'mudak', 'zalup', 'gandon', 'dolboeb', 'dolboyob', 'ebanat'];
const BLOCKED_WORDS_TRANSLIT = new Set(['suka', 'suki', 'cyka', 'huy', 'hui', 'khuy', 'xuy', 'xui', 'hueta', 'ebat', 'eblan', 'uebok']);
const RESERVED_RU = ['итз', 'админ', 'администратор', 'модератор', 'модер', 'владелец', 'хозяин', 'поддержка', 'система', 'сервер', 'разработчик', 'разраб', 'официальный', 'шейкифиш', 'шакифиш'];
const RESERVED = ['itz', 'admin', 'administrator', 'moderator', 'mod', 'staff', 'owner', 'support', 'system', 'server', 'shakyfish', 'developer', 'dev', 'official'];

export function normalizeForFilter(name: unknown) {
  return String(name).toLowerCase().split('').map((c) => SWAPS[c] ?? c).join('').replace(/[^a-z]/g, '');
}

// Letters that look the same in both alphabets, and digits that stand for Russian letters.
const TO_LATIN: Record<string, string> = { а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x' };
const TO_RUSSIAN: Record<string, string> = { a: 'а', b: 'в', c: 'с', e: 'е', h: 'н', k: 'к', m: 'м', o: 'о', p: 'р', t: 'т', x: 'х', y: 'у', ё: 'е', 0: 'о', 3: 'з', 4: 'ч', 6: 'б' };
const russian = (name: string) => String(name).toLowerCase().split('').map((c) => TO_RUSSIAN[c] ?? c).join('').replace(/[^а-я]/g, '');
// Two names with the same skeleton look the same on the screen, so only one of them can be taken.
export const nameSkeleton = (name: unknown) => String(name).toLowerCase().split('').map((c) => TO_LATIN[c] ?? c).join('');

const lookalike = (name: string) => normalizeForFilter(name).replace(/l/g, 'i');
const isReserved = (name: string) => {
  const latin = lookalike(nameSkeleton(name)), ru = russian(name);
  return RESERVED.includes(latin) || /^(admin|moderator)/.test(latin) || RESERVED_RU.includes(ru) || /^(админ|модератор)/.test(ru);
};
const isRude = (name: string) => {
  const words = name.split(/[\s_-]+/);
  const flat = normalizeForFilter(name), flatRu = russian(name);
  return [...BLOCKED, ...BLOCKED_TRANSLIT].some((w) => flat.includes(w)) || BLOCKED_RU.some((w) => flatRu.includes(w))
    || words.map(normalizeForFilter).some((w) => BLOCKED_WORDS.has(w) || BLOCKED_WORDS_TRANSLIT.has(w)) || [flatRu, ...words.map(russian)].some((w) => BLOCKED_WORDS_RU.has(w) || RUDE_ROOT_RU.test(w));
};

export function validateName(raw: unknown): { ok: false; reason: string } | { ok: true; name: string } {
  const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (name.length < NAME_MIN) return { ok: false, reason: `Use at least ${NAME_MIN} characters` };
  if (name.length > NAME_MAX) return { ok: false, reason: `Use at most ${NAME_MAX} characters` };
  if (!NAME_RE.test(name)) return { ok: false, reason: 'Use letters, numbers, spaces, dashes and underscores' };
  if (MIXED_RE.test(name)) return { ok: false, reason: 'Do not mix Russian and English letters in one word' };
  if (isRude(name)) return { ok: false, reason: 'Please choose a different name' };
  if (isReserved(name)) return { ok: false, reason: 'That name is reserved' };
  return { ok: true, name };
}
