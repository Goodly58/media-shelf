/* What counts as anime: the Anime filter on films and series, and their own, lower bar for votes
   (run.mjs), as anime's fans mostly rate on their own sites rather than on IMDb.

   Wikidata has the list: everything it files as anime; whatever else the anime databases it links
   (MyAnimeList, AniDB, AniList) hold that is Japanese; and the Chinese and Korean series on
   MyAnimeList. IMDb must call the title animation too, which keeps out live-action films with an
   anime's name. anime.json has the exceptions, both ways, checked by hand. */
import fs from 'node:fs';
import path from 'node:path';
import { get, log, loadCache, saveCache, ROOT } from './lib.mjs';

const SPARQL = 'https://query.wikidata.org/sparql';
const LISTED = 'wdt:P4086|wdt:P5646|wdt:P8729';   // an id on MyAnimeList, AniDB or AniList
const QUERIES = {
  // Anime series, films, OVAs and the like, by what they are or by genre.
  kind: `SELECT DISTINCT ?imdb WHERE { VALUES ?t { wd:Q63952888 wd:Q20650540 wd:Q1107 wd:Q113687694 wd:Q220898 wd:Q1047299 wd:Q100269041 wd:Q113671041 }
  ?i wdt:P31|wdt:P136 ?t ; wdt:P345 ?imdb }`,
  // From Japan, or in Japanese.
  japan: `SELECT DISTINCT ?imdb WHERE { { ?i wdt:P495 wd:Q17 } UNION { ?i wdt:P364 wd:Q5287 } ?i ${LISTED} [] ; wdt:P345 ?imdb }`,
  // From China, South Korea, Taiwan or Hong Kong: only its series count.
  east: 'SELECT DISTINCT ?imdb WHERE { VALUES ?c { wd:Q148 wd:Q884 wd:Q865 wd:Q8646 } ?i wdt:P495 ?c ; wdt:P4086 [] ; wdt:P345 ?imdb }',
};
/* IMDb ids the list lacks, or has wrong: { japan: { id: title }, elsewhere: { id: title }, the same
   but not Japanese, not: { id: title and why }, dubs: { an English dub IMDb lists apart: the series' id } }. */
export const FIXED = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh', 'anime.json'), 'utf8'));

/** Reads the list again. Cache 'anime': { kind: [IMDb id, ...], japan: [...], east: [...] }. */
export async function refreshAnime() {
  const old = loadCache('anime'), out = {};
  for (const [name, query] of Object.entries(QUERIES)) {
    const json = await get(SPARQL, {
      method: 'POST', paceMs: 1500, timeout: 90000,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
      body: new URLSearchParams({ query }).toString(),
    });
    out[name] = json.results.bindings.map((b) => b.imdb.value).filter((id) => /^tt\d+$/.test(id));
    // A query cut short must not take titles off the list: the last one stands.
    if (out[name].length < (old[name] || []).length * 0.8) throw new Error(`${name} shrank from ${old[name].length} to ${out[name].length}`);
  }
  saveCache('anime', out);
  log(`anime: ${Object.entries(out).map(([k, l]) => `${k} ${l.length}`).join(', ')}`);
}

/**
 * The list, ready to ask: a Map of IMDb id -> 'japan'; 'east', filed as anime though made in China,
 * South Korea, Taiwan or Hong Kong; or 'series', from there and counting only if it is a series.
 */
export function loadAnime(lists = loadCache('anime')) {
  const out = new Map();
  for (const id of lists.east || []) out.set(id, 'series');
  for (const id of lists.kind || []) out.set(id, out.has(id) ? 'east' : 'japan');
  for (const id of lists.japan || []) out.set(id, 'japan');
  return out;
}

/**
 * Whether a title is anime. t: { id, kind, genres } with IMDb's own genres. named (its Wikipedia
 * categories call it anime) counts only while there is no list: they say so of Castlevania too.
 */
export function isAnime(t, list, named = false) {
  if (FIXED.japan[t.id] || FIXED.elsewhere[t.id]) return true;
  if (FIXED.not[t.id]) return false;
  if (!t.genres.includes('Animation')) return false;
  const l = list.get(t.id);
  return list.size ? Boolean(l) && (l !== 'series' || t.kind === 'shows') : named;
}

/** Whether an anime is Japanese as far as the list says, for one whose categories name no country. */
export const fromJapan = (id, list) => Boolean(FIXED.japan[id]) || list.get(id) === 'japan';
