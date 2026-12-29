// node --test tools/test/names.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateName, nameSkeleton } from '../../shared/names.ts';
const ok = (n) => validateName(n).ok;

test('Russian and English names are both fine', () => {
  for (const n of ['Mira', 'Саша', 'Ёжик', 'Рыбак 77', 'DJ Саша', 'Пётр-Рыбак', 'Наблюдатель', 'Хулиган', 'Ортопед', 'Учебник', 'Команда', 'Мандарин', 'Spicy', 'Peacock', 'Shuya', 'Сукцессия', 'Застрахуй'.slice(0, 7), 'Хлеб', 'Небо', 'Колебание', 'Потребитель', 'Скипидар', 'Рубляха'.slice(0, 5)]) assert.ok(ok(n), `${n}: ${validateName(n).reason}`);
});
test('Russian swear words are refused, also with digits, gaps, ё and Latin letters', () => {
  for (const n of ['хуй', 'Хуйло', 'п и з д а', 'П_и_зд_ец', 'сука', 'Злая сука', 'долбоёб', 'уёбок', 'пид0р', 'Ебанат', 'заебал', 'xyй'.replace('xy', 'ху'), 'blyat', 'Suka', 'pizdec', 'fuck']) assert.equal(ok(n), false, n);
});
test('nobody can pass as the owner or the staff in either alphabet', () => {
  for (const n of ['Admin', 'Админ', 'админ 1', 'Модератор', 'Владелец', 'Поддержка', 'Itz', 'Итз', '1tz', 'Разработчик']) assert.equal(ok(n), false, n);
});
test('one word cannot mix the two alphabets', () => {
  assert.equal(ok('Cаша'), false); // Latin C
  assert.equal(ok('Мirа'), false);
});
test('names that look the same share a skeleton', () => {
  assert.equal(nameSkeleton('Рома'), nameSkeleton('Poma'));
  assert.equal(nameSkeleton('ТОР'), nameSkeleton('top'));
  assert.notEqual(nameSkeleton('Саша'), nameSkeleton('Маша'));
});
test('junk is refused', () => { for (const n of ['', 'ab', 'a'.repeat(17), '<b>x</b>', '名前名前', '-ab', null, 5]) assert.equal(ok(n), false); });
