// What a mutated fish is called: the adjective follows the gender of the fish ("Золотой окунь", "Золотая треска").
export const MUTATIONS: Record<'Golden' | 'Greedy' | 'Shaky' | 'Electric' | 'Ghost' | 'Prismatic' | 'Cosmic' | 'Shocked' | 'Cursed' | 'Flamy' | 'NULL' | 'Unlucky' | 'Small' | 'Agonoic', string[]> = {
  Golden: ['Золотой', 'Золотая'], Greedy: ['Жадный', 'Жадная'], Shaky: ['Трясучий', 'Трясучая'], Electric: ['Электрический', 'Электрическая'], Ghost: ['Призрачный', 'Призрачная'], Prismatic: ['Призматический', 'Призматическая'],
  Cosmic: ['Космический', 'Космическая'], Shocked: ['Ударенный током', 'Ударенная током'], Cursed: ['Проклятый', 'Проклятая'], Flamy: ['Огненный', 'Огненная'], NULL: ['Нулевой', 'Нулевая'], Unlucky: ['Невезучий', 'Невезучая'], Small: ['Мелкий', 'Мелкая'], Agonoic: ['Агоноидный', 'Агоноидная'],
};
// Feminine fish whose first noun does not end in -а or -я, and masculine ones that do.
const FEMININE = /(форель|фугу|саша|маша)/i;
const HE = /^(нуль|король|марлин|карп|скат|угорь|кит|сом|краб|змей|левиафан|кои|удильщик|панцирник|тунец|осётр|малёк)/i;
export function isFeminine(name: string) {
  if (HE.test(name)) return false;
  if (FEMININE.test(name)) return true;
  return /[ая]$/.test(name.split(/[ -]/)[0]) || /[ая]я$/.test(name.split(' ')[0]);
}
