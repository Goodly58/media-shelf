/* Assemble the four catalogue files from the source caches.

   A score is written only if it came from its source: fetched by this
   pipeline, or confirmed against the source by an earlier verification pass
   (and not yet re-fetched). Anything else is dropped, so every number on the
   site traces back to IMDb, Metacritic, Rotten Tomatoes, Steam or Goodreads. */
import fs from 'node:fs';
import path from 'node:path';
import { loadCache, readData, writeData, fold, decode, log, ROOT, EXCLUDED } from './lib.mjs';
import { matchScreen, loadOwners, notOwn, metascore, mcAge, loadMcUsers } from './metacritic.mjs';
import { loadEpisodes } from './imdb.mjs';
import { ageRating } from './ages.mjs';
import { loadAnime, isAnime, fromJapan, FIXED } from './anime.mjs';
import { loadFans } from './fans.mjs';
import { SCREEN_TAGS, GAME_TAGS, screenTags, screenBroad, screenCountries, gameTags, bookGenres, bookTags, mangaWords, mangaWordsOfBook, inMangaWords } from './taxonomy.mjs';
import { loadTrailers } from './trailers.mjs';
import { coverStem, coverFile } from './covers.mjs';
import { TMDB_IMG } from './posters.mjs';
import { facesFor } from './castphotos.mjs';
import { slugRT } from './rottentomatoes.mjs';
import { bookKey } from './books.mjs';
import { GENRE as MANGA, shelfTitle, mangaFound, listManga } from './manga.mjs';
import { likedManga } from './manga-lookup.mjs';

const SCREEN_TAG_NAMES = new Set(SCREEN_TAGS.map((x) => x[0]));
const GAME_NAMES = new Set(GAME_TAGS.map((x) => x[1]));
const GAME_BY_STEAM = new Map(GAME_TAGS.map(([steam, name]) => [steam, name]));

export function slugify(s) {
  return decode(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}
/** A game's name without trademark signs ("STAR WARS™ Jedi"), which also kept it from matching
    the same name written without them. */
export const plainTitle = (s) => decode(s).replace(/[™®©℠]/g, '').replace(/\s+/g, ' ').trim();
/* Wikidata's broad genres, in IMDb's names. IMDb's dataset now lists some
   titles under a single genre (Batman Begins is only "Crime"), so these
   fill the gaps that would otherwise hide a film from a genre filter. */
const BROAD = {
  action: 'Action', adventure: 'Adventure', animated: 'Animation', animation: 'Animation', biographical: 'Biography',
  comedy: 'Comedy', crime: 'Crime', documentary: 'Documentary', drama: 'Drama', family: 'Family', fantasy: 'Fantasy',
  historical: 'History', 'history': 'History', horror: 'Horror', musical: 'Musical', music: 'Music', mystery: 'Mystery',
  romance: 'Romance', romantic: 'Romance', 'science fiction': 'Sci-Fi', sports: 'Sport', sport: 'Sport',
  thriller: 'Thriller', war: 'War', western: 'Western', 'film noir': 'Film-Noir', superhero: 'Action',
  'action-adventure': 'Adventure', 'romantic comedy': 'Romance', 'comedy-drama': 'Comedy', 'comedy drama': 'Comedy',
  'crime thriller': 'Thriller', 'psychological thriller': 'Thriller', 'horror comedy': 'Horror', 'slasher': 'Horror',
  'supernatural horror': 'Horror', 'psychological horror': 'Horror', 'science fiction horror': 'Horror',
  'spy': 'Thriller', 'heist': 'Crime', 'gangster': 'Crime', 'neo-noir': 'Crime', 'war drama': 'War', 'sitcom': 'Comedy',
  'police procedural': 'Crime', 'teen drama': 'Drama', 'medical drama': 'Drama', 'legal drama': 'Drama',
};
export function broadGenres(labels) {
  const out = [];
  for (const raw of labels || []) {
    const s = decode(raw).toLowerCase().replace(/\b(television|tv) (series|program|programme|show)s?\b/g, '')
      .replace(/\b(feature )?(films?|movies?)\b/g, '').replace(/\s+/g, ' ').trim();
    const g = BROAD[s];
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
}

/* -------------------------------------------------------------- screen */

// Films of this year and last carry their release dates in cinemas, on digital and on disc.
const RECENT = new Date().getFullYear() - 1;
const isDay = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
/** The first of a film's release dates (releases.mjs releaseInfo), or null. */
export function firstOfRel(rel) { return (rel && [rel.t, rel.d, rel.p].filter(Boolean).sort()[0]) || null; }

/** The backup trailers of each title, for the player: data/{movies,shows}-trailers.json. */
function readBackups(kind) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `${kind}-trailers.json`), 'utf8')); } catch { return {}; }
}

export async function mergeScreen(prevMovies, prevShows) {
  // A cache from before a title was excluded must not bring it back. And one that nobody on IMDb has
  // rated is there by a wrong id: Dark Days (2000) was once listed as God's Clay, a lost film of 1919.
  const selected = loadCache('imdb-selected', []).filter((t) => !EXCLUDED[t.id] && t.votes && t.year);
  const wd = loadCache('wikidata');
  const images = loadCache('images');
  const tvmaze = loadCache('tvmaze');
  const posters = loadCache('tmdb-posters');
  const releases = loadCache('tmdb-releases');
  const rt = { ...loadCache('rt-b'), ...loadCache('rt') };
  const rtFound = loadCache('rt-guess');
  const mcMovies = loadCache('mc-movies', []);
  const mcTv = loadCache('mc-tv', []);
  const mcUser = loadMcUsers();
  const cats = loadCache('wp-categories');
  const trailer = loadTrailers();
  const animeList = loadAnime(), fans = loadFans();
  const backups = { movies: {}, shows: {} }, prevBackups = { movies: readBackups('movies'), shows: readBackups('shows') };
  const prev = {};
  for (const r of [...prevMovies, ...prevShows]) prev[r.id] = r;

  const films = selected.filter((t) => t.kind === 'movies');
  const series = selected.filter((t) => t.kind === 'shows');
  const owners = loadOwners(new Set(selected.map((t) => t.id)));
  const mcFilm = matchScreen(films, mcMovies, wd, 'movie', owners);
  const mcShow = matchScreen(series, mcTv, wd, 'tv', owners);
  const eps = await loadEpisodes(new Set(series.map((t) => t.id)));

  const rated = {}, odd = {};   // how many age ratings came from where, and those not known (ages.mjs)
  const build = (t, mc) => {
    const o = prev[t.id] || {}, was = (o.was || []).filter((id) => FIXED.dubs[id] === t.id);   // entries it took in (foldDubs)
    const known = Boolean(wd[t.id]);
    const w = wd[t.id] || {};
    const c = cats[t.id]?.cats?.length ? cats[t.id].cats : null;
    const m = mc.get(t.id);
    const r = rt[t.id];
    const hadImg = (!o.lent && o.img) || '';   // a poster lent by its series is not its own
    const wikiImg = images[t.id]?.img ? images[t.id].img.split('?')[0] : null;
    // Subgenres and themes from the curated taxonomy, on the same terms as the genres below.
    const had = (o.tags || []).filter((x) => SCREEN_TAG_NAMES.has(x));
    const tags = c ? screenTags(c, w.genres) : known && !had.some((x) => x !== 'Anime') ? screenTags(null, w.genres) : had;
    const anime = isAnime(t, animeList, tags.includes('Anime')), from = c ? screenCountries(c) : (o.country || []);
    const fan = anime ? fans(t.id, 'anime') : {};
    const row = {
      id: t.id,
      title: t.title,
      alt: t.original && fold(t.original) !== fold(t.title) ? t.original : null,
      year: t.year,
      runtime: t.runtime,
      // IMDb's genres are curated, so they stand when it lists more than one. A title
      // filed under a single genre gets up to two more that its Wikipedia categories
      // name outright ("2005 action films"), or failing those, Wikidata's. Without
      // categories this run, what an earlier run derived from them stands.
      genres: (t.genres.length > 1 ? t.genres
        : c ? [...new Set([...t.genres, ...screenBroad(c, 2)])]
        : o.genres?.length ? [...new Set([...t.genres, ...o.genres])]
        : known ? [...new Set([...t.genres, ...broadGenres(w.genres).slice(0, 2)])]
        : t.genres).filter((g) => g !== 'Short' && g !== 'News').slice(0, 3),
      // Anime goes by the list (anime.mjs): the page's Anime filter must miss none, and hide no others.
      tags: [...tags.filter((x) => x !== 'Anime'), ...(anime ? ['Anime'] : [])],
      // Wikipedia files anime by year ("2013 anime television series debuts"), often with no country.
      country: from.length ? from : anime && fromJapan(t.id, animeList) ? ['Japan'] : [],
      by: (t.kind === 'movies' ? (t.directors || []).slice(0, 2).join(', ')
        : known && w.creators && w.creators.length ? w.creators.slice(0, 2).join(', ') : (o.by || (t.directors || []).slice(0, 2).join(', '))) || null,
      age: null,
      imdb: t.imdb, votes: t.votes,
      mc: null, mcN: null, mcu: null, mcuN: null, mcSlug: null,
      rt: null, rtN: null, rta: null, rtaN: null, rtPath: null,
      ...fanScores(fan, o),
      // Series: TVmaze's portrait art first; Wikipedia's lead image is often a logo. TMDB's poster
      // stands in where neither has one (scripts/refresh/posters.mjs).
      img: (t.kind === 'shows' && (tvmaze[t.id]?.img || (/tvmaze/.test(hadImg) ? hadImg : null))) || wikiImg || hadImg ||
        (posters[t.id]?.p ? TMDB_IMG + posters[t.id].p : null),
      wiki: w.wiki || o.wiki || null,
      was: was.length ? was : null,
      // When a film of this year or last reached (or reaches) cinemas, digital and Blu-ray
      // (releases.mjs); a film TMDB has not been asked about keeps what it had.
      rel: t.kind === 'movies' && t.year >= RECENT ? (releases[t.id] ? releases[t.id].rel || null : o.rel || null) : null,
      // The day it first came out, for Newest and Oldest within a year: TMDB's release date or
      // first air date, else the first of a film's release dates, else the last one known.
      day: releases[t.id]?.day || firstOfRel(releases[t.id]?.rel) || (t.kind === 'shows' && isDay(tvmaze[t.id]?.premiered)) || o.day || null,
      blurb: o.blurb || null,
      // A YouTube trailer for the reels view (its backups go to their own file, read only by the
      // player). Until a source has looked at a title, the last ones stand.
      yt: (() => {
        const l = trailer.list(t.id);
        const alt = l === undefined ? prevBackups[t.kind][t.id] : l.slice(1);
        if (alt && alt.length) backups[t.kind][t.id] = alt;
        return l === undefined ? o.yt || null : l[0] || null;
      })(),
    };
    Object.assign(row, metascore(t.id, m, owners, o));
    // Metacritic's users: the title's own stats (score and count), else the score its listing
    // shows, else the last one. A film with no Metascore can still have users, and a page to link.
    // Stats read from what turned out to be another title's page are no use, nor is a score from them.
    // The page can be that of a dub it took in (foldDubs).
    const theirs = notOwn(owners, t.id, mcUser[t.id]?.slug), u = theirs ? null : mcUser[t.id] || was.map((id) => mcUser[id]).find((x) => x && !x.none);
    if (u && !u.none) { row.mcu = u.score; row.mcuN = u.n; row.mcSlug = row.mcSlug || u.slug; }
    else if (!u && row.mcSlug && m?.slug === row.mcSlug && m.user != null) row.mcu = m.user;
    else if (!u && !theirs && o.mcu != null && (was.length || !notOwn(owners, t.id, o.mcSlug))) { row.mcu = o.mcu; row.mcuN = o.mcuN || null; row.mcSlug = row.mcSlug || o.mcSlug || null; }
    // RT's page at the address Wikidata gives, or failing that (or where it has no score and the
    // other has) one found at RT's own address. A page with too few critics for a Tomatometer keeps
    // its count, so the site can say so.
    const g = rtFound[t.id];
    const page = rtPage(r, g);
    // A page that counts five or more critics yet gives no score, for a title that had one, was
    // misread (RT reshaped its page in November 2026 and every score came back empty): the last
    // scores stand until it is read properly.
    const misread = page && page.score == null && page.n >= 5 && o.rt != null;
    if (page && !misread) {
      if (page.score != null) { row.rt = page.score; row.rtN = page.n; row.rtPath = page.path; }
      else if (page.n > 0) { row.rtN = page.n; row.rtPath = page.path; }
      // The audience's score from the same page; a page read before it was keeps the last one.
      const read = 'aud' in page;
      const aud = read ? page.aud : o.rta ?? null;
      if (aud != null) { row.rta = aud; row.rtaN = read ? page.audN : o.rtaN || null; row.rtPath = page.path; }
    } else if (misread || (!r && !g)) {
      if (o.rt != null) { row.rt = o.rt; row.rtN = o.rtN || null; row.rtPath = o.rtPath || null; }
      if (o.rta != null) { row.rta = o.rta; row.rtaN = o.rtaN || null; row.rtPath = o.rtPath || null; }
    }
    // Its age rating; until TMDB has been asked for it, the last one stands.
    const asked = releases[t.id]?.certs, age = ageRating({ certs: asked, mc: mcAge(t.id, m, owners), rt: page?.age, mal: fan?.age }, (x) => { odd[x] = (odd[x] || 0) + 1; });
    row.age = age?.age || (asked ? null : o.age) || null;
    const by = age ? (/^(US|mc|rt|mal)$/.test(age.from) ? age.from : 'elsewhere') : row.age ? 'before' : 'none';
    rated[by] = (rated[by] || 0) + 1;
    if (t.kind === 'shows') {
      row.end = t.end;
      row.mini = t.type === 'tvMiniSeries' || null;
      const e = eps.get(t.id);
      if (e) { row.seasons = e.seasons || null; row.eps = e.eps; }
    }
    return row;
  };

  const built = films.map((t) => [t, build(t, mcFilm)]);
  const all = built.filter(([t, row]) => row.tags.includes('Anime') || !isVideoExtra(t.type, row)).map(([, row]) => row);
  if (built.length > all.length) log(`films: ${built.length - all.length} home-video extras left out`);
  const movies = foldDubs(all), shows = foldDubs(series.map((t) => build(t, mcShow)));
  for (const k of ['movies', 'shows']) for (const id of Object.keys(FIXED.dubs)) delete backups[k][id];
  for (const l of [movies, shows]) onePerPage(l);
  tidy(movies);
  tidy(shows);
  lendPosters([...movies, ...shows]);
  for (const list of [movies, shows]) list.sort((a, b) => (b.votes || 0) - (a.votes || 0));
  const count = (l, k) => l.filter((r) => r[k] != null).length;
  for (const [name, l] of [['movies', movies], ['shows', shows]]) {
    log(`${name} ${l.length}: mc ${count(l, 'mc')}, mc users ${count(l, 'mcu')}, rt ${count(l, 'rt')}, rt audience ${count(l, 'rta')}, img ${count(l, 'img')}`);
  }
  log(`age ratings: ${JSON.stringify(rated)}${Object.keys(odd).length ? `; not known: ${Object.entries(odd).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([x, n]) => `${x} (${n})`).join(', ')}` : ''}`);
  // TMDB's terms ask for its logo wherever its data is used; the build shows it when this is above zero.
  const tmdb = [...movies, ...shows].filter((r) => trailer.fromTmdb(r.id, r.yt)).length;
  return { movies, shows, tmdb, backups };
}

/**
 * IMDb lists an anime's later seasons and its dub apart (Tokyo Ghoul: Root A; Dragon Ball Z, 1996), and no source has a
 * poster for those: they show their series' own. Marked lent, so that one of theirs is still looked for.
 */
export function lendPosters(rows) {
  const anime = rows.filter((r) => (r.tags || []).includes('Anime')), names = new Map();
  // Its whole names first, then what comes before a colon (Initial D: First Stage), the best known of each.
  const known = anime.filter((r) => r.img).sort((x, y) => (y.votes || 0) - (x.votes || 0));
  for (const said of [(r) => [r.title, r.alt], (r) => [r.title.split(':')[0]]]) {
    for (const r of known) for (const t of said(r)) { const k = fold(t || ''); if (k.length >= 4 && !names.has(k)) names.set(k, r); }
  }
  let n = 0;
  for (const r of anime) {
    if (r.img) continue;
    let from = null;
    for (const t of [r.title, r.alt]) for (let k = fold(t || ''); k && !from; k = k.replace(/ ?\S+$/, '')) from = names.get(k);
    if (!from && /monogatari/i.test(r.title)) from = names.get('bakemonogatari');
    if (from) { r.img = from.img; r.lent = 1; n++; }
  }
  if (n) log(`posters: ${n} anime show their series' own`);
}

/** MyAnimeList's and AniList's scores (fans.mjs) as a row has them. Null (not looked for yet): those it had; an entry MyAnimeList was not read for: the score it had. */
export function fanScores(now, had) {
  const out = {};
  for (const k of ['mal', 'malN', 'malId', 'al', 'alN', 'alId']) out[k] = (now || had)[k] ?? null;
  if (now?.unread && now.malId === had.malId) { out.mal = had.mal ?? null; out.malN = had.malN ?? null; }
  return out;
}

/**
 * IMDb lists the English dub of a few series apart (anime.json, dubs: { its id: the series' }). The series alone
 * stays, with whatever scores only its dub had, and remembers the dub's id: saved titles and links follow it.
 * It goes by the dub's name, the one people look for (Yu-Gi-Oh!, for Yu-Gi-Oh! Duel Monsters).
 */
export function foldDubs(rows, dubs = FIXED.dubs) {
  const by = new Map(rows.map((r) => [r.id, r]));
  return rows.filter((r) => {
    const own = by.get(dubs[r.id]);
    if (!own) return true;
    for (const l of [['mc', 'mcN'], ['mcu', 'mcuN'], ['rt', 'rtN'], ['rta', 'rtaN']]) {
      const page = l[0][0] === 'm' ? 'mcSlug' : 'rtPath';
      if (own[l[0]] == null && r[l[0]] != null && (!own[page] || own[page] === r[page])) for (const k of [...l, page]) own[k] = r[k];
    }
    for (const k of ['yt', 'blurb', 'wiki', 'img']) if (own[k] == null) own[k] = r[k];
    if (fold(own.title) !== fold(r.title)) { if (own.alt && fold(own.alt) === fold(r.title)) own.alt = own.title; own.title = r.title; }
    own.was = [...new Set([...(own.was || []), r.id])];
    return false;
  });
}

/** Which of a title's two Rotten Tomatoes reads counts: the page Wikidata links, or the one found at
    RT's own address when that one is no use or has no score (Thrash's link is to an empty double). */
export function rtPage(linked, found) {
  const use = (p) => (p && !p.missing && !p.mismatch && !p.none ? p : null), scored = (p) => p && (p.score != null || p.aud != null);
  const a = use(linked), b = use(found);
  return a && (scored(a) || !scored(b)) ? a : b;
}

/**
 * A Rotten Tomatoes page is one title's. Where two of ours point to the same one (Wikidata gives a
 * remake's page to the first film as well), it stays with the one its address names, or else the
 * better known, and the others go without its scores. A series IMDb lists twice keeps them on both,
 * under one name or its original one.
 */
export function onePerPage(rows) {
  const at = new Map();
  for (const r of rows) if (r.rtPath) at.set(r.rtPath, [...(at.get(r.rtPath) || []), r]);
  for (const [page, l] of at) {
    if (l.length < 2) continue;
    const name = page.replace(/^\w+\//, '').replace(/_(19|20)\d\d$/, '');
    const named = (r) => [r.title, r.alt].some((t) => t && slugRT(t) === name);
    const [own] = l.slice().sort((a, b) => named(b) - named(a) || (b.votes || 0) - (a.votes || 0));
    for (const r of l) {
      if (r === own || (r.title === own.title && r.by === own.by) || (r.year === own.year && (r.title === own.alt || r.alt === own.title))) continue;
      r.rt = r.rtN = r.rta = r.rtaN = r.rtPath = null;
      log(`rt: ${page} is ${own.title} (${own.year}), not ${r.title} (${r.year})`);
    }
  }
}

/* IMDb files a film's home-video extras (deleted scenes, featurettes, making-ofs, bloopers),
   audiobooks and the odd joke entry as "video" titles, and their votes can pass the bar. A video
   with no Wikipedia article and no critics' reviews is one of those rather than a film; a real
   direct-to-video film (DC's animated ones, say) has an article. */
export function isVideoExtra(type, row) {
  return type === 'video' && !row.wiki && row.mc == null && row.rt == null && row.rtN == null;
}

/* Genres held by only a handful of titles are noise in a filter list, and a
   title's tags read best most specific first. Anime is a filter of its own, so it always stays.
   A manga's come in order: who it is for, then AniList's most fitting first. */
export function tidy(rows) {
  const gn = {}, tn = {};
  for (const r of rows) {
    for (const g of r.genres || []) gn[g] = (gn[g] || 0) + 1;
    for (const t of r.tags || []) tn[t] = (tn[t] || 0) + 1;
  }
  for (const r of rows) {
    r.genres = (r.genres || []).filter((g) => gn[g] >= 8);
    const tags = (r.tags || []).filter((t) => tn[t] >= 3 || t === 'Anime');
    if (r.genres.includes(MANGA)) { r.tags = tags; continue; }
    tags.sort((a, b) => tn[a] - tn[b]);
    r.tags = tags.indexOf('Anime') < 12 ? tags.slice(0, 12) : [...tags.slice(0, 11), 'Anime'];
  }
}

/* ------------------------------------------------------- episode grids */
// Daily shows, soaps and long-running anime (hundreds of episodes a season) make no useful grid.
const GRID_MAX_SEASON = 60, GRID_MAX_EPISODES = 1200;

/**
 * One series' grid as the site keeps it (imdb.mjs loadEpisodeGrid gives { n, e, r, t }): a cell per
 * episode, a season's cells in episode order. A season missing a number or two (IMDb lacks that
 * episode) keeps its numbering with an empty cell (rating and title null); one numbered on from the
 * season before (23, 24 and so on) keeps its numbers in e. Null when the grid would say nothing.
 */
export function shapeGrid(g) {
  if (!g || !g.n || !g.n.length) return null;
  const count = g.e.reduce((a, l) => a + l.length, 0);
  const rated = g.r.reduce((a, l) => a + l.filter((v) => v != null).length, 0);
  if (rated < 2 || count > GRID_MAX_EPISODES) return null;
  const out = { n: g.n.slice(), r: [], t: [] }, e = [];
  g.e.forEach((nums, i) => {
    const last = nums[nums.length - 1];
    if (last <= nums.length + 3) {
      // In order with at most a few gaps: cell k is episode k.
      const r = new Array(last).fill(null), t = new Array(last).fill(null);
      nums.forEach((x, j) => { r[x - 1] = g.r[i][j]; t[x - 1] = g.t[i][j]; });
      out.r.push(r); out.t.push(t); e.push(0);
    } else {
      out.r.push(g.r[i].slice()); out.t.push(g.t[i].slice()); e.push(nums.slice());
    }
  });
  if (out.r.some((l) => l.length > GRID_MAX_SEASON)) return null;
  if (e.some(Boolean)) out.e = e;
  return out;
}

/** data/shows-episodes.json: { seriesId: grid }, a series to a line. */
function readEpisodes() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'shows-episodes.json'), 'utf8')); } catch { return {}; }
}

/**
 * Every listed series' episode grid, from the episodes step's cache, or as last written when this
 * run has none. Each series row gets epg = [seasons, rows], the grid's size, so its details can
 * keep room for it before it loads (and skip it where there is none).
 */
export function episodeGrids(shows) {
  const fresh = loadCache('imdb-episodes', null), prev = fresh ? null : readEpisodes();
  const out = {};
  for (const r of shows) {
    // Dragon Ball Z is one season of 291 episodes on IMDb, which makes no grid, but its dub has them by season.
    const g = [r.id, ...(r.was || [])].map((id) => (fresh ? shapeGrid(fresh[id]) : prev[id])).find(Boolean);
    r.epg = g ? [g.n.length, Math.max(...g.r.map((l) => l.length))] : null;
    if (g) out[r.id] = g;
  }
  log(`episode grids: ${Object.keys(out).length} of ${shows.length} series${fresh ? '' : ' (kept from the last run)'}`);
  return out;
}

/* ---------------------------------------------------------------- cast */

/**
 * Each listed film's or series' billed cast as the site keeps it, data/{kind}-credits.json:
 * { id: [[name, character, photo], ...] }. Who and as whom come from IMDb (the cast step's cache,
 * or as last written when this run has none); the photos from TMDB's credits (castphotos.mjs),
 * or the last ones where TMDB was not asked again.
 */
export function creditLists(kind, rows) {
  return mergeCredits(rows, loadCache('imdb-cast', null), loadCache('tmdb-cast'), readCredits(kind));
}
/** The credits as last written. */
export function readCredits(kind) {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `${kind}-credits.json`), 'utf8')); } catch { return {}; }
}
export function mergeCredits(rows, imdb, faces, prev) {
  const out = {};
  for (const r of rows) {
    const cast = (imdb ? imdb[r.id] : prev[r.id]) || [];
    if (!cast.length) continue;
    const had = new Map((prev[r.id] || []).map((c) => [c[0], c[2]]));
    out[r.id] = facesFor(cast.map((c) => (typeof c === 'string' ? [c, null] : c)), faces[r.id]?.c)
      .map(([name, role, photo]) => [name, role, photo || (faces[r.id] ? null : had.get(name) || null)]);
  }
  return out;
}

/* --------------------------------------------------------------- games */

const RULES = [
  ['Visual Novel', ['Visual Novel', 'Dating Sim', 'Otome']],
  ['Rhythm', ['Rhythm', 'Music']],
  ['Card & Board', ['Card Game', 'Deckbuilding', 'Board Game', 'Card Battler', 'Roguelike Deckbuilder']],
  ['Racing', ['Racing', 'Driving', 'Automobile Sim', 'Motorbike']],
  ['Sports', ['Sports', 'Football', 'Soccer', 'Basketball', 'Golf', 'Fishing', 'Skateboarding']],
  ['Fighting', ['Fighting', '2D Fighter', '3D Fighter', 'Martial Arts']],
  ['MMO', ['MMORPG', 'Massively Multiplayer', 'MMO']],
  ['Horror', ['Horror', 'Psychological Horror', 'Survival Horror', 'Lovecraftian', 'Zombies']],
  ['Survival', ['Survival', 'Open World Survival Craft', 'Survival Craft', 'Base Building', 'Crafting']],
  ['Metroidvania', ['Metroidvania']],
  ['Roguelike', ['Roguelike', 'Roguelite', 'Action Roguelike', 'Roguevania', 'Dungeon Crawler', 'Traditional Roguelike']],
  ['Platformer', ['Platformer', 'Precision Platformer', 'Puzzle Platformer', '2D Platformer', '3D Platformer']],
  ['Stealth', ['Stealth', 'Immersive Sim']],
  ['Shooter', ['Shooter', 'FPS', 'Third-Person Shooter', 'Twin Stick Shooter', 'Bullet Hell', "Shoot 'Em Up", 'Looter Shooter', 'Tactical Shooter', 'Battle Royale', 'Hero Shooter', 'Arena Shooter']],
  ['JRPG', ['JRPG']],
  ['RPG', ['RPG', 'Action RPG', 'CRPG', 'Tactical RPG', 'Party-Based RPG', 'Souls-like', 'Turn-Based RPG']],
  ['Strategy', ['Strategy', 'Turn-Based Strategy', 'RTS', 'Grand Strategy', '4X', 'Tower Defense', 'Wargame', 'Auto Battler', 'Turn-Based Tactics', 'MOBA']],
  ['Simulation', ['Simulation', 'Management', 'City Builder', 'Colony Sim', 'Farming Sim', 'Life Sim', 'Economy', 'Building', 'Flight', 'Space Sim', 'Sandbox']],
  ['Puzzle', ['Puzzle', 'Sokoban', 'Hidden Object', 'Word Game', 'Trivia', 'Logic', 'Match 3']],
  ['Mystery', ['Detective', 'Mystery', 'Point & Click', 'Investigation']],
  ['Adventure', ['Adventure', 'Interactive Fiction', 'Walking Simulator', 'Choose Your Own Adventure', 'Open World']],
  ['Action', ['Action', 'Hack and Slash', 'Arcade', 'Character Action Game', "Beat 'em up"]],
];
/* A searched Wikipedia article only counts if its title is the game's title
   (ignoring a trailing "(video game)"); otherwise the art is someone else's. */
const EDITION_WORDS = new Set(('hd remaster remastered definitive edition reborn remake remade complete goty game of the year ' +
  'enhanced deluxe director directors cut redux special anniversary ultimate gold final collection trilogy classic reloaded vr').split(' '));
export function articleMatches(article, title) {
  const a = fold(String(article).replace(/\s*\([^)]*\)\s*$/, ''));
  const t = fold(title);
  if (!a || !t) return false;
  if (a === t) return true;
  // A longer name may only add edition words ("Sniper Elite V2 Remastered"), never a number or subtitle.
  const extra = t.startsWith(a + ' ') ? t.slice(a.length + 1) : a.startsWith(t + ' ') ? a.slice(t.length + 1) : null;
  return extra != null && extra.split(' ').every((w) => EDITION_WORDS.has(w));
}

/** Whether a title and Steam's name for its id can be the same game: one name inside the other, or
    half the words of the shorter one shared, numbers and edition words aside. (Names in another
    script leave nothing to compare, and pass.) */
export function sameGame(title, name) {
  const a = fold(plainTitle(title)), b = fold(plainTitle(name));
  const x = a.replace(/ /g, ''), y = b.replace(/ /g, '');
  if (!x || !y || x.includes(y) || y.includes(x)) return true;
  const words = (s) => new Set(s.split(' ').filter((w) => !EDITION_WORDS.has(w) && !/^(and|in|to|for|on|s|[ivx]+|\d{1,2})$/.test(w)));
  const p = words(a), q = words(b);
  const shared = [...p].filter((w) => q.has(w)).length;
  return shared > 0 && shared / Math.min(p.size, q.size) >= 0.5;
}

/**
 * One Steam game listed under two names ("GRID" and "GRID (2019)") made one entry: the one with a
 * Metacritic page, else the one named as Steam names it, else the longer name, with whatever only
 * the other had. Editions with a page each (Nioh, Nioh: Complete Edition) stay apart.
 */
export function oneEntryEach(rows, names = {}) {
  const groups = new Map();
  for (const r of rows) if (r.steamId) groups.set(r.steamId, [...(groups.get(r.steamId) || []), r]);
  const gone = new Set();
  for (const [id, list] of groups) {
    if (list.length < 2) continue;
    const as = (r) => fold(r.title) === fold(plainTitle(names[id] || ''));
    const [keep, ...rest] = list.slice().sort((a, b) => (b.mc != null) - (a.mc != null) || as(b) - as(a) || b.title.length - a.title.length);
    for (const r of rest) {
      if (r.mc != null) continue;
      for (const [k, v] of Object.entries(r)) if (keep[k] == null && v != null && k !== 'id') keep[k] = v;
      gone.add(r);
    }
  }
  return rows.filter((r) => !gone.has(r));
}

/** A new game's shelf genre: that of its most-voted tag that has one. */
export function classifyGame(tags) {
  for (const t of tags || []) {
    for (const [name, keys] of RULES) if (keys.includes(t)) return name;
  }
  return null;
}
/**
 * A game's cover. On Steam, its upright one (null where the page makes the address from the id
 * itself), else Metacritic's upright one, else Steam's wide header, else whatever Metacritic has. Not on Steam, the box art of its
 * Wikipedia article, else Metacritic's cover, else whatever the article had: a logo, or a picture
 * from Commons, which has no box art.
 */
export function gameArt({ appId, art, wiki, page, had }) {
  const made = (u) => (u && /\/apps\/\d+\/(library_600x900|header)\.jpg$/.test(u) ? null : u || null);
  if (appId) {
    if (!art) return had || null;
    if (!art.lib && page && (page.tall || !art.header)) return page.pic;
    return made(art.lib || art.header);
  }
  const boxed = (u) => u && !/logo|wordmark|icon|\/commons\/|\.svg/i.test(u);
  return boxed(wiki) ? wiki : boxed(had) ? had : page?.pic || wiki || had || null;
}

export function mergeGames(prevGames, { newApps = [] } = {}) {
  const reviews = loadCache('steam-reviews');
  const tags = loadCache('steam-tags');
  const details = loadCache('steam-details');
  const movies = loadCache('steam-movies');
  const wds = loadCache('wikidata-steam');
  const mcg = loadCache('mc-games');
  const mcUser = loadMcUsers();
  const gimg = loadCache('images-games');
  const assets = loadCache('steam-assets');
  const links = loadCache('steam-links');
  const rows = [];
  // An id Steam knows as another game (Bulletstorm once had Hades' id, and so its score).
  const wrongId = (p) => Boolean(p.steamId && reviews[p.steamId]?.name && !sameGame(p.title, reviews[p.steamId].name));
  const linked = prevGames.filter((p) => p.steamId && !wrongId(p));
  const seenSteam = new Set(linked.map((p) => p.steamId)), scoredAs = new Set(linked.filter((p) => p.mc != null).map((p) => p.steamId));
  const freshMc = (row) => {
    const keys = [row.id, slugify(row.title) + '|' + (row.steamId || ''), row.steamId ? 'steam:' + row.steamId : null].filter(Boolean);
    for (const k of keys) if (mcg[k] && !mcg[k].none) return mcg[k];
    return null;
  };

  const finish = (row) => {
    const appId = row.steamId;
    const sr = appId && reviews[appId];
    if (sr && sr.score != null && sr.n >= 50) { row.steam = sr.score; row.steamN = sr.n; }
    const tg = appId && tags[appId];
    // Without fresh Steam tags, earlier tags are put through the same list (it may have been renamed since).
    row.tags = tg && tg.tags && tg.tags.length ? gameTags(tg.tags)
      : (row.tags || []).map((t) => (GAME_NAMES.has(t) ? t : GAME_BY_STEAM.get(t))).filter(Boolean);
    const w = appId && wds[appId];
    if (w && w.wiki) row.wiki = w.wiki;
    const f = freshMc(row);
    const article = gimg[row.id]?.img && articleMatches(gimg[row.id].wiki, row.title) ? gimg[row.id].img.split('?')[0] : null;
    row.img = gameArt({ appId, art: appId && assets[appId], wiki: article, page: f && f.cover, had: row.img });
    if (f && f.score != null) { row.mc = f.score; row.mcN = f.n || null; row.mcSlug = f.slug || null; }
    // A game Steam gives no release date (not sold there, or delisted): Metacritic's (on PC first).
    if (!row.day && f && f.day) row.day = f.day;
    // Metacritic's users (on PC where the game is sold there), once checked for this page.
    const u = row.id && mcUser[row.id];
    if (u && u.slug === row.mcSlug) { row.mcu = u.none ? null : u.score; row.mcuN = u.none ? null : u.n; }
    return row;
  };

  for (const p of prevGames) {
    // Another game's id goes, with all that came with it; the entry takes its own id back below if
    // the game is a popular one.
    const wrong = wrongId(p);
    if (wrong) log(`games: ${p.title} had the Steam id of ${reviews[p.steamId].name}`);
    const g = wrong ? { ...p, steamId: null, steam: null, steamN: null, tags: [], img: null, day: null, wiki: null, free: null } : { ...p };
    // Its page on Steam, found by name (game-links.mjs), unless another scored entry has that one.
    // (One that Metacritic has not scored is the same game under Steam's name: oneEntryEach.)
    const link = !g.steamId && links[g.id]?.appId;
    if (link && !scoredAs.has(link)) { g.steamId = link; seenSteam.add(link); scoredAs.add(link); }
    rows.push(finish({
      id: g.id, title: plainTitle(g.title), year: g.year, genres: g.genres,
      steamId: g.steamId || null,
      mc: g.mc ?? null, mcN: g.mcN ?? null, mcu: g.mcu ?? null, mcuN: g.mcuN ?? null, mcSlug: g.mcSlug ?? null,
      steam: g.steam ?? null, steamN: g.steamN ?? null,
      ign: g.ign ?? null, ignUrl: g.ignUrl ?? null,
      tags: g.tags || [], wiki: g.wiki || null, img: g.img || null, free: g.free || null,
      blurb: g.blurb || null,
      // Steam's release date (gametrailers.mjs asks for it with the trailers), else the last one known.
      day: (g.steamId && movies[g.steamId]?.day) || g.day || null,
    }));
  }

  const byTitle = new Map(rows.map((r) => [fold(r.title), r]));
  for (const a of newApps) {
    if (seenSteam.has(a.appId)) continue;
    const d = details[a.appId];
    if (!d || d.missing || d.type !== 'game' || d.comingSoon || d.adult) continue;
    const tg = tags[a.appId];
    seenSteam.add(a.appId);
    // Already listed without a Steam id: give that entry the id rather than adding a twin.
    const same = byTitle.get(fold(plainTitle(d.name)));
    if (same && (!same.steamId || !same.year || !d.year || Math.abs(same.year - d.year) <= 1)) {
      if (!same.steamId) { same.steamId = a.appId; finish(same); }
      continue;
    }
    rows.push(finish({
      id: null, title: plainTitle(d.name), year: d.year,
      genres: [classifyGame(tg?.tags) || 'Action'], steamId: a.appId,
      free: d.isFree || null, day: movies[a.appId]?.day || d.day || null,
    }));
  }

  // A game with no score that traces to a source is not shown, and one game
  // listed twice (same title, same year) keeps its better-attested entry.
  const best = new Map();
  for (const r of rows.filter((x) => x.mc != null || x.steam != null)) {
    const k = fold(r.title) + '|' + (r.year || '');
    const o = best.get(k);
    if (!o || (r.steamN || 0) + (r.mc != null ? 1e9 : 0) > (o.steamN || 0) + (o.mc != null ? 1e9 : 0)) best.set(k, r);
  }
  const kept = oneEntryEach([...best.values()], Object.fromEntries(Object.entries(reviews).map(([id, r]) => [id, r.name])));
  const taken = new Set(kept.filter((r) => r.id).map((r) => r.id));
  for (const r of kept) {
    if (r.id) continue;
    // Titles in non-Latin scripts slugify to nothing; the Steam id is always there.
    let id = slugify(r.title) || 'steam-' + r.steamId;
    if (taken.has(id)) id += '-' + (r.year || r.steamId);
    taken.add(id);
    r.id = id;
  }
  log(`games ${kept.length} (dropped ${rows.length - kept.length} with no verifiable score): mc ${kept.filter((r) => r.mc != null).length}, mc users ${kept.filter((r) => r.mcu != null).length}, steam ${kept.filter((r) => r.steam != null).length}`);
  return kept;
}

/* --------------------------------------------------------------- books */

/* Open Library subjects, as evidence for a book's genre. Listopia lists are
   fan-voted, so a list's genre is only a prior: Harry Potter turns up on
   travel lists. The genre with the most supporting subjects wins. */
const SUBJECT_GENRES = [
  ['Graphic Novels', /graphic novel|comic book|comics \(graphic/i],
  ['Manga & Comics', /manga/i],
  ['Children & Middle Grade', /juvenile fiction|juvenile literature|children's (stories|fiction|literature)|picture books/i],
  ['Young Adult', /young adult|teen fiction/i],
  ['Horror', /horror|ghost stories|supernatural/i],
  ['Science Fiction', /science fiction|dystopia|space opera|time travel/i],
  ['Fantasy', /fantasy|magic|wizards|dragons|witches|elves/i],
  ['Romance', /romance|love stories/i],
  ['Crime & Detective', /detective|crime|murder|police/i],
  ['Mystery & Thriller', /thriller|suspense|mystery|espionage/i],
  ['Historical Fiction', /historical fiction/i],
  ['Poetry & Essays', /poetry|poems|essays/i],
  ['Memoir & Biography', /biography|autobiograph|memoir/i],
  ['History & Politics', /^history|\bhistory\b|politic|world war/i],
  ['Science & Nature', /popular science|natural history|biology|physics|evolution|ecology|astronomy|neuroscience/i],
  ['Philosophy & Psychology', /philosophy|psychology/i],
  ['Business & Self-Help', /self-help|success|business|management|personal development|leadership/i],
  ['Health & Wellbeing', /health|diet|nutrition|wellness|meditation/i],
  ['Travel & Food', /travel|cooking|cookery|food/i],
  ['Art, Music & Film', /\bart\b|music|motion pictures|film/i],
];
const NONFICTION = new Set(['Memoir & Biography', 'History & Politics', 'Science & Nature', 'Philosophy & Psychology',
  'Business & Self-Help', 'Health & Wellbeing', 'Travel & Food', 'Art, Music & Film']);
export function bookGenre(listGenre, subjects) {
  if (!subjects || !subjects.length) return listGenre;
  // A novel about politics is still a novel: fiction subjects rule out the non-fiction shelves.
  const fiction = subjects.some((x) => /fiction|novel/i.test(x) && !/non-?fiction/i.test(x));
  const hits = SUBJECT_GENRES.filter(([g]) => !(fiction && NONFICTION.has(g)))
    .map(([g, re]) => [g, subjects.filter((x) => re.test(x)).length]);
  const own = hits.find(([g]) => g === listGenre);
  const best = hits.reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
  if (!best[1]) return listGenre;
  // Classics and Literary Fiction have no subject test, so overruling one takes real evidence.
  if (!own) return best[1] >= 2 ? best[0] : listGenre;
  return own[1] >= best[1] ? listGenre : best[0];
}
const mainTitle = (t) => fold(String(t).split(/[:(]|,\s*(?:volume|vol|or)\b|\s+vol(?:ume)?\.?\s*\d/i)[0]);
/** What a book is told from others by: its name without subtitle or volume, and its author. */
const work = (b) => mainTitle(b.title) + '|' + fold(b.author || '');
/** The volume a title names ("Naruto, Vol. 11: Impassioned Efforts" is 11), or 0. */
export const volume = (t) => Number((String(t).match(/\bvol(?:ume)?\.?\s*0*(\d+)/i) || String(t).match(/#(\d+)/) || [])[1]) || 0;
/** The listed later volumes a series' first one takes the place of (Naruto was here by its 11th alone); none if it has an earlier entry. */
export function laterVolumes(book, rows) {
  if (volume(book.title) !== 1) return [];
  const same = rows.filter((r) => work(r) === work(book));
  return same.every((r) => volume(r.title) > 1) ? same : [];
}
/** The year a book came out: the earliest known. Open Library's, or the one on file, is often a later
    edition's (Charlotte's Web, 1979); Goodreads' "First published" is the book's own. */
export function bookYear(day, ...years) {
  const known = [Number(String(day || '').slice(0, 4)), ...years].filter(Boolean);
  return known.length ? Math.min(...known) : null;
}
// Books whose date on Goodreads is another book's, or a year out: { id: the year it did come out }, looked up by hand.
const FIRST = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh', 'first-published.json'), 'utf8'));
/** What a book's own Goodreads page said, by the page's id, once it has been read with its shelves. */
export function grPage(gr) {
  const pages = new Map(Object.values(gr).filter((g) => g.id && g.rating && g.genres?.length).map((g) => [g.id, g]));
  return (b) => pages.get(b.gr) || null;
}
/** An author as Goodreads has them, without its doubled spaces ("Stephen  King") and full-width letters. */
export const authorName = (a) => String(a || '').replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\s+/g, ' ').trim();
// Shelved as manga by some of Goodreads' readers, but a Canadian comic and a novel.
const NOT_MANGA = new Set(['scott-pilgrims-precious-little-life-omalley', 'all-you-need-is-kill-sakurazaka']);


/** Each book's cover kept with the site (covers/), named by its source; until there is one, the site asks Open Library. */
export function setCoverFiles(rows) {
  const grCovers = loadCache('gr-covers'), misses = loadCache('cover-misses'), colours = loadCache('cover-colours');
  for (const r of rows) {
    const stem = coverStem(r, grCovers, misses);
    // A cover not kept yet (a new edition's, say) leaves the one the book had standing in.
    r.cv = stem && fs.existsSync(coverFile(stem)) ? stem : r.cv && fs.existsSync(coverFile(r.cv)) ? r.cv : null;
    // Its average colour, shown while the picture loads.
    r.cc = (r.cv && colours[r.cv]) || null;
  }
  log(`books: ${rows.filter((r) => r.cv).length} covers served with the site, ${rows.filter((r) => !r.cv && r.cover).length} still from Open Library, ${rows.filter((r) => !r.cv && !r.cover).length} without one`);
}

/**
 * A manga's genres and themes in the words of its own shelf (taxonomy.mjs): as AniList has them (about); before
 * they have been read there, those it had (had: its row before); Goodreads' for one AniList does not have.
 */
export function mangaKinds(row, about, had) {
  const own = (r) => (r.genres || []).filter((g) => g !== MANGA), now = about && mangaWords(about);
  const { genres, tags } = now?.genres.length ? now : had && inMangaWords(own(had), had.tags) ? { genres: own(had), tags: had.tags || [] } : mangaWordsOfBook(own(row), row.tags);
  return { genres: [MANGA, ...genres], tags };
}

export function mergeBooks(prevBooks) {
  const gr = loadCache('goodreads');
  const ol = { ...loadCache('ol-covers'), ...loadCache('openlibrary') };
  const editions = loadCache('ol-editions');
  const key = bookKey, page = grPage(gr);
  const rows = [];
  let fresh = 0, kept = 0, dropped = 0;
  for (const b of prevBooks) {
    const k = key(b);
    const g = gr[k];
    const row = {
      id: b.id, title: b.title, author: b.author, year: b.year, genres: b.genres,
      rating: b.rating ?? null, ratings: b.ratings ?? null, isbn: b.isbn || null, gr: b.gr || null,
      cover: ol[k]?.cover || b.cover || null,
      blurb: b.blurb || null,
      cv: b.cv || null,   // replaced by setCoverFiles, which keeps it while a new cover is on its way
      was: b.was || null, wasGr: b.wasGr || null,   // ids of entries it took in (a series' later volumes), here and on Goodreads
      ...fanScores(null, b),   // set below, for manga
      day: b.day || null,   // when it first came out (Goodreads' "First published"), for Newest within a year
    };
    if (g && g.rating) { row.rating = g.rating; row.ratings = g.count; row.gr = g.id || row.gr; row.isbn = g.isbn || row.isbn; if (g.pub) row.day = g.pub; fresh++; }
    else if (row.rating != null) kept++;
    else { dropped++; continue; }
    row.year = row.year == null ? bookYear(row.day, ol[k]?.year) : row.year < 0 ? row.year : bookYear(row.day, row.year);
    // Goodreads' own shelves decide genres and tags once a book has been read from its page.
    const shelves = g?.genres?.length ? g.genres : null;
    row.genres = bookGenres(shelves, row.genres).filter((g) => g !== MANGA || !NOT_MANGA.has(row.id));
    // Without shelves this run, earlier tags stand: they may have come from shelves.
    row.tags = shelves ? bookTags(shelves, ol[k]?.subjects) : b.tags?.length ? b.tags : bookTags(null, ol[k]?.subjects);
    // The verified edition's own cover beats the work's default, which may be a translation.
    if (row.isbn && editions[row.isbn]?.cover) row.cover = editions[row.isbn].cover;
    rows.push(row);
  }
  // New books from Goodreads' genre lists: 10,000+ ratings, rating read off Goodreads.
  const lists = loadCache('goodreads-lists', { books: {} }).books;
  const haveGr = new Set(rows.map((r) => r.gr).filter(Boolean));
  const haveKey = new Set(rows.map(key));
  // "Just Mercy" and "Just Mercy: A Story of Justice and Redemption" are one book.
  const haveMain = new Set(rows.map(work));
  // Goodreads counts ratings per work, so one author with the same count is the same
  // book under another title (Philosopher's Stone and Sorcerer's Stone).
  const counts = new Map();
  const noteCount = (r) => { const a = fold(r.author || ''); if (!counts.has(a)) counts.set(a, []); counts.get(a).push(r.ratings || 0); };
  rows.forEach(noteCount);
  const sameWork = (author, n) => (counts.get(fold(author || '')) || []).some((c) => c && Math.abs(c - n) / n < 0.01);
  let added = 0;
  // A series is listed once, so by its first volume where the lists have it.
  for (const b of Object.values(lists).sort((x, y) => volume(x.title) - volume(y.title))) {
    if (b.count < 10000 || haveGr.has(b.gr)) continue;
    // Manga is listed below; what else is on its lists is told by its page, once that has been read.
    const title = b.genre === MANGA ? shelfTitle(b.title) : b.title.replace(/\s*\([^()]*#[\d.]+\)\s*$/, '').trim();
    if (b.genre === MANGA) { const p = page(b); if (!p || bookGenres(p.genres, []).includes(MANGA)) continue; }
    const row = { title, author: b.author, genres: [b.genre], rating: b.rating, ratings: b.count, gr: b.gr };
    const k = key(row);
    const main = work(row), later = laterVolumes(row, rows);
    if (haveKey.has(k) || (haveMain.has(main) && !later.length) || sameWork(b.author, b.count) || /box set|boxed set|collection set|books? \d+-\d+/i.test(title)) continue;
    for (const r of later) { rows.splice(rows.indexOf(r), 1); (row.was = row.was || []).push(r.id, ...(r.was || [])); }
    const g = gr[k];
    const shelves = g?.genres?.length && g.id === b.gr ? g.genres : null;
    row.genres = bookGenres(shelves, [bookGenre(b.genre, ol[k]?.subjects)]);
    row.tags = bookTags(shelves, ol[k]?.subjects);
    if (g && g.rating && g.id === b.gr) { row.rating = g.rating; row.ratings = g.count; row.isbn = g.isbn || null; row.day = g.pub || null; }
    row.year = bookYear(row.day, ol[k]?.year);
    row.cover = ol[k]?.cover || null;
    if (row.isbn && editions[row.isbn]?.cover) row.cover = editions[row.isbn].cover;
    row.id = slugify(title) ? slugify(title + ' ' + (b.author || '').split(' ').pop()) : 'gr-' + b.gr;
    rows.push(row);
    haveGr.add(b.gr); haveKey.add(k); haveMain.add(main); noteCount(row);
    added++;
  }

  added += listManga(rows, mangaFound(lists, page, likedManga()), (b, p) => {
    const k = key(b), row = { title: b.title, author: b.author, genres: bookGenres(p.genres, []), tags: bookTags(p.genres, null),
      rating: p.rating, ratings: p.count, gr: b.gr, isbn: p.isbn || null, day: p.pub || null, year: bookYear(p.pub, p.pub ? null : ol[k]?.year), cover: null };
    row.id = slugify(`${b.title} ${b.author.split(' ').pop()}`);
    // One looked up by name: its other editions, and the scores of the entry it was found by.
    if (b.liked) Object.assign(row, { wasGr: b.grs }, b.fans);
    // Goodreads dates many by the English edition: Summertime Rendering by 2022, not 2017.
    if (b.y && (!row.year || row.year - b.y > 2)) row.year = b.y;
    return row;
  }).length;

  // The same book listed twice keeps its better-attested entry, under a unique id.
  const byKey = new Map();
  for (const r of rows) {
    const k = key(r);
    if (!byKey.has(k) || (r.ratings || 0) > (byKey.get(k).ratings || 0)) byKey.set(k, r);
  }
  const out = [...byKey.values()];
  const fans = loadFans(), before = new Map(prevBooks.map((b) => [b.id, b]));
  for (const r of out) {
    const manga = r.genres.includes(MANGA), f = manga ? fans(r.id, 'manga') : {};
    r.author = authorName(r.author);
    Object.assign(r, fanScores(f, r), manga ? mangaKinds(r, f?.about, before.get(r.id)) : {});
  }
  for (const r of out) if (FIRST[r.id]) { r.year = FIRST[r.id]; if (Number(String(r.day || '').slice(0, 4)) !== r.year) r.day = null; }
  tidy(out);
  const ids = new Set();
  for (const r of out) { while (ids.has(r.id)) r.id += '-' + (r.year || 'b'); ids.add(r.id); }
  setCoverFiles(out);
  log(`books ${out.length}: ${fresh} confirmed on Goodreads now, ${kept} confirmed earlier, ${added} added from Goodreads lists, ${dropped} dropped as unverifiable, ${rows.length - out.length} duplicates merged`);
  return out;
}
