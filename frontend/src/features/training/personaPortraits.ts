/** Photo portraits for Role play scenario buyers. Catalog names keep their own face. */

export type PersonaPortraitGender = 'female' | 'male';

const PERSONA_PORTRAITS: ReadonlyArray<{ slug: string; gender: PersonaPortraitGender }> = [
  { slug: 'jane-bowen', gender: 'female' },
  { slug: 'aaron-smith', gender: 'male' },
  { slug: 'nicole-lieber', gender: 'female' },
  { slug: 'belinda-secas', gender: 'female' },
  { slug: 'marcus-chen', gender: 'male' },
  { slug: 'priya-shah', gender: 'female' },
  { slug: 'daniel-okonkwo', gender: 'male' },
  { slug: 'elena-vasquez', gender: 'female' },
  { slug: 'chris-patel', gender: 'male' },
  { slug: 'amelia-brooks', gender: 'female' },
  { slug: 'jonah-reid', gender: 'male' },
  { slug: 'sofia-alvarez', gender: 'female' },
  { slug: 'owen-gallagher', gender: 'male' },
  { slug: 'hannah-kim', gender: 'female' },
  { slug: 'leo-martins', gender: 'male' },
  { slug: 'maya-thompson', gender: 'female' },
  { slug: 'ibrahim-hassan', gender: 'male' },
  { slug: 'grace-nwosu', gender: 'female' },
  { slug: 'patrick-boyle', gender: 'male' },
  { slug: 'rita-moreno', gender: 'female' },
  { slug: 'samir-kapoor', gender: 'male' },
  { slug: 'chloe-bennett', gender: 'female' },
  { slug: 'victor-lang', gender: 'male' },
  { slug: 'naomi-clarke', gender: 'female' },
  { slug: 'andre-dupont', gender: 'male' },
  { slug: 'leah-fischer', gender: 'female' },
  { slug: 'tomasz-nowak', gender: 'male' },
  { slug: 'yuki-tanaka', gender: 'female' },
  { slug: 'carlos-mendes', gender: 'male' },
  { slug: 'erin-walsh', gender: 'female' },
  { slug: 'noah-feldman', gender: 'male' },
  { slug: 'aisha-rahman', gender: 'female' },
  { slug: 'ben-carter', gender: 'male' },
  { slug: 'lila-ortiz', gender: 'female' },
  { slug: 'henry-walsh', gender: 'male' },
  { slug: 'mei-lin', gender: 'female' },
];

const PORTRAIT_BY_SLUG = new Map(PERSONA_PORTRAITS.map((row) => [row.slug, row]));

const FEMALE_FIRST_NAMES = new Set([
  'aisha', 'alexandra', 'amelia', 'amy', 'angela', 'anna', 'belinda', 'chloe', 'claire',
  'daniela', 'elena', 'eleanor', 'erin', 'grace', 'hannah', 'jane', 'jennifer', 'jessica',
  'laura', 'leah', 'lila', 'linda', 'maria', 'mary', 'maya', 'mei', 'naomi', 'nicole',
  'olivia', 'priya', 'rita', 'samira', 'sarah', 'sofia', 'sophia', 'sylvia', 'tanya', 'yuki',
]);

const MALE_FIRST_NAMES = new Set([
  'aaron', 'andre', 'ben', 'carlos', 'chris', 'daniel', 'david', 'diego', 'greg', 'henry',
  'ibrahim', 'james', 'john', 'jonah', 'kevin', 'leo', 'luis', 'marcus', 'michael', 'noah',
  'omar', 'owen', 'patrick', 'raj', 'robert', 'samir', 'thomas', 'tomasz', 'victor', 'walter',
]);

function inferGender(name: string, gender?: string | null): PersonaPortraitGender | null {
  if (gender === 'female' || gender === 'male') return gender;
  const first = name.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (FEMALE_FIRST_NAMES.has(first)) return 'female';
  if (MALE_FIRST_NAMES.has(first)) return 'male';
  return null;
}

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join('-');
}

function hashName(name: string): number {
  let hash = 0;
  for (const ch of name) hash = (hash + ch.charCodeAt(0)) % 10_000;
  return hash;
}

export function personaPortraitSrc(name: string, gender?: string | null): string {
  const slug = slugify(name);
  const known = slug ? PORTRAIT_BY_SLUG.get(slug) : undefined;
  const resolvedGender = inferGender(name, gender);
  if (known && (!resolvedGender || known.gender === resolvedGender)) {
    return `/personas/${known.slug}.jpg`;
  }
  const pool = resolvedGender
    ? PERSONA_PORTRAITS.filter((row) => row.gender === resolvedGender)
    : PERSONA_PORTRAITS;
  if (!pool.length || !name.trim()) return '';
  return `/personas/${pool[hashName(name.trim().toLowerCase()) % pool.length].slug}.jpg`;
}
