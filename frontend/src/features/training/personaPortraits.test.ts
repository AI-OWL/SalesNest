import assert from 'node:assert/strict';
import { personaPortraitSrc } from './personaPortraits';

assert.equal(personaPortraitSrc('Jane Bowen'), '/personas/jane-bowen.jpg');
assert.equal(personaPortraitSrc('Marcus Chen', 'male'), '/personas/marcus-chen.jpg');
assert.equal(personaPortraitSrc('Victoria Kane'), personaPortraitSrc('Victoria Kane'));
assert.match(personaPortraitSrc('Victoria Kane', 'female'), /^\/personas\/.+\.jpg$/);
assert.equal(personaPortraitSrc(''), '');

const femaleSlugs = new Set([
  'jane-bowen', 'nicole-lieber', 'belinda-secas', 'priya-shah', 'elena-vasquez',
  'amelia-brooks', 'sofia-alvarez', 'hannah-kim', 'maya-thompson', 'grace-nwosu',
  'rita-moreno', 'chloe-bennett', 'naomi-clarke', 'leah-fischer', 'yuki-tanaka',
  'erin-walsh', 'aisha-rahman', 'lila-ortiz', 'mei-lin',
]);
for (const name of ['Samira Okonkwo', 'Sofia Mendes', 'Elena Vasquez']) {
  const slug = personaPortraitSrc(name).replace('/personas/', '').replace('.jpg', '');
  assert.equal(femaleSlugs.has(slug), true, `${name} should get a female portrait, got ${slug}`);
}
