/* IMDb's official bulk datasets (datasets.imdbws.com): the backbone of the
   film and series catalogues. They give every title's type, year, runtime,
   genres, rating and vote count, so inclusion and the IMDb score are both
   taken straight from the source. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { IMDB_DIR, UA, log } from './lib.mjs';

const BASE = 'https://datasets.imdbws.com/';
export const FILM_TYPES = new Set(['movie', 'tvMovie', 'video']);
export const SERIES_TYPES = new Set(['tvSeries', 'tvMiniSeries']);
/* Anime's films made for television, and those IMDb files as shorts though they run 40 minutes or
   more (Dragon Ball Z: Dead Zone), count as films too. */
export const animeFilm = (type, runtime) => type === 'tvSpecial' || (type === 'short' && runtime >= 40);

/* Download a dataset unless today's copy is already on disk. */
export async function ensure(name, maxAgeHours = 20) {
  const file = path.join(IMDB_DIR, name + '.tsv.gz');
  fs.mkdirSync(IMDB_DIR, { recursive: true });
  try {
    const age = (Date.now() - fs.statSync(file).mtimeMs) / 3.6e6;
    if (age < maxAgeHours) return file;
  } catch {}
  log(`downloading ${name}`);
  const res = await fetch(BASE + name + '.tsv.gz', { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(file + '.part'));
  fs.renameSync(file + '.part', file);
  return file;
}

async function* rows(file) {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  let first = true;
  for await (const line of rl) {
    if (first) { first = false; continue; }
    yield line.split('\t');
  }
}

const val = (s) => (s === '\\N' || s === undefined ? null : s);

/** Season and episode counts for the given series ids. */
export async function loadEpisodes(ids) {
  const file = await ensure('title.episode');
  const out = new Map();
  for await (const [, parent, season] of rows(file)) {
    if (!ids.has(parent)) continue;
    const rec = out.get(parent) || { seasons: 0, eps: 0 };
    const s = Number(season);
    if (s > rec.seasons && s < 200) rec.seasons = s;
    rec.eps++;
    out.set(parent, rec);
  }
  return out;
}

/* An episode's title, or '' for one that only numbers it ("Episode #1.3", "Episode dated 4 May 2005"). */
const NUMBERED = /^(episode\s*#?\s*[\d.]+|episode dated\b.*|ep(isode)?\.?\s*\d+)$/i;
export const episodeTitle = (s) => (s && !NUMBERED.test(s.trim()) ? s.trim() : '');

/**
 * Every numbered episode of the given series with its IMDb rating (null before it has one) and
 * title, for the grid in a series' details:
 * { seriesId: { n: [season, ...], e: [[episode, ...] per season], r: [[rating, ...]], t: [[title, ...]] } }.
 * Specials (season or episode 0, or none) are left out.
 */
export async function loadEpisodeGrid(ids) {
  const eps = new Map();
  for await (const [id, parent, season, episode] of rows(await ensure('title.episode'))) {
    if (!ids.has(parent)) continue;
    const s = Number(season), e = Number(episode);
    if (!(s >= 1 && s < 200 && e >= 1 && e < 10000)) continue;
    eps.set(id, [parent, s, e]);
  }
  const rating = new Map();
  for await (const [id, avg] of rows(await ensure('title.ratings'))) if (eps.has(id)) rating.set(id, Number(avg));
  const name = new Map();
  for await (const [id, type, primary] of rows(await ensure('title.basics'))) {
    if (type === 'tvEpisode' && eps.has(id) && episodeTitle(primary)) name.set(id, episodeTitle(primary));
  }
  const bySeries = new Map();
  for (const [id, [parent, s, e]] of eps) {
    const list = bySeries.get(parent) || [];
    list.push([s, e, rating.get(id) ?? null, name.get(id) || '']);
    bySeries.set(parent, list);
  }
  const out = {};
  for (const [parent, list] of bySeries) {
    list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const g = { n: [], e: [], r: [], t: [] };
    for (const [s, e, r, t] of list) {
      if (g.n[g.n.length - 1] !== s) { g.n.push(s); g.e.push([]); g.r.push([]); g.t.push([]); }
      const i = g.n.length - 1;
      // The same number twice (an episode listed twice) keeps the rated one.
      if (g.e[i][g.e[i].length - 1] === e) { if (r != null && g.r[i][g.r[i].length - 1] == null) { g.r[i][g.r[i].length - 1] = r; g.t[i][g.t[i].length - 1] = t; } continue; }
      g.e[i].push(e); g.r[i].push(r); g.t[i].push(t);
    }
    out[parent] = g;
  }
  log(`episodes: ${eps.size} across ${Object.keys(out).length} series, ${rating.size} rated`);
  return out;
}

/* Who counts as cast: actors, actresses, and people as themselves (documentaries, talk shows). */
const CAST = new Set(['actor', 'actress', 'self']);

/**
 * The billed cast of each of the given titles, in IMDb's billing order, up to `max`:
 * { titleId: [[name, character], ...] }, the character null where IMDb names none. A name two
 * people in the cast share carries the year one of them was born ("Chris Evans (1981)"), so a
 * click on it finds one person's titles, not both.
 */
export async function loadCast(ids, { max = 10 } = {}) {
  const cast = new Map(), people = new Map();
  for await (const [id, , nconst, category, , roles] of rows(await ensure('title.principals'))) {
    if (!ids.has(id) || !CAST.has(category)) continue;
    const list = cast.get(id) || [];
    if (list.length >= max || list.some((c) => c[0] === nconst)) continue;
    list.push([nconst, character(roles)]);
    cast.set(id, list);
    people.set(nconst, null);
  }
  for await (const [nconst, name, born] of rows(await ensure('name.basics'))) {
    if (people.has(nconst) && name) people.set(nconst, [name, val(born)]);
  }
  const out = castNames(cast, people);
  log(`cast: ${Object.keys(out).length} titles, ${people.size} people`);
  return out;
}

/** IMDb's characters cell (["Andy Dufresne"], or \N): the first role it names, or null. */
export function character(cell) {
  if (!val(cell)) return null;
  try {
    const l = JSON.parse(cell);
    return Array.isArray(l) && typeof l[0] === 'string' && l[0].trim() ? l[0].trim() : null;
  } catch { return null; }
}

/**
 * Titles' cast (Map titleId -> [[IMDb person id, character]]) by name, given people (Map id ->
 * [name, born]): { titleId: [[name, character], ...] }. A name that two of the people share gets
 * a birth year (or, without one, IMDb's id).
 */
export function castNames(cast, people) {
  const shared = new Map();
  for (const p of people.values()) if (p) shared.set(p[0], (shared.get(p[0]) || 0) + 1);
  const label = (n) => {
    const p = people.get(n);
    return !p ? null : shared.get(p[0]) > 1 ? `${p[0]} (${p[1] || n})` : p[0];
  };
  const out = {};
  for (const [id, list] of cast) {
    const named = list.map(([n, role]) => [label(n), role]).filter((c) => c[0]);
    if (named.length) out[id] = named;
  }
  return out;
}

/**
 * Every film and series with at least `minVotes` IMDb votes, or `animeVotes` for one that
 * `anime({ id, kind, genres })` says is anime (`likedVotes` if `liked({ id, title, original, year })`
 * says it is popular elsewhere), plus any title in `keep` (ids already in the catalogue), with
 * directors resolved to names.
 */
export async function loadImdb({ minVotes = 10000, animeVotes = minVotes, likedVotes = animeVotes, liked = () => false, anime = () => false, keep = new Set(), withCrew = true } = {}) {
  const ratingsFile = await ensure('title.ratings');
  const basicsFile = await ensure('title.basics');

  const ratings = new Map();
  for await (const [id, avg, votes] of rows(ratingsFile)) {
    ratings.set(id, [Number(avg), Number(votes)]);
  }
  log(`ratings: ${ratings.size} titles`);

  const titles = new Map();
  for await (const r of rows(basicsFile)) {
    const [id, type, primary, original, isAdult, start, end, runtime, genres] = r;
    const series = SERIES_TYPES.has(type), special = animeFilm(type, Number(runtime));
    if (!series && !special && !FILM_TYPES.has(type)) continue;
    const rt = ratings.get(id), votes = rt ? rt[1] : 0;
    if (!keep.has(id) && votes < Math.min(minVotes, animeVotes, likedVotes)) continue;
    if (isAdult === '1') continue;
    const g = val(genres) ? genres.split(',').filter((x) => x !== 'Adult') : [];
    const kind = series ? 'shows' : 'movies';
    if (!keep.has(id)) {
      if ((special || votes < minVotes) && !anime({ id, kind, genres: g })) continue;
      if (votes < Math.min(minVotes, animeVotes) && !liked({ id, title: primary, original, year: Number(start) })) continue;
    }
    titles.set(id, {
      id, type, kind,
      title: primary, original: original !== primary ? original : null,
      year: val(start) ? Number(start) : null,
      end: val(end) ? Number(end) : null,
      runtime: val(runtime) ? Number(runtime) : null,
      genres: g,
      imdb: rt ? rt[0] : null,
      votes: rt ? rt[1] : 0,
    });
  }
  log(`basics: ${titles.size} films and series selected`);

  if (withCrew) {
    const crewFile = await ensure('title.crew');
    const namesFile = await ensure('name.basics');
    const need = new Map();
    for await (const [id, directors] of rows(crewFile)) {
      const t = titles.get(id);
      if (!t || !val(directors)) continue;
      t.directorIds = directors.split(',').slice(0, 3);
      for (const n of t.directorIds) need.set(n, null);
    }
    for await (const [nid, name] of rows(namesFile)) {
      if (need.has(nid)) need.set(nid, name);
    }
    for (const t of titles.values()) {
      if (t.directorIds) t.directors = t.directorIds.map((n) => need.get(n)).filter(Boolean);
      delete t.directorIds;
    }
    log(`crew: ${need.size} directors named`);
  }
  return { titles, ratings };
}
