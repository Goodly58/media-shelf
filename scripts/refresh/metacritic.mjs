/* Metacritic scores, read from the same backend metacritic.com's own pages
   call. Films and series come from the browse ("finder") listing, 50 titles
   per request, so a full pass over all ~21,000 scored titles is a few hundred
   small requests. It leaves out titles with fewer than seven reviews, whose
   Metascore is read from their own page. Games use the per-title page, which
   carries the PC score.
   User scores come a title at a time from each title's user-review stats, the
   only place that says how many people rated it. */
import { get, log, loadCache, saveCache, fold, decode } from './lib.mjs';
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
    user: i.userScore?.score || null, // 0 where too few have rated it
    age: i.rating || undefined,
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
 * Attach Metacritic scores to films/series. Match order, most exact first: the page found to be the
 * title's (checkOwners), or the one with its IMDb id, on the page itself or in its artwork's file
 * name; the slug Wikidata records; then the same name, or original name, within a year and then at
 * any distance, as Metacritic dates an old or foreign film by its US release. A match by name is
 * only a candidate until its page has been asked (metascore). owners: loadOwners().
 */
export function matchScreen(titles, mcRows, wikidata, kindPrefix, owners = {}) {
  const byImdb = new Map(), bySlug = new Map(), byKey = new Map();
  const ids = new Map(titles.flatMap((t) => Object.entries(owners[t.id] || {})).filter(([, p]) => p.imdb).map(([slug, p]) => [slug, p.imdb]));
  for (const r of mcRows) {
    const id = ids.get(r.slug) || r.imdb;
    if (id) byImdb.set(id, r);
    bySlug.set(r.slug, r);
    const k = fold(r.title.replace(/\s*\((re-release|\d{4})\)\s*$/i, ''));
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(r);
  }
  const used = new Set();
  const result = new Map();
  const claim = (t, r, how) => { result.set(t.id, { score: r.score, n: r.n, user: r.user ?? null, slug: r.slug, age: r.age, how }); used.add(r.mcId); };

  for (const t of titles) {
    const own = ownPages(owners, t.id).map((p) => bySlug.get(p.slug)).find(Boolean), r = own || byImdb.get(t.id);
    if (r && !notOwn(owners, t.id, r.slug)) claim(t, r, own ? 'own' : 'imdb');
  }
  for (const t of titles) {
    if (result.has(t.id)) continue;
    const wd = wikidata[t.id];
    const slug = wd?.mc ? wd.mc.replace(new RegExp(`^${kindPrefix}/`), '').replace(/\/.*$/, '') : null;
    const r = slug && bySlug.get(slug);
    if (r && !used.has(r.mcId) && !notOwn(owners, t.id, r.slug)) claim(t, r, 'wikidata');
  }
  // Names a year apart at most first, so that a distant namesake never takes a nearer one's page.
  for (const most of [1, Infinity]) {
    for (const t of titles) {
      if (result.has(t.id) || !t.year || ownPages(owners, t.id)[0]?.score != null) continue;
      const off = (r) => Math.abs((r.year || 0) - t.year);
      const [r] = [t.title, t.original].map((n) => fold(n || '')).filter(Boolean).flatMap((k) => byKey.get(k) || [])
        .filter((r) => off(r) <= most && !used.has(r.mcId) && !notOwn(owners, t.id, r.slug)).sort((a, b) => off(a) - off(b));
      if (r) claim(t, r, 'title');
    }
  }
  return result;
}

/* Wikidata's link and a name with its year can both lead to a namesake's page: Canada's Heartland
   had a hospital drama's score, and Jason Statham's Chaos the 1 of a horror film from the same
   year. Each title's own page on Metacritic gives its IMDb id, so that is asked. */

/**
 * Whose page each address asked for a title is. Cache mc-own: { id: { address: { own, imdb, score, n,
 * at } } }. own: true; false for another title's; null where there is no page, or it does not tell.
 * imdb, score and n are the page's: its id, its Metascore and how many critics that is from.
 * ids: every title on the site, as a page with the id of one of them is not another's (isOwn).
 */
export function loadOwners(ids = new Set(), cacheName = 'mc-own') {
  const owners = loadCache(cacheName);
  for (const [id, pages] of Object.entries(owners)) {
    for (const p of Object.values(pages)) if (p.own && p.imdb !== id && ids.has(p.imdb)) p.own = false;
  }
  return owners;
}
const told = (owners, id, slug) => (slug && owners[id]?.[slug]) || null;
/** Whether the page at this address was found to be another title's. */
export const notOwn = (owners, id, slug) => told(owners, id, slug)?.own === false;
/** The addresses found to be a title's own, one with a Metascore first. */
export const ownPages = (owners, id) => Object.entries(owners[id] || {}).filter(([, p]) => p.own)
  .map(([slug, p]) => ({ ...p, slug })).sort((a, b) => (b.score != null) - (a.score != null));

/** Whether a page is this title's: it has our IMDb id, or our name and our people or month (IMDb has
    some titles twice), unless its id is that of another title on the site (ids): the Battlestar
    Galactica series' page is not the miniseries' too. Null: no id, and only the name to go by. */
export function isOwn(page, t, ids = new Set()) {
  if (page.imdb === t.id) return true;
  if (ids.has(page.imdb)) return false;
  const ours = named(page, t) && isRT(page, t);
  return page.imdb ? ours === true : ours;
}

/** Metacritic's address for a name: letters, digits, hyphens and "!" stay, spaces become hyphens, any
    other sign goes ("the-informant!", "red-white-royal-blue", "star-wars-episode-iv---a-new-hope"). */
export const slugMC = (name) => decode(name).normalize('NFKD').toLowerCase().replace(/[^a-z0-9! -]/g, '').trim().replace(/ +/g, '-');

/**
 * The address to ask next for a title: the one Metacritic's list has (t.listed), those the site and
 * Wikidata have (t.linked), then where its name would put it, past any that is not its page. Null
 * once its page is known, or none is left to try. The list leaves out titles with fewer than seven
 * reviews: their pages are read again, and an address without a page tried again, every month for a
 * title of this year or last (t.recent) and every year for the rest.
 */
export function nextPage(t, owners, now = Date.now()) {
  const name = slugMC(t.title);
  for (const slug of new Set([t.listed, ...t.linked, name, name && `${name}-${t.year}`])) {
    if (!slug) continue;
    const p = told(owners, t.id, slug);
    if (!p || (slug !== t.listed && (!('n' in p) || now - p.at > (t.recent ? 30 : 365) * 864e5))) return slug;
    if (p.own) return null;
  }
  return null;
}

/** Where a page that was renamed is now, by Metacritic's answer for its old address, or null. */
export function movedTo(answer) {
  const on = answer?.errors?.[0]?.context?.availableOn || [];
  return String((on.find((x) => x.edition === 'us') || on[0])?.slug || '').replace(/\/.*$/, '') || null;
}
/** The page at an address, or where that has moved to ("x-men-dark-phoenix" is now "dark-phoenix"): { slug, item }, or null. */
async function pageAt(type, slug, paceMs) {
  const read = async (s) => {
    const j = await get(`${PAGE}/${type}/${s}/web?apiKey=${KEY}`, { paceMs }), answer = j?.components?.[0];
    // Anything but the page, "moved" or "not found" is a fault on their side, not a missing page.
    if (j && !answer?.data?.item && ![301, 404].includes(answer?.status)) throw new Error(`no answer (${answer?.status})`);
    return answer;
  };
  let page = await read(slug);
  const to = !page?.data?.item && movedTo(page);
  if (to) { slug = to; page = await read(to); }
  return page?.data?.item ? { slug, item: page.data.item } : null;
}

/** What a film's or series' page says of it: its IMDb id, its Metascore, and what isRT needs. Null: no such page. */
export async function pageOf(kind, address) {
  const page = await pageAt(kind, address, 700);
  if (!page) return null;
  const { slug, item: i } = page;
  const names = (l) => (l || []).map((p) => p?.name).filter(Boolean);
  const day = typeof i.releaseDate === 'string' ? i.releaseDate.slice(0, 10) : null;
  return {
    slug, imdb: i.imdbId || null, title: i.title || '', year: Number((day || '').slice(0, 4)) || i.premiereYear || null,
    score: i.criticScoreSummary?.score ?? null, n: i.criticScoreSummary?.reviewCount ?? null,
    about: { cast: names(i.production?.cast), crew: names(i.production?.crew), day, genres: names(i.genres) },
  };
}

/**
 * Ask whose page is at each title's address (t.slug, from nextPage), in the order given, and keep the
 * answers in owners and its cache; one for a page that has moved is kept under its new address, and
 * the old one has none. titles: [{ id, kind, slug, prev, and what isRT needs }]. Returns how many were
 * asked, 0 when Metacritic has stopped answering.
 */
export async function checkOwners(titles, owners, { ids, until = Infinity, cacheName = 'mc-own' } = {}) {
  let at = 0, done = 0, own = 0, lost = 0, failedRun = 0;
  const ask = async () => {
    while (at < titles.length && Date.now() < until && failedRun < 20) {
      const t = titles[at++];
      let page;
      try { page = await pageOf(t.kind, t.slug); failedRun = 0; }
      catch (e) { log(`metacritic page ${t.kind}/${t.slug}: ${e.message}`); failedRun++; continue; }
      const slug = page?.slug || t.slug, of = (own, x) => ({ own, imdb: x?.imdb ?? null, score: x?.score ?? null, n: x?.n ?? null, at: Date.now() });
      const p = of(page && isOwn(page, t, ids), page);
      Object.assign(owners[t.id] ||= {}, { [t.slug]: of(null), [slug]: p });
      if (p.own) own++;
      // Worth a look in the log: a score taken from a title, and a page kept without our id on it.
      if (p.own === false && t.prev?.mcSlug === t.slug) { lost++; log(`metacritic: ${t.kind}/${slug} is ${page.title} (${page.year}), not ${t.title} (${t.year})`); }
      if (p.own && p.imdb !== t.id) log(`metacritic: ${t.kind}/${slug} has ${p.imdb || 'no id'}, but is ${t.title} (${t.year}, ${t.id})`);
      if (++done % 200 === 0) saveCache(cacheName, owners);
    }
  };
  // Two at a time: get() still starts them 0.7 seconds apart.
  await Promise.all([ask(), ask()]);
  saveCache(cacheName, owners);
  log(`metacritic pages: ${done} of ${titles.length} asked whose they are, ${own} the title's own, ${lost} taken from a title they are not about`);
  return failedRun < 20 ? done : 0;
}

/** The age rating the list has for a title, from an entry known to be its own by more than its name. */
export const mcAge = (id, m, owners) => (m && (m.how === 'own' || (m.how !== 'title' && !ownPages(owners, id).length)) ? m.age || null : null);
/**
 * What a title shows of Metacritic's critics. m: its match in the list (matchScreen); old: its last
 * row. The list's score where the page there is the title's; else its own page's, as the list leaves
 * out titles with fewer than seven reviews; else, while no page is known to be its own, that of the
 * one Wikidata links. A match by name alone never counts, and the last score stands only until its
 * page, or the title's own, has been read.
 */
export function metascore(id, m, owners, old = {}) {
  const [page] = ownPages(owners, id), of = (score, n, slug) => ({ mc: score, mcN: n ?? null, mcSlug: slug });
  const unread = (p) => !p || (p.own !== false && !('n' in p));
  if (m?.how === 'own') return of(m.score, m.n, m.slug);
  if (page?.score != null) return of(page.score, page.n, page.slug);
  if (m && m.how !== 'title' && !page) return of(m.score, m.n, m.slug);
  if (old.mc != null && old.mcSlug && unread(told(owners, id, old.mcSlug)) && unread(page)) return of(old.mc, old.mcN, old.mcSlug);
  return of(null, null, null);
}

/** A page's cover, an upright one where it has one: { pic: its address, tall }, or null. */
export function coverOf(images) {
  const l = (images || []).filter((i) => i?.bucketType === 'catalog' && /^\/provider\/[\w/.-]+\.(jpe?g|png|webp)$/i.test(i.bucketPath || '') && i.width >= 150 && i.height >= 150);
  const tall = (i) => i.height > i.width;
  const best = l.slice().sort((a, b) => tall(b) - tall(a) || (b.typeName === 'cardImage') - (a.typeName === 'cardImage'))[0];
  return best ? { pic: 'https://www.metacritic.com/a/img/catalog' + best.bucketPath, tall: tall(best) } : null;
}

/** One game's PC Metascore (falls back to the headline score), its cover, and the address its page is at now. */
export async function gameScore(address) {
  const page = await pageAt('games', address, 900);
  if (!page) return null;
  const { slug, item } = page;
  const pc = (item.platforms || []).find((p) => /^PC$/i.test(p.name));
  const score = pc?.criticScoreSummary?.score ?? item.criticScoreSummary?.score ?? null;
  // The day it came out: on PC where Metacritic lists it there, else its first release anywhere.
  const date = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.slice(0, 10)) ? d.slice(0, 10) : null);
  return {
    slug, score,
    n: pc?.criticScoreSummary?.reviewCount ?? item.criticScoreSummary?.reviewCount ?? null,
    title: item.title,
    year: item.premiereYear || null,
    day: date(pc?.releaseDate) || date(item.releaseDate),
    pc: Boolean(pc), cover: coverOf(item.images),
  };
}

/** Metacritic gives a user score from four ratings on; below that it sends a 0, which is no score. */
const MIN_USERS = 4;
/** The user scores kept (refreshMcUsers), without those zeros, kept as scores until December 2026. */
export function loadMcUsers(cacheName = 'mc-user') {
  const users = loadCache(cacheName);
  for (const u of Object.values(users)) if (!(u.n >= MIN_USERS)) u.none = true;
  return users;
}
/** A title's user-review stats: { score, n } (score null until enough have rated it). */
export function userOf(j) {
  const it = j?.data?.item;
  if (!it) return null;
  const n = it.reviewCount == null ? null : Number(it.reviewCount) || 0;
  const score = it.score == null || it.score === '' ? null : Number(it.score);
  return { score: n >= MIN_USERS && Number.isFinite(score) ? score : null, n };
}

/** type: 'movies' | 'shows' | 'games'. platform: 'pc' for a game's PC page. Null when there is no such page. */
export async function userStats(type, slug, platform) {
  const p = platform ? `${type}/${slug}/platform/${platform}` : `${type}/${slug}`;
  // A page that has moved answers 301; its new address is the critics' side's to find (pageAt).
  const j = await get(`${USER}/${p}/stats/web?apiKey=${KEY}`, { paceMs: 700, answers: [301] });
  return j ? userOf(j) : null;
}

/**
 * Metacritic user scores for jobs ({ id, type, slug, platform?, year, rank }): never-checked
 * first (most popular first, by rank), then the longest unchecked. A recent title is due
 * again after two weeks, an older one after four months, since a score settles once a
 * title has been out a while. Cache: { id: { slug, score, n, at } | { slug, none, n, had, at } },
 * had: it had a score before (health.mjs).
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
    const was = cache[j.id], had = Boolean(was && was.slug === j.slug && (was.had || was.n >= MIN_USERS));
    cache[j.id] = r && r.score != null ? { slug: j.slug, score: r.score, n: r.n, at: Date.now() } : { slug: j.slug, none: true, n: r ? r.n : null, ...(had && { had }), at: Date.now() };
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
