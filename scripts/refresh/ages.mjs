/* Age ratings of films and series. The one a title has in the US (PG-13, TV-MA), as TMDB has it, else
   Metacritic or Rotten Tomatoes, whose pages are read for their scores anyway. One never rated there
   goes by the age other countries give it ("15+"), from what TMDB has of the rest of the world, and
   an anime none has rated by MyAnimeList's. */

/** The US ratings, films' (MPA) and television's. */
export const US = ['G', 'PG', 'PG-13', 'R', 'NC-17', 'TV-Y', 'TV-Y7', 'TV-G', 'TV-PG', 'TV-14', 'TV-MA'];
// What PG was called at first, and the note that a children's programme has fantasy violence.
const ALSO = { GP: 'PG', 'M/PG': 'PG', 'TV-Y7-FV': 'TV-Y7', PG13: 'PG-13', NC17: 'NC-17', TVMA: 'TV-MA', TV14: 'TV-14', TVPG: 'TV-PG', TVG: 'TV-G', TVY: 'TV-Y', TVY7: 'TV-Y7' };
export function usRating(label) {
  const l = String(label || '').trim().toUpperCase().replace(/\s+/g, '');
  return US.includes(l) ? l : ALSO[l] || null;
}

// Not a rating: never put to the board, exempt from it, or refused one.
const NONE = /^(|-|nr|ur|n\/a|e|exempt|unrated|not rated|not yet rated|tbc|tba|rc|refused|banned|rp|f|s)$/i;
const ALL = 'All ages', PG = 'PG';
/* The ratings that are words, by country. Those with a number in them ("12A", "MA 15+", "VM14", "M/16", "K-12") say it themselves. */
const WORDS = {
  GB: { U: ALL, UC: ALL, PG }, IE: { G: ALL, PG }, AU: { G: ALL, P: ALL, C: ALL, PG, M: '15+' }, NZ: { G: ALL, PG, M: '16+', R: '18+' },
  CA: { G: ALL, C: ALL, PG, A: '18+', R: '18+' }, 'CA-QC': { G: ALL }, IN: { U: ALL, UA: '12+', 'U/A': '12+', A: '18+' },
  DE: { FSK0: ALL }, NL: { AL: ALL }, BE: { AL: ALL, ALL, KT: ALL, 'KT/EA': ALL, KNT: '16+' }, FR: { U: ALL, TP: ALL }, LU: { EA: ALL },
  ES: { A: ALL, AI: ALL, APTA: ALL, TP: ALL, INFANTIL: ALL, X: '18+' }, IT: { T: ALL }, PT: { 'PÚBLICOS': ALL, P: '18+' }, GR: { K: ALL }, BR: { L: ALL, ELIVRE: ALL },
  SE: { BTL: ALL }, NO: { A: ALL }, DK: { A: ALL }, FI: { S: ALL, T: ALL }, IS: { L: ALL }, HU: { KN: ALL, X: '18+' }, CZ: { U: ALL }, SK: { U: ALL },
  BG: { A: ALL, B: ALL, X: '18+' }, RO: { AG: ALL }, LT: { V: ALL }, LV: { U: ALL }, EE: { PERE: ALL, L: ALL },
  JP: { G: ALL }, KR: { ALL, 'RESTRICTEDSCREENING': '18+' }, HK: { I: ALL, IIA: '12+', IIB: '15+', III: '18+' }, TW: { '普遍級': ALL, G: ALL, P: '6+', PG: '12+', R: '18+' },
  SG: { G: ALL, PG }, MY: { U: ALL }, PH: { G: ALL, PG, X: '18+', SPG: '16+' }, TH: { P: ALL, G: ALL }, ID: { SU: ALL }, ZA: { A: ALL, PG },
  MX: { AA: ALL, A: ALL, B: '12+', C: '18+', D: '18+' }, AR: { ATP: ALL, C: '18+' }, CL: { TE: ALL }, CO: { T: ALL }, PE: { APT: ALL }, TR: { 'GENELIZLEYICI': ALL, 'GENELIZLEYICIKITLESI': ALL },
};
/** What a country's rating says, as a title shows it: "All ages", "PG", "15+"; null for none, undefined for one not known here. */
export function ageIn(country, label) {
  const l = String(label ?? '').trim();
  const word = (WORDS[country] || {})[l.replace(/[İı]/g, 'I').toUpperCase().replace(/\s+/g, '')];
  if (word) return word;
  const n = l.match(/(?:^|\D)(\d{1,2})(?!\d)/);
  if (n) return Number(n[1]) > 21 ? undefined : Number(n[1]) < 4 ? ALL : `${Math.min(18, Number(n[1]))}+`;
  return NONE.test(l) ? null : undefined;
}
/** What MyAnimeList says ("R - 17+ (violence & profanity)"), the same way. */
export function malAge(label) {
  const l = String(label || '').trim();
  return /^G\b/.test(l) ? ALL : /^PG-13/.test(l) ? '13+' : /^PG\b/.test(l) ? PG : /^Rx/.test(l) ? '18+' : /^R\b/.test(l) ? '17+' : null;
}
// Boards that let nearly everything through for everyone: asked only when no other has rated a title.
const LENIENT = ['FR', 'DK', 'SE', 'NO', 'BE', 'IT', 'ES'];
const years = (age) => (age === ALL ? 0 : age === PG ? 8 : parseInt(age, 10));
/** The one in the middle of several countries' ages, the older of two. */
const middle = (l) => l.sort((a, b) => years(a.age) - years(b.age) || a.from.localeCompare(b.from))[Math.floor(l.length / 2)] || null;

/** The rating a list of { label, day } (a country's, for a film's several releases) comes to: the most given, of those the latest. */
function oneOf(list, ok) {
  const by = new Map();
  for (const x of list) if (ok(x.label)) { const b = by.get(x.label) || { n: 0, day: '' }; by.set(x.label, { n: b.n + 1, day: x.day > b.day ? x.day : b.day }); }
  const [best] = [...by].sort(([, a], [, b]) => b.n - a.n || b.day.localeCompare(a.day));
  return best ? best[0] : null;
}
/** Every country's rating of a title, from TMDB's answer (a film's release_dates, a series' content_ratings): { US: 'R', GB: '15' }. */
export function certsOf(j) {
  const out = {};
  const put = (c, list) => {
    const label = typeof c === 'string' && oneOf(list.map((x) => ({ label: String(x.label || '').trim(), day: String(x.day || '') })), (l) => (c === 'US' ? usRating(l) : !NONE.test(l)));
    if (label) out[c] = label;
  };
  for (const r of j?.release_dates?.results || []) put(r?.iso_3166_1, (r?.release_dates || []).map((x) => ({ label: x?.certification, day: x?.release_date })));
  const tv = new Map();
  for (const r of j?.content_ratings?.results || []) tv.set(r?.iso_3166_1, [...(tv.get(r?.iso_3166_1) || []), { label: r?.rating }]);
  for (const [c, list] of tv) put(c, list);
  return out;
}

/**
 * The age rating a title shows, and where it is from: { age, from } or null. certs: certsOf; mc, rt, mal: what those
 * three sites say. odd: called with each rating not known here, for the log.
 *
 * NC-17 stands only while nobody says otherwise: TMDB's visitors give it to what is TV-MA on Netflix, and to films
 * that were cut or rated again to be an R (Hard Target, Midnight Cowboy). Outside the US, Britain's word is taken
 * first, whose board is the closest to the US one, then the middle of what the others say, so that no one country's
 * slip or leniency decides.
 */
export function ageRating({ certs, mc, rt, mal }, odd = () => {}) {
  const us = [['US', certs?.US], ['mc', mc], ['rt', rt]].map(([from, label]) => ({ age: usRating(label), from })).filter((x) => x.age);
  const anime = malAge(mal) ? { age: malAge(mal), from: 'mal' } : null;
  const said = us.find((x) => x.age !== 'NC-17') || (us.length ? anime || us[0] : null);
  if (said) return said;
  const rest = [];
  for (const [from, label] of Object.entries(certs || {})) {
    if (from === 'US') continue;
    const age = ageIn(from, label);
    if (age) rest.push({ age, from }); else if (age === undefined) odd(`${from} ${label}`);
  }
  return rest.find((x) => x.from === 'GB') || rest.find((x) => x.from === 'IE')
    || middle(rest.filter((x) => !LENIENT.includes(x.from))) || middle(rest) || anime;
}
