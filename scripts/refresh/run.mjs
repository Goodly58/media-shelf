/* Refresh every catalogue from its sources, then rewrite data/*.json.

   node scripts/refresh/run.mjs                  everything (the weekly job)
   node scripts/refresh/run.mjs --merge          rebuild data/ from the caches only
   node scripts/refresh/run.mjs --only=rt,books  just those steps, then merge
   node scripts/refresh/run.mjs --budget=30      minutes per slow step (default 55)
   node scripts/refresh/run.mjs --only=rt --no-merge   fetch only; leave data/ alone

   Slow sources (Rotten Tomatoes, Steam, Metacritic games, Goodreads) are
   refreshed a slice at a time, oldest first, so each run stays within its
   budget and the whole catalogue is re-checked over a few weeks. A source
   that fails is logged and skipped; it never blocks the others. */
import fs from 'node:fs';
import path from 'node:path';
import { loadCache, saveCache, readData, writeData, writeMeta, writeBackups, writeEpisodes, writeCredits, compact, log, traffic, CACHE, EXCLUDED } from './lib.mjs';
import { loadImdb, loadEpisodeGrid, loadCast } from './imdb.mjs';
import { refreshAnime, loadAnime, isAnime, FIXED } from './anime.mjs';
import { resolveWikidata, resolveSteam } from './wikidata.mjs';
import { crawlAll, gameScore, refreshMcUsers, matchScreen, loadOwners, ownPages, notOwn, nextPage, checkOwners } from './metacritic.mjs';
import { resolveImages, searchArticle } from './wikipedia.mjs';
import { resolveCategories } from './categories.mjs';
import { resolveTrailers } from './trailers.mjs';
import { refreshRT, findRT } from './rottentomatoes.mjs';
import { refreshReviews, refreshTags, popularApps, appDetails, refreshAssets } from './steam.mjs';
import { refreshGameLinks } from './game-links.mjs';
import { refreshBooks, refreshEditionCovers } from './books.mjs';
import { resolveTvmaze } from './tvmaze.mjs';
import { crawlGenreLists } from './goodreads-lists.mjs';
import { mangaFound, mangaToRead, isManga } from './manga.mjs';
import { refreshMangaLookup, likedManga } from './manga-lookup.mjs';
import { crawlMal, refreshAniList, refreshMalPages, popularAnime } from './fans.mjs';
import { mergeScreen, mergeGames, mergeBooks, grPage, setCoverFiles, episodeGrids, creditLists, readCredits, slugify, plainTitle, articleMatches } from './merge.mjs';
import { refreshCastPhotos } from './castphotos.mjs';
import { storeCovers, pruneCovers } from './covers.mjs';
import { refreshGameTrailers, attachGameTrailers } from './gametrailers.mjs';
import { refreshAwards, attachAwards } from './awards.mjs';
import { refreshPosters, TMDB_IMG } from './posters.mjs';
import { refreshReleases } from './releases.mjs';
import { snapshot, assess, save as saveHealth } from './health.mjs';

const arg = (name, dflt) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}`));
  if (!a) return dflt;
  return a.includes('=') ? a.split('=')[1] : true;
};
const ONLY = arg('only', null);
const MERGE_ONLY = arg('merge', false);
const BUDGET = Number(arg('budget', 55));
const want = (s) => !MERGE_ONLY && (!ONLY || ONLY.split(',').includes(s));
// What each step did, for the health check (health.mjs) at the end.
const RUN_START = Date.now();
const SNAP = snapshot();
const steps = [];
const step = async (name, fn) => {
  if (!want(name)) return;
  const t = Date.now();
  try {
    await fn();
    steps.push({ name, seconds: Math.round((Date.now() - t) / 1000) });
    log(`${name}: done in ${Math.round((Date.now() - t) / 1000)}s`);
  } catch (e) {
    steps.push({ name, seconds: Math.round((Date.now() - t) / 1000), error: e.message });
    log(`${name}: FAILED (${e.message}), keeping previous data`);
  }
};
const health = (notes = []) => {
  if (!steps.length) return;
  const report = assess({ since: RUN_START, steps, snap: SNAP, traffic, notes });
  saveHealth(report);
  log(report.ok ? 'health: all sources fine' : `health: ${report.problems.join('; ')}`);
};
const MIN_VOTES = 10000;
// Anime's fans rate on their own sites (MyAnimeList, AniList): of the 1,000 most popular on AniList,
// 41% have 10,000 votes on IMDb, 96% have 1,000.
const ANIME_VOTES = 1000;
// Those with about 1,000 votes are on 100,000 people's lists on MyAnimeList. One on as many is listed too, once 100 have rated it on IMDb.
const LIKED = 100000, LIKED_VOTES = 100;
const MIN_STEAM_REVIEWS = 10000;

const before = {};
for (const k of ['games', 'books', 'movies', 'shows']) before[k] = readData(k);

/* ---------------------------------------------------- films and series */
// Which titles are anime (Wikidata), before the votes they need are looked at.
await step('anime', refreshAnime);
await step('imdb', async () => {
  // What is listed stays, unless it came in by the lower bar and has been ruled out since (anime.json).
  const keep = new Set([...before.movies, ...before.shows].filter((r) => !(FIXED.not[r.id] && r.votes < MIN_VOTES)).map((r) => r.id));
  const list = loadAnime();
  const { titles } = await loadImdb({ minVotes: MIN_VOTES, animeVotes: ANIME_VOTES, likedVotes: LIKED_VOTES, liked: popularAnime(LIKED), anime: (t) => isAnime(t, list), keep });
  saveCache('imdb-selected', [...titles.values()].filter((t) => !EXCLUDED[t.id]));
});
const selected = () => loadCache('imdb-selected', []).filter((t) => !EXCLUDED[t.id]);
// Every episode's IMDb rating, for the grid in a series' details (from the datasets the imdb step fetched).
await step('episodes', async () => {
  saveCache('imdb-episodes', await loadEpisodeGrid(new Set(selected().filter((t) => t.kind === 'shows').map((t) => t.id))));
});
// The billed cast of every film and series, for its details and for finding a person's other titles.
await step('cast', async () => {
  saveCache('imdb-cast', await loadCast(new Set(selected().map((t) => t.id))));
});

await step('wikidata', async () => { await resolveWikidata(selected()); });
// Oscars, Emmys, Bookers, Game of the Year and the rest, a Wikidata query per award, monthly.
await step('awards', async () => { await refreshAwards(); });

await Promise.all([
  step('metacritic', async () => { await crawlAll(); }),
  step('images', async () => {
    const wd = loadCache('wikidata');
    await resolveImages(selected().map((t) => ({ key: t.id, wiki: wd[t.id]?.wiki })).filter((x) => x.wiki), { cacheName: 'images' });
  }),
  step('categories', async () => {
    // Wikipedia categories: subgenres, themes and countries for the genre picker.
    const wd = loadCache('wikidata');
    await resolveCategories(selected().map((t) => ({ key: t.id, wiki: wd[t.id]?.wiki })).filter((x) => x.wiki), { budgetMin: Math.min(30, BUDGET) });
  }),
  step('trailers', async () => {
    // A YouTube trailer per film and series, for the reels view.
    // On its own (the daily run, with release dates, or a catch-up) it may use the whole budget;
    // alongside the rest, 50 minutes.
    const alone = ONLY && ONLY.split(',').every((s) => s === 'trailers' || s === 'releases');
    await resolveTrailers(selected().map((t) => ({ id: t.id, kind: t.kind, title: t.title, year: t.year, votes: t.votes })), { budgetMin: alone ? BUDGET : Math.min(50, BUDGET) });
  }),
  step('tvmaze', async () => {
    // Premiere dates too, for the series TMDB has none for.
    const rc = loadCache('tmdb-releases');
    const ids = selected().filter((t) => t.kind === 'shows').map((t) => t.id);
    await resolveTvmaze(ids, { budgetMin: Math.min(20, BUDGET), again: new Set(ids.filter((id) => !rc[id]?.day)) });
  }),
  step('steamlist', async () => {
    // New popular games: every game on Steam with its reviews, then the store page of each big one
    // the catalogue lacks. One with no page, or not out yet when it was asked, is asked again.
    const pop = await popularApps();
    saveCache('steam-popular', pop);
    const have = new Set(before.games.map((g) => g.steamId).filter(Boolean));
    const details = loadCache('steam-details');
    const todo = pop.filter((a) => {
      const d = details[a.appId];
      return a.reviews >= MIN_STEAM_REVIEWS && !have.has(a.appId) && !(d && 'adult' in d && !d.comingSoon);
    });
    log(`steam list: ${todo.length} big games to look up`);
    for (const a of todo) {
      try { details[a.appId] = (await appDetails(a.appId)) || { missing: true }; }
      catch (e) { log(`steam page ${a.appId}: ${e.message}`); }
    }
    saveCache('steam-details', details);
  }),
]);

// Steam's page for each game that came from Metacritic without one, before what is read from it below.
await step('gamelinks', async () => { await refreshGameLinks(before.games.filter((g) => !g.steamId), { budgetMin: BUDGET }); });

// TMDB's poster for each film and series that Wikipedia (and, for series, TVmaze) has no picture for.
await step('posters', async () => {
  const images = loadCache('images'), tvmaze = loadCache('tvmaze');
  const had = new Map([...before.movies, ...before.shows].map((r) => [r.id, r.lent ? '' : r.img || '']));
  const own = (t) => images[t.id]?.img || (t.kind === 'shows' && tvmaze[t.id]?.img) || (had.get(t.id) && !had.get(t.id).startsWith(TMDB_IMG));
  const lacking = selected().filter((t) => !own(t)).map((t) => ({ id: t.id, kind: t.kind, votes: t.votes }));
  await refreshPosters(lacking, { budgetMin: Math.min(20, BUDGET) });
});

// When the films of this year and last reach cinemas, digital and Blu-ray (TMDB's release dates,
// every day while a film is new), and the day every film and series first came out (once a year).
// A targeted run (the daily one, or a catch-up) may use the whole budget; the weekly one, 15 minutes.
await step('releases', async () => {
  const from = new Date().getFullYear() - 1;
  await refreshReleases(selected().map((t) => ({ id: t.id, kind: t.kind, votes: t.votes, recent: t.kind === 'movies' && t.year >= from })),
    { budgetMin: ONLY ? BUDGET : Math.min(15, BUDGET) });
});

// Each title with who made it and its first day, which tell its own page elsewhere from a namesake's.
const known = () => {
  const prev = new Map([...before.movies, ...before.shows].map((r) => [r.id, r]));
  const cast = loadCache('imdb-cast', null) || { ...readCredits('movies'), ...readCredits('shows') }, releases = loadCache('tmdb-releases');
  return selected().map((t) => ({
    ...t, prev: prev.get(t.id), day: prev.get(t.id)?.day || releases[t.id]?.day,
    who: [...(cast[t.id] || []).map((c) => c[0]), ...(t.directors || []), ...(prev.get(t.id)?.by || '').split(', ')],
  }));
};
// Metacritic's address for a title, as Wikidata has it ("movie/blame", "tv/heartland/season-1").
const mcLink = (link, prefix) => (link || '').startsWith(prefix + '/') ? link.slice(prefix.length + 1).replace(/\/.*$/, '') || null : null;

/* ------------------------------------------------- slow rolling refreshes */
const steamIds = () => {
  const pop = loadCache('steam-popular', []);
  const links = loadCache('steam-links');
  const have = new Set(before.games.map((g) => g.steamId || links[g.id]?.appId).filter(Boolean));
  return [...have, ...pop.filter((a) => a.reviews >= MIN_STEAM_REVIEWS && !have.has(a.appId)).map((a) => a.appId)];
};

await Promise.all([
  step('rt', async () => {
    const wd = loadCache('wikidata');
    // Titles from last year on are read every week (their scores still move), the rest monthly.
    const from = new Date().getFullYear() - 1;
    const all = known().map((t) => ({ ...t, rt: wd[t.id]?.rt, recent: t.year >= from }));
    const titles = all.filter((t) => t.rt)
      // never-checked first, then the recent ones, then the most popular
      .sort((a, b) => (a.prev?.rt != null) - (b.prev?.rt != null) || b.recent - a.recent || b.votes - a.votes);
    // A catch-up run (--only) keeps to its budget: finding missing pages gets a quarter of it, and
    // whatever the reading leaves.
    const start = Date.now();
    await refreshRT(titles, { budgetMin: ONLY ? BUDGET * 0.75 : BUDGET });
    // Titles with no usable link on Wikidata (none, one to another title's page, or one to a page
    // without a score): RT's own addresses.
    const rtc = { ...loadCache('rt-b'), ...loadCache('rt') };
    const lost = all.filter((t) => { const c = rtc[t.id]; return !t.rt || (c && (c.mismatch || c.missing || (c.score == null && c.aud == null))); })
      .sort((a, b) => b.recent - a.recent || b.votes - a.votes);
    await findRT(lost, { budgetMin: ONLY ? BUDGET - (Date.now() - start) / 60e3 : 12 });
  }),
  step('mcusers', async () => {
    // Metacritic user scores. Its listing has them without a count, so each title's own stats instead.
    // Films and series Metacritic has no Metascore for still have a page, and users.
    const wd = loadCache('wikidata'), owners = loadOwners(new Set(selected().map((t) => t.id)));
    const slug = (r, prefix) => ownPages(owners, r.id)[0]?.slug || [r.mcSlug, mcLink(wd[r.id]?.mc, prefix)].find((s) => s && !notOwn(owners, r.id, s));
    // Each catalogue in order of popularity; rank is the share ahead, so a short budget covers each alike.
    const ranked = (rows, pop) => rows.slice().sort((a, b) => pop(b) - pop(a)).map((r, i, l) => [r, i / l.length]);
    const jobs = [
      ...ranked(before.movies, (r) => r.votes || 0).map(([r, rank]) => ({ id: r.id, type: 'movies', slug: slug(r, 'movie'), year: r.year, rank })),
      ...ranked(before.shows, (r) => r.votes || 0).map(([r, rank]) => ({ id: r.id, type: 'shows', slug: slug(r, 'tv'), year: r.year, rank })),
      // A page that is a dub's own, for the series that took the dub in (foldDubs).
      ...before.shows.flatMap((r) => (r.was || []).filter(() => r.mcSlug && notOwn(owners, r.id, r.mcSlug)).map((id) => ({ id, type: 'shows', slug: r.mcSlug, year: r.year, rank: 0 }))),
      ...ranked(before.games, (r) => r.steamN || 0).map(([r, rank]) => ({ id: r.id, type: 'games', slug: r.mcSlug || null, platform: r.steamId ? 'pc' : null, year: r.year, rank })),
    ].filter((j) => j.slug);
    await refreshMcUsers(jobs, { budgetMin: BUDGET });
  }),
  step('mcown', async () => {
    // Whose page each film's and series' Metacritic address is, and the Metascore of those its list leaves
    // out. Round by round, as a title whose address is another's, or no page, has its next one asked at
    // once: those in the list first, then the linked ones, then where a title's name would put it.
    const wd = loadCache('wikidata'), from = new Date().getFullYear() - 1;
    const all = known().map((t) => ({ ...t, recent: t.year >= from })), ids = new Set(all.map((t) => t.id)), owners = loadOwners(ids);
    const shelves = [['movies', 'mc-movies', 'movie'], ['shows', 'mc-tv', 'tv']]
      .map(([kind, list, prefix]) => ({ prefix, rows: loadCache(list, []), titles: all.filter((t) => t.kind === kind) }));
    const until = Date.now() + (ONLY ? BUDGET : Math.min(20, BUDGET)) * 60e3;
    for (let asked = 1; asked && Date.now() < until;) {
      const jobs = [];
      for (const { prefix, rows, titles } of shelves) {
        const found = matchScreen(titles, rows, wd, prefix, owners);
        for (const t of titles) {
          const listed = found.get(t.id)?.slug, linked = [t.prev?.mcSlug, mcLink(wd[t.id]?.mc, prefix)];
          const slug = nextPage({ ...t, listed, linked }, owners);
          if (slug) jobs.push({ ...t, slug, rank: slug === listed ? 0 : linked.includes(slug) ? 1 : 2 });
        }
      }
      asked = await checkOwners(jobs.sort((a, b) => a.rank - b.rank || b.votes - a.votes), owners, { ids, until });
    }
  }),
  step('fans', async () => {
    // MyAnimeList's and AniList's scores of the anime and manga: MyAnimeList's lists first, which AniList's part looks names up in.
    const list = loadAnime(), ids = new Map([...before.movies, ...before.shows].map((r) => [r.id, { alId: r.alId, malId: r.malId, ageless: !r.age || r.age === 'NC-17' }]));
    const titles = {
      anime: selected().filter((t) => isAnime(t, list) && !FIXED.dubs[t.id]).map((t) => ({ id: t.id, kind: t.kind, title: t.title, alt: t.original, year: t.year, ...ids.get(t.id) })),
      manga: before.books.filter(isManga),
    };
    // Either site's trouble is reported, once the other has been read.
    const wrong = [], go = (fn) => fn().catch((e) => { wrong.push(e.message); });
    for (const kind of ['anime', 'manga']) await go(() => crawlMal(kind, { least: 5000 }));
    await go(() => refreshAniList(titles, { budgetMin: Math.min(30, BUDGET) }));
    await go(() => refreshMalPages(titles, { budgetMin: Math.min(15, BUDGET) }));
    if (wrong.length) throw new Error(wrong.join('; '));
  }),
  step('castphotos', async () => {
    // TMDB's photos of each title's billed cast, most-voted titles first, within the budget.
    await refreshCastPhotos(selected().map((t) => ({ id: t.id, kind: t.kind, votes: t.votes })), { budgetMin: BUDGET });
  }),
  step('gametrailers', async () => {
    // Steam's own trailers for the games in the trailer feed, new ones too, the most reviewed first.
    const n = new Map([...loadCache('steam-popular', []).map((a) => [a.appId, a.reviews]), ...before.games.map((g) => [g.steamId, g.steamN || 0])]);
    const ids = steamIds().sort((a, b) => (n.get(b) || 0) - (n.get(a) || 0));
    await refreshGameTrailers(ids, { budgetMin: BUDGET });
  }),
  step('steam', async () => {
    const ids = steamIds();
    await refreshAssets(ids);
    await Promise.all([refreshReviews(ids, { budgetMin: BUDGET }), refreshTags(ids, { budgetMin: BUDGET })]);
  }),
  step('gamesmc', async () => {
    const wds = await resolveSteam(steamIds());
    const mcg = loadCache('mc-games');
    const stale = Date.now() - 30 * 864e5;
    const pop = new Map(loadCache('steam-popular', []).map((a) => [a.appId, a]));
    const jobs = before.games.map((g) => ({ key: g.id, title: plainTitle(g.title), year: g.year, appId: g.steamId, slug: g.mcSlug }));
    for (const id of steamIds()) if (!before.games.some((g) => g.steamId === id)) jobs.push({ key: 'steam:' + id, title: plainTitle(pop.get(id)?.name), appId: id });
    // Due: never asked, asked a month ago, or asked before Metacritic's release dates (for a game
    // Steam gives none) or covers (for one Steam has no upright cover of) were kept, those first.
    const steamDays = loadCache('steam-movies'), art = loadCache('steam-assets');
    const lacks = (j) => mcg[j.key] && !mcg[j.key].none && ((!('day' in mcg[j.key]) && !(j.appId && steamDays[j.appId]?.day)) || (!('cover' in mcg[j.key]) && !(j.appId && art[j.appId]?.lib)));
    const due = jobs.filter((j) => j.title && (!mcg[j.key] || mcg[j.key].at < stale || lacks(j)))
      .sort((a, b) => (lacks(b) ? 1 : 0) - (lacks(a) ? 1 : 0) || (mcg[a.key]?.at || 0) - (mcg[b.key]?.at || 0));
    const deadline = Date.now() + BUDGET * 60e3;
    const norm = (s) => slugify(String(s).replace(/\s*\(\d{4}\)\s*$/, '')).replace(/-/g, '');
    for (const j of due) {
      if (Date.now() > deadline) break;
      let hit = null;
      for (const slug of [...new Set([j.slug, wds[j.appId]?.mc, slugify(j.title)].filter(Boolean))]) {
        let r;
        try { r = await gameScore(slug); } catch { continue; }
        if (r && r.score != null && norm(r.title) === norm(j.title) && (!j.year || !r.year || Math.abs(r.year - j.year) <= 2)) { hit = r; break; }
      }
      mcg[j.key] = hit ? { score: hit.score, n: hit.n, slug: hit.slug, day: hit.day || null, cover: hit.cover, at: Date.now() } : { none: true, at: Date.now() };
    }
    saveCache('mc-games', mcg);
  }),
  step('covers', async () => {
    // Book covers kept with the site, so they load from GitHub's CDN rather than Open Library's server.
    await storeCovers(before.books, { budgetMin: BUDGET });
  }),
  step('books', async () => {
    // New books from Goodreads' genre lists (re-crawled about monthly), then rolling re-verification.
    const lists = await crawlGenreLists({ listsPerGenre: 2, pages: 3 });
    // The popular manga those lists lack, by name; trouble with that is reported once the rest has been done.
    let wrong = null;
    await refreshMangaLookup(before.books, { budgetMin: ONLY ? BUDGET : Math.min(20, BUDGET) }).catch((e) => { wrong = e; });
    // The manga among them are listed by what their own pages say, so those are read first.
    const manga = mangaToRead(before.books, mangaFound(lists.books, grPage(loadCache('goodreads')), likedManga())).map((b) => ({ ...b, pageOnly: true }));
    log(`manga: ${manga.length} series to list or move to a better edition`);
    // Those never looked up (new from the lists: no year yet) first, then the most rated.
    const order = before.books.slice().sort((a, b) => (a.year != null) - (b.year != null) || (b.ratings || 0) - (a.ratings || 0));
    await refreshBooks([...manga, ...order], { budgetMin: BUDGET, olOnlyMissing: true });
    await refreshEditionCovers(readData('books'), { budgetMin: 15 });
    if (wrong) throw wrong;
  }),
]);

await step('gameart', async () => {
  // Non-Steam games: the lead image of their Wikipedia article.
  const gimg = loadCache('images-games'), links = loadCache('steam-links');
  const missing = before.games.filter((g) => !g.steamId && !links[g.id]?.appId && !g.img && !gimg[g.id]);
  for (const g of missing.slice(0, 300)) {
    const hits = await searchArticle(`${g.title} video game`);
    const hit = hits.find((h) => articleMatches(h, g.title));
    gimg[g.id] = hit ? { wiki: hit, at: Date.now() } : { wiki: null, img: null, at: Date.now() };
  }
  saveCache('images-games', gimg);
  const items = Object.entries(gimg).filter(([, v]) => v.wiki && !v.img).map(([key, v]) => ({ key, wiki: v.wiki }));
  if (items.length) await resolveImages(items, { cacheName: 'images-games' });
});

/* ------------------------------------------------------------------ merge */
if (arg('no-merge', false)) { health(); log('fetch only: data/ left as it was'); process.exit(0); }
const { movies, shows, tmdb, backups } = await mergeScreen(before.movies, before.shows);
// Each title's billed cast, with photos where TMDB has them (written below with the titles).
const credits = { movies: creditLists('movies', movies), shows: creditLists('shows', shows) };
const withFaces = Object.values(credits).reduce((n, m) => n + Object.values(m).filter((l) => l.some((c) => c[2])).length, 0);
// TMDB's terms want its logo wherever its data shows: the build credits it for trailers, posters,
// cast photos, release dates and age ratings.
writeMeta({ tmdbTrailers: tmdb, tmdbPosters: [...movies, ...shows].filter((r) => (r.img || '').startsWith(TMDB_IMG)).length, tmdbFaces: withFaces, tmdbReleases: movies.filter((r) => r.rel).length, tmdbAges: [...movies, ...shows].filter((r) => r.age).length });
for (const k of ['movies', 'shows']) writeBackups(k, backups[k]);
// Each series' episodes (its rows get the grid's size), written below with the series.
const grids = episodeGrids(shows);
const games = mergeGames(before.games, { newApps: loadCache('steam-popular', []).filter((a) => a.reviews >= MIN_STEAM_REVIEWS) });
writeBackups('games', attachGameTrailers(games));
const books = mergeBooks(before.books);
for (const [k, rows] of [['movies', movies], ['shows', shows], ['games', games], ['books', books]]) attachAwards(k, rows);
// Covers the books lack (a new book's, a new edition's, or ones a run fetched but could not push)
// are fetched now, on every run, not a week later; storeCovers asks only for those missing.
if (!MERGE_ONLY) {
  try { await storeCovers(books, { budgetMin: 10 }); } catch (e) { log(`covers: ${e.message}`); }
  setCoverFiles(books);
}

function diff(kind, a, b) {
  // Compared as written, so a field that is empty either way is not a change.
  const old = new Map(a.map((r) => [r.id, JSON.stringify(compact(r))]));
  let added = 0, changed = 0;
  for (const r of b) { const o = old.get(r.id); if (o == null) added++; else if (o !== JSON.stringify(compact(r))) changed++; }
  const removed = a.length - (b.length - added);
  return { kind, added, changed, removed, total: b.length };
}
const report = [diff('games', before.games, games), diff('books', before.books, books), diff('films', before.movies, movies), diff('series', before.shows, shows)];

// Never write a catalogue that shrank sharply: that is a source failing, not the world changing.
const out = { games, books, movies, shows };
const refused = [];
for (const [k, rows] of Object.entries(out)) {
  if (before[k].length > 500 && rows.length < before[k].length * 0.8) {
    log(`${k}: refusing to shrink from ${before[k].length} to ${rows.length}; keeping the previous file`);
    refused.push(`${k}: would have shrunk from ${before[k].length} to ${rows.length}, kept the previous file`);
    continue;
  }
  writeData(k, rows);
  // Covers no book uses any more go once the books are written.
  if (k === 'books') pruneCovers(rows);
  if (k === 'shows') writeEpisodes(grids);
  if (k === 'movies' || k === 'shows') writeCredits(k, credits[k]);
}
health(refused);

const parts = report.filter((r) => r.added || r.changed || r.removed)
  .map((r) => `${r.kind} ${[r.added && `+${r.added}`, r.changed && `${r.changed} updated`, r.removed && `-${r.removed}`].filter(Boolean).join(' ')}`);
const summary = parts.length ? `Refresh scores: ${parts.join(', ')}` : 'Refresh scores: no changes';
fs.writeFileSync(path.join(CACHE, 'summary.txt'), summary + '\n');
log(summary);
