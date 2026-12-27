/* What the fans of anime and manga make of them: MyAnimeList's and AniList's scores, for the anime
   among the films and series and the manga among the books.

   MyAnimeList: its lists by popularity, 50 entries a page, each with its score and how many have it
   on their list. AniList: the API its own pages read, asked only for the titles listed here.

   Both have an entry for every season, film and special, where IMDb has one for the whole series.
   A title here goes by one entry there, the season it began with, as its score then links to a page
   that shows the same number. Wikidata says which entries are an IMDb title's; one it lacks, and
   every manga, is looked for by name, in MyAnimeList's lists and then on AniList, and taken only if
   the year or the author agrees. The ids stay with the title in data/, so it is looked for once.

   How many have an anime on their MyAnimeList list also lets it in here (popularAnime). */
import fs from 'node:fs';
import path from 'node:path';
import { get, log, sleep, decode, fold, loadCache, saveCache, ROOT } from './lib.mjs';
import { mangaTitle, MANGA } from './manga.mjs';

const MAL = 'https://myanimelist.net', ANILIST = 'https://graphql.anilist.co', SPARQL = 'https://query.wikidata.org/sparql';
/** fans.json, looked up by hand: { anime: { IMDb id: MyAnimeList id }, manga: { book id: MyAnimeList id } }, 0 for one that has none. */
export const FIXED = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh', 'fans.json'), 'utf8'));

/* ------------------------------------------------------------ MyAnimeList */

/** The entries of a page of its lists: [{ id, t: title, f: format, y: first year, s: score, n: members }]. */
export function parseMalList(html) {
  return String(html).split('<tr class="ranking-list">').slice(1).map((row) => {
    const [, id] = row.match(/href="https:\/\/myanimelist\.net\/(?:anime|manga)\/(\d+)\//) || [];
    const [, t] = row.match(/<h3[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/) || [];
    const [, info] = row.match(/<div class="information[^"]*">([\s\S]*?)<\/div>/) || [];
    const [, s] = row.match(/<td class="score[^"]*">[\s\S]*?score-label[^"]*">\s*([\d.]+|N\/A)/) || [];
    if (!id || !t || !info) return null;
    const lines = info.split(/<br\s*\/?>/).map((l) => decode(l.replace(/<[^>]+>/g, '')).trim());
    const n = Number(((info.match(/([\d,]+)\s+members/) || [])[1] || '').replace(/,/g, ''));
    return { id: Number(id), t: decode(t).trim(), f: lines[0].replace(/\s*\(.*$/, ''), y: Number((lines[1]?.match(/\b(?:19|20)\d\d\b/) || [])[0]) || null,
      s: Number(s) > 0 ? Number(s) : null, n: n || 0 };
  }).filter(Boolean);
}

/** One entry's own page, for one too little known for the lists. */
export function parseMalPage(html) {
  const s = Number((html.match(/itemprop="ratingValue"[^>]*>\s*([\d.]+)/) || [])[1]);
  const n = Number(((html.match(/Members:<\/span>\s*([\d,]+)/) || [])[1] || '').replace(/,/g, ''));
  const age = ((html.match(/Rating:<\/span>\s*([^<]+)/) || [])[1] || '').replace(/&amp;/g, '&').trim();
  return { s: s > 0 ? s : null, n: n || 0, ...(age && age !== 'None' ? { age } : {}) };
}

/**
 * Reads its list of all anime, or all manga, down to entries that `least` people have on their
 * lists. Cache 'mal-anime' and 'mal-manga': { id: { t, f, y, s, n, at } }.
 */
export async function crawlMal(kind, { least, maxPages = 200, budgetMin = 20 } = {}) {
  const name = 'mal-' + kind, old = loadCache(name), out = {}, until = Date.now() + budgetMin * 60e3, at = Date.now();
  let page = 0, whole = false, wrong = null;
  for (; page < maxPages && Date.now() < until; page++) {
    let html;
    try { html = await get(`${MAL}/top${kind}.php?type=bypopularity&limit=${page * 50}`, { type: 'text', paceMs: 3000, headers: { Accept: 'text/html' } }); }
    catch (e) { wrong = `MyAnimeList's ${kind} list, page ${page + 1}: ${e.message}`; break; }
    const rows = html ? parseMalList(html) : [];
    // The lists go on well below `least`: a page with no entries, or none with a score, was not read right.
    if (!rows.some((r) => r.s != null)) { wrong = `MyAnimeList's ${kind} list, page ${page + 1}: ${rows.length ? 'no scores' : 'no entries'}`; break; }
    // (An anime's age rating is on its own page only.)
    for (const { id, ...r } of rows) out[id] = { ...r, age: old[id]?.age, at };
    if (rows.every((r) => r.n < least)) { whole = true; page++; break; }
  }
  // Read in part, or an entry that has since dropped below the line: what was known of the rest stands.
  saveCache(name, { ...old, ...out });
  log(`myanimelist ${kind}: ${Object.keys(out).length} on ${page} pages${whole ? '' : ', stopped before the end'}`);
  if (wrong) throw new Error(wrong);
}

/* ---------------------------------------------------------------- AniList */

const FIELDS = 'id idMal format isAdult title{english romaji native} synonyms startDate{year} averageScore popularity';
const STAFF = ' staff(perPage:8){edges{role node{name{full native alternative}}}}';
// What a manga is about, for its genres and themes (taxonomy.mjs). An anime's are IMDb's and Wikipedia's.
const ABOUT = ' genres tags{name rank isAdult isGeneralSpoiler isMediaSpoiler}';
const fieldsOf = (type) => FIELDS + (type === 'MANGA' ? STAFF + ABOUT : '');
// AniList's readers vote on how well a tag fits, out of 100.
const FITS = 60;
// 30 requests a minute while its API is short of room (90 as a rule), and every list in a request counts as one.
let next = 0;
async function ask(query, variables, lists = 1) {
  // The slot is taken before waiting for it: the books step asks too, at the same time (manga-lookup.mjs).
  const at = Math.max(Date.now(), next);
  next = at + 2200 * lists;
  await sleep(at - Date.now());
  const json = await get(ANILIST, { method: 'POST', paceMs: 2200, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables }) });
  if (!json?.data) throw new Error(`AniList: ${json?.errors?.[0]?.message || 'no answer'}`);
  return json.data;
}
/** An entry as kept: { id, mal, f, y, s, n, en, ro, own, names, who, g, t }: its own names, and those with the others people know it by; its genres, and the tags that fit it and give nothing away, best first. */
export function entry(m) {
  const own = [m.title?.english, m.title?.romaji, m.title?.native].filter(Boolean);
  return { id: m.id, mal: m.idMal || null, f: m.format, y: m.startDate?.year || null, s: m.averageScore || null, n: m.popularity || 0, adult: m.isAdult || undefined,
    en: m.title?.english || undefined, ro: m.title?.romaji || undefined,
    own, names: [...own, ...(m.synonyms || []).filter(Boolean)],
    who: m.staff ? m.staff.edges.filter((e) => /story|art|original|illustration|creator/i.test(e.role)).flatMap((e) => [e.node.name.full, e.node.name.native, ...(e.node.name.alternative || [])]).filter(Boolean) : undefined,
    g: m.genres?.length ? m.genres : undefined,
    t: m.tags ? m.tags.filter((t) => t.rank >= FITS && !t.isAdult && !t.isGeneralSpoiler && !t.isMediaSpoiler).sort((a, b) => b.rank - a.rank).map((t) => t.name) : undefined };
}
// Its search finds nothing for a name with an accent it does not have itself.
const bare = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const chunk = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));

/** The entries with these ids (field: 'id' or 'idMal'), as a Map by that id of lists: a series MyAnimeList has as one can be two there. */
export async function byIds(type, field, ids) {
  const out = new Map();
  // Its pages hold 50, which leaves room for those that are two.
  for (const some of chunk([...new Set(ids)], field === 'id' ? 50 : 40)) {
    const d = await ask(`query($ids:[Int]){Page(perPage:50){media(${field}_in:$ids,type:${type}){${fieldsOf(type)}}}}`, { ids: some });
    for (const m of d.Page.media) { const id = field === 'id' ? m.id : m.idMal; out.set(id, [...(out.get(id) || []), entry(m)]); }
  }
  return out;
}
/** What a search for each name finds, best known first: a list per name. */
async function search(type, names) {
  const out = [];
  for (const some of chunk(names, 5)) {
    const vars = some.map((_, i) => `$q${i}:String`).join(',');
    const body = some.map((_, i) => `a${i}:Page(perPage:10){media(search:$q${i},type:${type}${type === 'MANGA' ? ',format_not:NOVEL' : ''}){${fieldsOf(type)}}}`).join(' ');
    const d = await ask(`query(${vars}){${body}}`, Object.fromEntries(some.map((q, i) => ['q' + i, q])), some.length);
    some.forEach((_, i) => out.push(d['a' + i].media.map(entry)));
  }
  return out;
}

/* ------------------------------------------------------------ which entry */

// Japanese in Latin letters is written several ways: "Shokugeki no Sôma" is "Shokugeki no Souma" there, "Ôoku" "Ooku".
export const plain = (s) => fold(s).replace(/ou|oo|oh(?![aeiou])/g, 'o').replace(/uu/g, 'u');
/** What names are compared by: "JoJo's Bizarre Adventure (TV)" and "Ranma 1/2 (2024)" go by the name alone. */
export const key = (s) => {
  const name = String(s || '').replace(/\s*\((?:TV|Movie|OVA|ONA|(?:19|20)\d\d)\)\s*$/i, '').replace(/×/g, ' x ').replace(/½/g, ' 1/2').replace(/√/g, ' root ');
  return plain(name).replace(/ /g, '') || name.toLowerCase().replace(/\s+/g, '');
};
const kindsOf = (t) => (t.kind === 'movies' ? ['MOVIE', 'SPECIAL', 'OVA', 'ONA', 'MUSIC', 'TV_SHORT'] : ['TV', 'TV_SHORT', 'ONA', 'OVA', 'SPECIAL']);

/**
 * The entry a film or series goes by. t: { kind, title, alt, year }; linked: the entries Wikidata has
 * for it, found: what its name found. Of those that began about when it did, a TV series goes before an
 * extra (IMDb dates Assassination Classroom by a special two years before it), then the nearest year,
 * then the best known; one found by name must have its name too. Null if none will do.
 */
export function pickAnime(t, linked = [], found = []) {
  const names = [t.title, t.alt].filter(Boolean).map(key), kinds = kindsOf(t);
  const named = (e) => e.names.some((n) => names.includes(key(n))), main = (e) => e.f === kinds[0];
  const off = (e) => (e.y != null && t.year != null ? Math.abs(e.y - t.year) : 99);
  const best = (l) => l.sort((a, b) => main(b) - main(a) || off(a) - off(b) || b.n - a.n)[0] || null;
  const mine = linked.filter((e) => kinds.includes(e.f)), others = found.filter((e) => kinds.includes(e.f) && named(e));
  return best(mine.filter((e) => off(e) <= 1 && (main(e) || !mine.some((x) => main(x) && off(x) <= 2))))
    || best(others.filter((e) => main(e) && off(e) <= 1))
    || best(mine.filter((e) => off(e) <= (named(e) ? 3 : 2)))
    || best(others.filter((e) => off(e) <= 1))
    // One Wikidata links that is of another kind: a film AniList files as a series, or the series a film belongs to.
    || (linked.length === 1 && off(linked[0]) <= 3 ? linked[0] : null);
}

/** Whether an author here is one of an entry's: "Tite Kubo" and "Kubo Tite", "Tōru Fujisawa" and "Tooru Fujisawa", "Suji Kim" and "Su-Ji Kim", "CLAMP", "ONE". */
export function sameAuthor(author, who = []) {
  // A hyphen joins two parts of a name or two names: "Kim Dong Hwa" is "Dong-Hwa Kim" there.
  const words = (s) => ['', ' '].map((h) => plain(String(s || '').replace(/['’.]/g, '').replace(/-/g, h)).split(' ').filter(Boolean).sort().join(' ')), a = words(author).filter(Boolean);
  return who.some((w) => words(w).some((x) => a.includes(x)));
}

/** How well an entry fits a manga: 5 its name and its author, 4 its name and its year, 3 a longer or shorter name that begins as it does, 2 what comes before its colon, both with its author; 0 not at all. */
export function fitManga(t, e) {
  const { name } = mangaTitle(t.title), [whole, first] = [name, name.split(/:| - |—/)[0]].map(key);
  if (whole.length < 2) return 0;
  const l = e.names.map(key), by = sameAuthor(t.author, e.who), near = e.y != null && t.year != null && Math.abs(e.y - t.year) <= 2;
  if (l.includes(whole)) return by ? 5 : near ? 4 : 0;
  if (!by) return 0;
  return l.some((n) => n.length > 5 && (n.startsWith(whole) || (whole.startsWith(n) && n.length > first.length))) ? 3 : first.length > 1 && l.includes(first) ? 2 : 0;
}

/** The entry a manga goes by: the best fit, by its own name rather than another it is known by (Strobe Edge is one of Ao Haru Ride's), then the best known. */
export function pickManga(t, found = []) {
  const name = key(mangaTitle(t.title).name), own = (e) => (e.own || e.names).some((n) => key(n) === name);
  return found.map((e) => [fitManga(t, e), e]).filter(([h]) => h).sort(([a, x], [b, y]) => b - a || own(y) - own(x) || y.n - x.n)[0]?.[1] || null;
}

/* ------------------------------------------------------------------- step */

/**
 * The ids of manga that share an entry with another without having its name: eight of Junji Ito's books are "Junji Ito
 * Story Collection" there. One ruled out before (dup: that entry's id) still counts as sharing it.
 */
export function doubles(titles, cache) {
  const by = new Map();
  for (const t of titles) { const al = cache[t.id]?.al || cache[t.id]?.dup; if (al) by.set(al, [...(by.get(al) || []), t]); }
  return [...by.values()].filter((l) => l.length > 1).flatMap((l) => l.filter((t) => cache[t.id].al && key(mangaTitle(t.title).name) !== key(cache[t.id].name)).map((t) => t.id));
}

/** Wikidata's MyAnimeList ids of what has an IMDb id. Cache 'fans-wikidata': { IMDb id: [id, ...] }. */
async function wikidataIds() {
  const json = await get(SPARQL, {
    method: 'POST', paceMs: 1500, timeout: 90000,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
    body: new URLSearchParams({ query: 'SELECT DISTINCT ?imdb ?mal WHERE { ?i wdt:P4086 ?mal ; wdt:P345 ?imdb }' }).toString(),
  });
  const out = {}, old = loadCache('fans-wikidata');
  for (const b of json.results.bindings) if (/^tt\d+$/.test(b.imdb.value) && /^\d+$/.test(b.mal.value)) (out[b.imdb.value] = out[b.imdb.value] || []).push(Number(b.mal.value));
  if (!Object.keys(out).length) throw new Error('none came back');
  if (Object.keys(out).length < Object.keys(old).length * 0.8) { log(`fans: Wikidata's links shrank from ${Object.keys(old).length} to ${Object.keys(out).length}; keeping the old ones`); return old; }
  saveCache('fans-wikidata', out);
  return out;
}

/** The names to look a title up by: an anime's in English and in Japanese; a manga's, and what it is called in Japanese (manga.json). */
export function namesOf(type, t) {
  if (type === 'ANIME') return [...new Set([t.title, t.alt].filter(Boolean))];
  const { name } = mangaTitle(t.title);
  return [...new Set([name, name.split(/:| - |—/)[0], ...Object.keys(MANGA.names).filter((k) => MANGA.names[k] === name).map((k) => mangaTitle(k).name)])];
}

/**
 * Finds each title's entry on AniList and reads its scores. anime: [{ id, kind, title, alt, year }]; manga:
 * [{ id, title, author, year }], each with alId and malId where the last run left it them. Cache 'fans':
 * { id: { mal, al, s, n, g, t, at } or { none, at }; hand: by fans.json }: the two sites' ids, AniList's score and how many have it
 * on their list, and a manga's genres and tags there. MyAnimeList's are in its own. A title that was not found is looked for again after a month.
 */
export async function refreshAniList({ anime, manga }, { budgetMin = 25 } = {}) {
  const until = Date.now() + budgetMin * 60e3, cache = loadCache('fans'), now = Date.now(), stale = now - 30 * 864e5;
  let wd, wrong = null, missed = 0;
  try { wd = await wikidataIds(); } catch (e) { wd = loadCache('fans-wikidata'); wrong = e; }
  const set = (id, e) => { cache[id] = e ? { mal: e.mal, al: e.id, s: e.s, n: e.n, f: e.f, y: e.y, name: e.names[0], g: e.g, t: e.t, at: now } : { none: true, at: now }; };
  for (const [type, all, fixed] of [['ANIME', anime, FIXED.anime], ['MANGA', manga, FIXED.manga]]) {
    // One no longer set by hand is looked for like any other.
    const titles = all.map((t) => { if (t.id in fixed || !cache[t.id]?.hand) return t; cache[t.id] = { at: 0 }; return { ...t, alId: null, malId: null }; });
    // Those whose entry is known: its scores, 50 a request. One set by hand goes by its MyAnimeList id.
    const byHand = titles.filter((t) => fixed[t.id]), known = titles.filter((t) => !(t.id in fixed) && (cache[t.id]?.al || t.alId));
    const idOf = new Map(known.map((t) => [t.id, cache[t.id]?.al || t.alId])), asked = new Set(idOf.values()).size;
    const again = await byIds(type, 'id', [...idOf.values()]);
    if (asked >= 40 && again.size < asked * 0.9) throw new Error(`AniList: only ${again.size} of the ${asked} ${type.toLowerCase()} known there came back`);
    const hand = await byIds(type, 'idMal', byHand.map((t) => fixed[t.id]));
    for (const t of byHand) {
      const e = (hand.get(fixed[t.id]) || []).sort((a, b) => (a.y || 9999) - (b.y || 9999) || b.n - a.n)[0];
      if (e) set(t.id, e); else cache[t.id] = { mal: fixed[t.id], at: now };
    }
    for (const t of titles) if (fixed[t.id] === 0) set(t.id, null);
    for (const t of titles) if (t.id in fixed) cache[t.id].hand = true;
    // One AniList has no more is looked for again (at: 0), and keeps MyAnimeList's score if nothing is found.
    for (const t of known) { const [e] = again.get(idOf.get(t.id)) || []; if (e) set(t.id, e); else cache[t.id] = { mal: cache[t.id]?.mal || t.malId, at: 0 }; }
    for (const t of titles) if (!cache[t.id] && t.malId) cache[t.id] = { mal: t.malId, at: 0 };
    const none = (t) => { if (cache[t.id]?.mal) cache[t.id] = { mal: cache[t.id].mal, at: now }; else set(t.id, null); };
    const save = () => {
      if (type === 'MANGA') for (const id of doubles(titles.filter((t) => !(t.id in fixed)), cache)) cache[id] = { none: true, dup: cache[id].al, at: now };
      saveCache('fans', cache);
    };
    // The rest: what Wikidata links (anime), and what goes by the name in MyAnimeList's lists.
    // Without Wikidata's links an anime would only be found by name, or wrongly be put down as having none: those wait.
    const blind = type === 'ANIME' && !Object.keys(wd).length;
    const rest = blind ? [] : titles.filter((t) => !(t.id in fixed) && !cache[t.id]?.al && !(cache[t.id]?.at > stale));
    const byName = new Map();
    if (rest.length) for (const [id, e] of Object.entries(loadCache('mal-' + type.toLowerCase()))) if (e.t && !/novel/i.test(e.f)) byName.set(key(e.t), [...(byName.get(key(e.t)) || []), Number(id)]);
    const same = (t) => namesOf(type, t).flatMap((n) => byName.get(key(n)) || []), own = (t) => (type === 'ANIME' && wd[t.id]) || [];
    const read = await byIds(type, 'idMal', rest.flatMap((t) => [...own(t), ...same(t)]));
    const of = (ids) => [...new Set(ids)].flatMap((id) => read.get(id) || []);
    const pick = (t, found) => (type === 'ANIME' ? pickAnime(t, of(own(t)), found) : pickManga(t, found));
    // Anything less waits for what AniList finds by name: an anime of another year or kind, a manga by its year or part of its name.
    const sure = (t, e) => Boolean(e) && (type === 'ANIME' ? Math.abs((e.y || 0) - t.year) <= 1 && kindsOf(t).includes(e.f) : fitManga(t, e) === 5);
    let lost = [];
    for (const t of rest) { const e = pick(t, of(same(t))); if (sure(t, e)) set(t.id, e); else lost.push({ t, seen: of(same(t)), names: namesOf(type, t).filter((n) => /[a-z0-9]/i.test(n)).map(bare).slice(0, 2) }); }
    save();
    log(`fans: ${titles.length - lost.length} of ${titles.length} ${type.toLowerCase()} known or linked; ${lost.length} to look for on AniList`);
    // AniList by name, one name at a time: the next one is only for those the first did not find.
    for (let i = 0; i < 2 && lost.length; i++) {
      const left = [];
      for (const some of chunk(lost, 25)) {
        if (Date.now() > until) { missed += some.length; continue; }
        const by = some.filter((x) => x.names[i]), found = await search(type, by.map((x) => x.names[i]));
        by.forEach((x, k) => { x.seen = [...new Map([...x.seen, ...found[k]].map((e) => [e.id, e])).values()]; });
        for (const x of some) {
          const e = pick(x.t, x.seen);
          if (!sure(x.t, e) && x.names[i + 1]) left.push(x); else if (e) set(x.t.id, e); else none(x.t);
        }
        save();
      }
      lost = left;
    }
  }
  const have = (l) => l.filter((t) => cache[t.id]?.al || cache[t.id]?.mal).length;
  log(`fans: ${have(anime)} of ${anime.length} anime and ${have(manga)} of ${manga.length} manga have an entry${missed ? `; ${missed} left for the next run` : ''}`);
  if (wrong) throw new Error(`Wikidata's links: ${wrong.message}`);
}

/** MyAnimeList's scores of the entries too little known for its lists: each one's own page, the ones not read longest first.
    And the page of an anime with no age rating from elsewhere (ageless), once, for the one it has there. */
export async function refreshMalPages({ anime, manga }, { budgetMin = 15 } = {}) {
  const until = Date.now() + budgetMin * 60e3, now = Date.now(), cache = loadCache('fans');
  let wrong = 0;   // in a row
  for (const [kind, titles] of [['anime', anime], ['manga', manga]]) {
    const mal = loadCache('mal-' + kind), ageless = new Set(titles.filter((t) => t.ageless).map((t) => cache[t.id]?.mal));
    const want = [...new Set(titles.map((t) => cache[t.id]?.mal).filter(Boolean))].filter((id) => !(mal[id]?.at > now - 21 * 864e5) || (ageless.has(id) && !('age' in mal[id])));
    let n = 0;
    for (const id of want.sort((a, b) => (mal[a]?.at || 0) - (mal[b]?.at || 0))) {
      if (Date.now() > until || wrong >= 4) break;
      try {
        const html = await get(`${MAL}/${kind}/${id}`, { type: 'text', paceMs: 3000, retries: 1, headers: { Accept: 'text/html' } });
        const page = html ? parseMalPage(html) : { s: null, n: 0 };   // no page: the entry is gone
        if (html && !page.n) throw new Error('not an entry');
        mal[id] = { ...mal[id], ...(kind === 'anime' ? { age: null } : {}), ...page, at: Date.now() };
        n++; wrong = 0;
      } catch (e) { wrong++; log(`myanimelist ${kind} ${id}: ${e.message}`); }
    }
    saveCache('mal-' + kind, mal);
    if (want.length) log(`myanimelist ${kind}: ${n} of ${want.length} read from their own pages`);
  }
  if (wrong >= 4) throw new Error('MyAnimeList: its own pages could not be read');
}

/**
 * The scores by title, ready to ask: { mal, malN, malId, al, alN, alId } for a title's id, or null before it has
 * been looked for. unread: MyAnimeList has it, but that entry's score has not been read. about: { g, t }, a manga's genres and tags. age: an anime's age rating there.
 */
export function loadFans() {
  const cache = loadCache('fans'), lists = { anime: loadCache('mal-anime'), manga: loadCache('mal-manga') };
  return (id, kind) => {
    const c = cache[id];
    if (!c) return null;
    const m = (c.mal && lists[kind][c.mal]) || {};
    return { mal: m.s ?? null, malN: m.s != null ? m.n || null : null, malId: c.mal ?? null, al: c.s ?? null, alN: c.s != null ? c.n || null : null, alId: c.al ?? null, unread: Boolean(c.mal) && !lists[kind][c.mal], about: c.g ? { g: c.g, t: c.t } : null, age: lists[kind][c.mal]?.age || null };
  };
}

/**
 * A test for whether `least` people have an anime ({ id, title, original, year }) on their MyAnimeList list: by its entry
 * set by hand, those Wikidata links, or, where it links none, one of its name and year.
 */
export function popularAnime(least, { hand = FIXED.anime, links = loadCache('fans-wikidata'), list = loadCache('mal-anime') } = {}) {
  const years = new Map();
  for (const e of Object.values(list)) if (e.t && e.y && e.n >= least) years.set(key(e.t), [...(years.get(key(e.t)) || []), e.y]);
  return ({ id, title, original, year }) => {
    const ids = id in hand ? [hand[id]] : links[id];
    if (ids) return ids.some((m) => list[m]?.n >= least);
    return [title, original].some((n) => n && (years.get(key(n)) || []).some((y) => Math.abs(y - year) <= 1));
  };
}
