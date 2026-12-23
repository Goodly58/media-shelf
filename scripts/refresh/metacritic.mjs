/* Metacritic scores, read from the same backend metacritic.com's own pages
   call. Films and series come from the browse ("finder") listing, 50 titles
   per request, so a full pass over all ~21,000 scored titles is a few hundred
   small requests. Games use the per-title page, which carries the PC score.
   User scores come a title at a time from each title's user-review stats, the
   only place that says how many people rated it. */
import { get, log, loadCache, saveCache, fold } from './lib.mjs';
import { isRT, named } from './rottentomatoes.mjs';

/* The public key metacritic.com's front end sends with every request. */
const KEY = '1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u';
const FINDER = 'https://backend.metacritic.com/finder/metacritic/web';
const PAGE = 'https://backend.metacritic.com/composer/metacritic/pages';
const USER = 'https://backend.metacritic.com/reviews/metacritic/user';

function reduce(i) {
  const m = (i.image?.filename || '').match(/^5-(tt\d+)\./);
  return {
    mcId: i.id,
    slug: i.slug,
    title: i.title,
    year: i.premiereYear || null,
    score: i.criticScoreSummary?.score ?? null,
    n: i.criticScoreSummary?.reviewCount ?? null,
    user: i.userScore?.score ?? null,
    imdb: m ? m[1] : null,
  };
}

/** Every scored title of one type ('movies' | 'tv'), walked year by year. */
export async function crawlFinder(type, { fromYear = 1910, budgetMin = 30 } = {}) {
  const out = new Map();
  const last = new Date().getFullYear();
  const deadline = Date.now() + budgetMin * 60e3;
  // Newest years first, so a run cut short by the budget still covers what changes most.
  for (let y = last; y >= fromYear; y--) {
    if (Date.now() > deadline) { log(`metacritic ${type}: out of time at ${y}`); break; }
    let total = 0;
    const seen = new Set();
    // Ties in the sort can shuffle across pages; walking the year in both
    // directions closes any gap that leaves.
    for (const sortBy of ['-metaScore', 'metaScore']) {
      for (let offset = 0; ; offset += 50) {
        const url = `${FINDER}?sortBy=${sortBy}&productType=${type}&releaseYearMin=${y}&releaseYearMax=${y}&offset=${offset}&limit=50&apiKey=${KEY}`;
        const d = (await get(url, { paceMs: 700 }))?.data;
        if (!d || !d.items?.length) break;
        total = d.totalResults;
        for (const it of d.items) {
          const r = reduce(it);
          if (r.score == null) continue;
          out.set(r.mcId, r);
          seen.add(r.mcId);
        }
        if (offset + 50 >= total) break;
      }
      if (seen.size >= total) break;
    }
    if (y % 10 === 0) log(`metacritic ${type}: back to ${y}, ${out.size} scored`);
  }
  log(`metacritic ${type}: ${out.size} scored titles`);
  return [...out.values()];
}

/**
 * Attach Metacritic scores to films/series. Match order, most exact first: the IMDb id a page was
 * found to have (checkOwners), or failing that the one in its artwork's file name; the slug Wikidata
 * records; then the same name with a year within one, the nearest first. A match by name is only a
 * candidate until its page has been asked (merge.mjs). owners: the mc-own cache.
 */
export function matchScreen(titles, mcRows, wikidata, kindPrefix, owners = {}) {
  const byImdb = new Map(), bySlug = new Map(), byKey = new Map();
  const asked = new Map(titles.map((t) => owners[t.id]).filter((o) => o?.imdb).map((o) => [o.slug, o.imdb]));
  for (const r of mcRows) {
    const id = asked.get(r.slug) || r.imdb;
    if (id) byImdb.set(id, r);
    bySlug.set(r.slug, r);
    const k = fold(r.title.replace(/\s*\((re-release|\d{4})\)\s*$/i, ''));
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(r);
  }
  const used = new Set();
  const result = new Map();
  const claim = (t, r, how) => { result.set(t.id, { score: r.score, n: r.n, user: r.user ?? null, slug: r.slug, how }); used.add(r.mcId); };

  for (const t of titles) {
    const r = byImdb.get(t.id);
    if (r && !notOwn(owners, t.id, r.slug)) claim(t, r, 'imdb');
  }
  for (const t of titles) {
    if (result.has(t.id)) continue;
    const wd = wikidata[t.id];
    const slug = wd?.mc ? wd.mc.replace(new RegExp(`^${kindPrefix}/`), '').replace(/\/.*$/, '') : null;
    const r = slug && bySlug.get(slug);
    if (r && !used.has(r.mcId) && !notOwn(owners, t.id, r.slug)) claim(t, r, 'wikidata');
  }
  for (const t of titles) {
    if (result.has(t.id) || !t.year) continue;
    const off = (r) => Math.abs((r.year || 0) - t.year);
    const [r] = (byKey.get(fold(t.title)) || []).filter((r) => !used.has(r.mcId) && !notOwn(owners, t.id, r.slug) && off(r) <= 1).sort((a, b) => off(a) - off(b));
    if (r) claim(t, r, 'title');
  }
  return result;
}

/* Wikidata's link and a name with its year can both lead to a namesake's page: Canada's Heartland
   had a hospital drama's score, and Jason Statham's Chaos the 1 of a horror film from the same
   year. Each title's own page on Metacritic gives its IMDb id, so that is asked, once per address. */

/** Whether a title's page at this address was found to be another title's, or its own. */
export const notOwn = (owners, id, slug) => Boolean(slug) && owners[id]?.slug === slug && owners[id].own === false;
export const isOwned = (owners, id, slug) => Boolean(slug) && owners[id]?.slug === slug && owners[id].own === true;

/** Whether a page is this title's: it has our IMDb id, or none and nothing speaks against it, or (as
    IMDb has some titles twice) another id but our name and our people or month. */
export const isOwn = (page, t) => page.imdb === t.id || (page.imdb ? named(page, t) && isRT(page, t) === true : isRT(page, t) !== false);

/** What a film's or series' page says of it: its IMDb id, and what isRT needs. Null: no such page. */
export async function pageOf(kind, slug) {
  const i = (await get(`${PAGE}/${kind}/${slug}/web?apiKey=${KEY}`, { paceMs: 700 }))?.components?.[0]?.data?.item;
  if (!i) return null;
  const names = (l) => (l || []).map((p) => p?.name).filter(Boolean);
  const day = typeof i.releaseDate === 'string' ? i.releaseDate.slice(0, 10) : null;
  return {
    imdb: i.imdbId || null, title: i.title || '', year: Number((day || '').slice(0, 4)) || i.premiereYear || null,
    about: { cast: names(i.production?.cast), crew: names(i.production?.crew), day, genres: names(i.genres) },
  };
}

/**
 * Ask whose page each title's address is, in the order given, skipping those already asked.
 * titles: [{ id, kind, slug, and what isRT needs }]. Cache mc-own: { id: { slug, own, imdb, at } },
 * own null where there is no such page, imdb the page's.
 */
export async function checkOwners(titles, { budgetMin = 20, cacheName = 'mc-own' } = {}) {
  const cache = loadCache(cacheName), deadline = Date.now() + budgetMin * 60e3;
  // Another title's page asked before its id was kept (December 2026) is asked once more, for the id.
  const todo = titles.filter((t) => { const c = cache[t.id]; return c?.slug !== t.slug || (c.own === false && !('imdb' in c)); });
  let at = 0, done = 0, others = 0, failedRun = 0;
  const ask = async () => {
    while (at < todo.length && Date.now() < deadline && failedRun < 20) {
      const t = todo[at++];
      let page;
      try { page = await pageOf(t.kind, t.slug); failedRun = 0; }
      catch (e) { log(`metacritic page ${t.kind}/${t.slug}: ${e.message}`); failedRun++; continue; }
      const own = page && isOwn(page, t);
      if (own === false) { others++; log(`metacritic: ${t.kind}/${t.slug} is ${page.title} (${page.year}), not ${t.title} (${t.year})`); }
      cache[t.id] = { slug: t.slug, own, imdb: page?.imdb || null, at: Date.now() };
      if (++done % 200 === 0) saveCache(cacheName, cache);
    }
  };
  // Two at a time: get() still starts them 0.7 seconds apart.
  await Promise.all([ask(), ask()]);
  saveCache(cacheName, cache);
  log(`metacritic pages: ${done} of ${todo.length} asked whose they are, ${others} another title's`);
  return cache;
}

/** One game's PC Metascore (falls back to the headline score). */
export async function gameScore(slug) {
  const j = await get(`${PAGE}/games/${slug}/web?apiKey=${KEY}`, { paceMs: 900 });
  const item = j?.components?.[0]?.data?.item;
  if (!item) return null;
  const pc = (item.platforms || []).find((p) => /^PC$/i.test(p.name));
  const score = pc?.criticScoreSummary?.score ?? item.criticScoreSummary?.score ?? null;
  // The day it came out: on PC where Metacritic lists it there, else its first release anywhere.
  const date = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.slice(0, 10)) ? d.slice(0, 10) : null);
  return {
    score,
    n: pc?.criticScoreSummary?.reviewCount ?? item.criticScoreSummary?.reviewCount ?? null,
    title: item.title,
    year: item.premiereYear || null,
    day: date(pc?.releaseDate) || date(item.releaseDate),
    pc: Boolean(pc),
  };
}

/** A title's user-review stats: { score, n } (score null until enough have rated it). */
export function userOf(j) {
  const it = j?.data?.item;
  if (!it) return null;
  const n = Number(it.reviewCount) || 0;
  const score = it.score == null || it.score === '' ? null : Number(it.score);
  return { score: n > 0 && Number.isFinite(score) ? score : null, n };
}

/** type: 'movies' | 'shows' | 'games'. platform: 'pc' for a game's PC page. Null when there is no such page. */
export async function userStats(type, slug, platform) {
  const p = platform ? `${type}/${slug}/platform/${platform}` : `${type}/${slug}`;
  const j = await get(`${USER}/${p}/stats/web?apiKey=${KEY}`, { paceMs: 700 });
  return j ? userOf(j) : null;
}

/**
 * Metacritic user scores for jobs ({ id, type, slug, platform?, year, rank }): never-checked
 * first (most popular first, by rank), then the longest unchecked. A recent title is due
 * again after two weeks, an older one after four months, since a score settles once a
 * title has been out a while. Cache: { id: { slug, score, n, at } | { slug, none, n, at } }.
 */
export async function refreshMcUsers(jobs, { budgetMin = 55, cacheName = 'mc-user' } = {}) {
  const cache = loadCache(cacheName);
  const recent = new Date().getFullYear() - 1;
  const due = (j) => {
    const c = cache[j.id];
    return !c || c.slug !== j.slug || Date.now() - c.at > ((j.year || 0) >= recent ? 14 : 120) * 864e5;
  };
  const todo = jobs.filter(due);
  const fresh = todo.filter((j) => !cache[j.id]).sort((a, b) => a.rank - b.rank);
  const stale = todo.filter((j) => cache[j.id]).sort((a, b) => cache[a.id].at - cache[b.id].at);
  const deadline = Date.now() + budgetMin * 60e3;
  log(`metacritic users: ${todo.length} of ${jobs.length} due`);
  let done = 0, scored = 0, failedRun = 0;
  for (const j of [...fresh, ...stale]) {
    if (Date.now() > deadline) break;
    let r;
    try {
      r = await userStats(j.type, j.slug, j.platform);
      // A game that is not on PC has no PC page: its score across platforms instead.
      if (!r && j.platform) r = await userStats(j.type, j.slug);
      failedRun = 0;
    } catch (e) {
      log(`metacritic users ${j.type}/${j.slug}: ${e.message}`);
      // Twenty failures in a row: the backend has changed or is refusing us. The health check will say so.
      if (++failedRun >= 20) { log('metacritic users: stopping after 20 failures in a row'); break; }
      continue;
    }
    cache[j.id] = r && r.score != null ? { slug: j.slug, score: r.score, n: r.n, at: Date.now() } : { slug: j.slug, none: true, n: r ? r.n : null, at: Date.now() };
    done++;
    if (r && r.score != null) scored++;
    if (done % 200 === 0) { saveCache(cacheName, cache); log(`metacritic users: ${done}/${todo.length}, ${scored} scored`); }
  }
  saveCache(cacheName, cache);
  log(`metacritic users: ${done} checked, ${scored} scored`);
  return cache;
}

export async function crawlAll() {
  const movies = await crawlFinder('movies');
  saveCache('mc-movies', movies);
  const tv = await crawlFinder('tv', { fromYear: 1946 });
  saveCache('mc-tv', tv);
  return { movies, tv };
}

if (process.argv[1] && process.argv[1].endsWith('metacritic.mjs') && process.argv[2] === 'crawl') {
  await crawlAll();
}
