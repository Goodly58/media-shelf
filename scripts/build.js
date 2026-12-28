/* Build the site into _site/: every page from src/ templates, the search
   index, and a service worker versioned by a hash of everything it serves.

   Usage: node scripts/build.js */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const { pack, shelfFiles } = require('./pack.js');
const { SHELVES, FROM, shelve, ofShelf } = require('./shelves.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '_site');
const r = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
// The files in data/, and (KINDS) the site's shelves (scripts/shelves.js).
const SOURCES = ['games', 'books', 'movies', 'shows'];
const KINDS = SHELVES;
const THIS_YEAR = new Date().getFullYear();
const SITE = 'https://goodly58.github.io/media-shelf/';

/* ------------------------------------------------------------- inputs */
// SHELF_DATA_DIR builds from another copy of the data (used to preview a merge).
const DATA_DIR = process.env.SHELF_DATA_DIR || path.join(ROOT, 'data');
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), 'utf8'));
const DATA = shelve(Object.fromEntries(SOURCES.map((k) => [k, readData(k)])));

// The browser's own renderer (assets/app.js), run here so cards drawn at build time are
// exactly the ones the page draws. It needs only a few inert stand-ins for the DOM.
const Shelf = (() => {
  const noop = () => {};
  const ctx = {
    document: { addEventListener: noop, querySelector: () => null, documentElement: { getAttribute: noop, setAttribute: noop }, body: { getAttribute: () => null } },
    localStorage: { getItem: () => null, setItem: noop }, navigator: {}, location: { protocol: 'file:' }, setTimeout, clearTimeout,
  };
  ctx.window = ctx;
  vm.runInNewContext(r('assets/app.js'), ctx, { filename: 'assets/app.js' });
  return ctx.Shelf;
})();
const { icon, esc, weighted } = Shelf;
const LABEL = Object.fromEntries(KINDS.map((k) => [k, Shelf.KINDS[k].label]));
const PAGE = Object.fromEntries(KINDS.map((k) => [k, Shelf.KINDS[k].page]));

// The genre picker groups themes with the same taxonomy the data refresh tags titles with.
const TAXONOMY = require('./refresh/taxonomy.mjs').clientTaxonomy();
TAXONOMY.anime = TAXONOMY.shows;

/* -------------------------------------------------------------- build id */
const hashed = [
  ...fs.readdirSync(path.join(ROOT, 'assets')).map((f) => 'assets/' + f),
  ...fs.readdirSync(path.join(ROOT, 'src')).map((f) => 'src/' + f),
  'manifest.webmanifest', 'scripts/build.js', 'scripts/pack.js', 'scripts/shelves.js', 'scripts/refresh/taxonomy.mjs',
].sort();
const h = crypto.createHash('sha256');
for (const f of hashed) { h.update(f); h.update(fs.readFileSync(path.join(ROOT, f))); }
for (const k of SOURCES) h.update(fs.readFileSync(path.join(DATA_DIR, `${k}.json`)));
// The player's backup trailers, read only when the trailer feed opens.
const BACKUPS = ['movies', 'shows', 'games'].filter((k) => fs.existsSync(path.join(DATA_DIR, `${k}-trailers.json`)));
for (const k of BACKUPS) h.update(fs.readFileSync(path.join(DATA_DIR, `${k}-trailers.json`)));
// Each series' episodes and their ratings, a file per series, read when its details open.
const EPISODES = path.join(DATA_DIR, 'shows-episodes.json');
if (fs.existsSync(EPISODES)) h.update(fs.readFileSync(EPISODES));
// Each film's and series' billed cast, with photos: a file per title for its details, and the
// names of all of them, read when a name is followed or searched for.
const CREDITS = ['movies', 'shows'].filter((k) => fs.existsSync(path.join(DATA_DIR, `${k}-credits.json`)));
for (const k of CREDITS) h.update(fs.readFileSync(path.join(DATA_DIR, `${k}-credits.json`)));
let META = {};
try { META = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'meta.json'), 'utf8')); } catch {}
h.update(JSON.stringify(META));
const BUILD = h.digest('hex').slice(0, 10);

const lastData = SOURCES.map((k) => fs.statSync(path.join(DATA_DIR, `${k}.json`)).mtime).sort().pop();
const UPDATED = (process.env.SHELF_UPDATED ? new Date(process.env.SHELF_UPDATED) : lastData)
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/* ------------------------------------------------------- the shelves' files */
/* What the browser downloads (scripts/pack.js): each shelf's lists, versioned by their own content,
   so one that has not changed since someone's last visit is not downloaded again, and a small
   file per title for its details. */
const LISTS = {};
const TITLES = {};
const credits = Object.fromEntries(CREDITS.map((k) => [k, readData(`${k}-credits`)]));
const backups = Object.fromEntries(BACKUPS.map((k) => [k, readData(`${k}-trailers`)]));
for (const k of KINDS) {
  const { files, titles } = shelfFiles(k, DATA[k], ofShelf(k, DATA[k], credits));
  for (const [name, content] of Object.entries(files)) LISTS[name] = JSON.stringify(content);
  TITLES[k] = titles;
  if (FROM[k].some((f) => backups[f])) LISTS[`${k}-trailers`] = JSON.stringify(ofShelf(k, DATA[k], backups));
}

/* ---------------------------------------------------------------- scores */
const mean = (list, key) => { const v = list.map((x) => x[key]).filter((x) => x != null); return v.reduce((a, b) => a + b, 0) / (v.length || 1); };
const C = { movies: mean(DATA.movies, 'imdb'), shows: mean(DATA.shows, 'imdb'), books: mean(DATA.books, 'rating') };
const TOP = {
  movies: (x) => weighted(x.imdb, x.votes || 0, 25000, C.movies),
  shows: (x) => weighted(x.imdb, x.votes || 0, 15000, C.shows),
  games: (x) => (x.mc != null ? x.mc + 100 : x.steam != null ? x.steam * 0.9 : -1),
  books: (x) => weighted(x.rating, x.ratings || 0, 4000, C.books),
  anime: Shelf.fanTop, manga: Shelf.fanTop,
};
const fans = (x) => x.malN || 0;
const POP = { movies: (x) => x.votes || 0, shows: (x) => x.votes || 0, games: (x) => x.steamN || 0, books: (x) => x.ratings || 0, anime: fans, manga: fans };
// The score each catalogue shows on its cards by default, as catalog.js chooses it.
const BADGE = { movies: 'imdb', shows: 'imdb', games: 'mc', books: 'rating', anime: 'mal', manga: 'mal' };
// What stands in for it where a title has none.
const ELSE = { games: 'steam', anime: 'imdb', manga: 'rating' };
const badge = (kind, x) => Shelf.METRICS[BADGE[kind]].badge(x) || (ELSE[kind] ? Shelf.METRICS[ELSE[kind]].badge(x) : '');

/* ----------------------------------------------------------------- cards */
const imgUrl = (kind, x) => Shelf.imgUrl(kind, x);
// Wall and fan tiles are small, so Commons thumbnails come down a size.
const smallImg = (kind, x) => (imgUrl(kind, x) || '').replace('/330px-', '/250px-');
// Wikimedia sets cookies on every image it serves; an anonymous request keeps them out.
const anon = (url) => (/\.wikimedia\.org\//.test(url) ? ' crossorigin="anonymous"' : '');
const fb = (kind, x) => (Shelf.imgFallback(kind, x) ? ` data-fb="${esc(Shelf.imgFallback(kind, x))}"` : '');
const card = (kind, x, meta) => Shelf.cardHTML(kind, x, { href: `${PAGE[kind]}#${encodeURIComponent(x.id)}`, meta, badge: badge(kind, x) });
const metaOf = (kind, x) => (kind === 'books' || kind === 'manga' ? x.author
  : (Shelf.typeOf(kind, x) === 'movies' && Shelf.relLabel(x)) || Shelf.awardLine(x) || (x.film ? 'Film' : (x.genres || [])[0]));

const withArt = (kind) => (x) => Boolean(imgUrl(kind, x));
/* Best n titles passing `filter`. Titles with artwork are preferred; if too
   few have any yet, the row falls back to text covers rather than vanishing. */
function top(kind, n, filter, { strict = false } = {}) {
  const sorted = DATA[kind].filter((x) => (filter ? filter(x) : true)).sort((a, b) => TOP[kind](b) - TOP[kind](a));
  const art = sorted.filter(withArt(kind));
  return strict || art.length >= Math.min(n, 8) ? art.slice(0, n) : sorted.slice(0, n);
}

/* ------------------------------------------------------------ catalogues */
/* Each catalogue page arrives with its first screen drawn: the default list (top rated,
   no filters), its genre chips and its count, all as catalog.js draws them. The page keeps
   them when its data confirms the same list, so nothing moves when it comes alive. */
const FIRST = 30;
function firstScreen(kind) {
  const rows = DATA[kind];
  const list = rows.slice().sort((a, b) => TOP[kind](b) - TOP[kind](a)).slice(0, FIRST);
  const cards = list.map((x, i) => Shelf.cardHTML(kind, x, { meta: metaOf(kind, x), badge: badge(kind, x), fav: true, eager: i < 14, high: i < 7 })).join('');
  const count = {};
  for (const x of rows) for (const g of x.genres || []) count[g] = (count[g] || 0) + 1;
  const genres = Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b)).slice(0, 12);
  const chips = '<button class="chip" type="button" data-chip="" aria-pressed="true">All</button>' +
    genres.map((g) => `<button class="chip" type="button" data-chip="${esc(g)}" aria-pressed="false">${esc(g)}</button>`).join('');
  const key = BADGE[kind];
  const v = rows.map((x) => Shelf.METRICS[key].v(x)).filter((x) => x != null);
  const a = v.reduce((p, q) => p + q, 0) / (v.length || 1);
  const avg = !v.length ? '' : key === 'imdb' ? 'avg ★ ' + a.toFixed(1) : key === 'mc' ? 'avg Metascore ' + Math.round(a) : 'avg ★ ' + a.toFixed(2);
  const meta = `<span><b>${rows.length.toLocaleString('en-US')}</b> ${Shelf.KINDS[kind][rows.length === 1 ? 'one' : 'many']}${avg ? ' · ' + avg : ''}</span>` +
    `<button class="link-btn" id="surprise">${icon('shuffle', 'sm')} Surprise me</button>`;
  // Anime is series and films: a switch beside the heading lists one or the other.
  const films = rows.filter((x) => x.film).length;
  const types = kind !== 'anime' ? '' : '<div class="toggle2" id="types" role="group" aria-label="Series or films">' +
    [['', 'All'], ['series', 'Series', rows.length - films], ['films', 'Films', films]].map(([v, l, n]) =>
      `<button type="button" data-type="${v}" aria-pressed="${!v}">${l}${n ? `<small>${n.toLocaleString('en-US')}</small>` : ''}</button>`).join('') + '</div>';
  return { cards, chips, meta, types };
}

/* ------------------------------------------------------------------ home */
function wallRow(items) {
  // The first screenful loads straight away, the rest as the row drifts into view.
  const cells = items.map(([kind, x], i) => `<img src="${esc(smallImg(kind, x))}" alt=""${anon(smallImg(kind, x))}${fb(kind, x)}${i >= 4 ? ' loading="lazy"' : ''} decoding="async" referrerpolicy="no-referrer" onerror="Shelf.imgFail(this)">`).join('');
  return `<div class="wall-row">${cells}${cells}</div>`;
}
function homePage() {
  const filmTop = top('movies', 18, (x) => x.votes > 400000, { strict: true });
  const showTop = top('shows', 18, (x) => x.votes > 150000, { strict: true });
  const mixed = {
    games: top('games', 5, (x) => x.steamId && x.steamN > 50000, { strict: true }),
    books: top('books', 5, (x) => x.ratings > 200000, { strict: true }),
    anime: top('anime', 4, (x) => fans(x) > 1000000, { strict: true }),
    manga: top('manga', 4, (x) => fans(x) > 200000, { strict: true }),
  };
  const mix = [];
  for (let i = 0; i < 5; i++) for (const k of Object.keys(mixed)) if (mixed[k][i]) mix.push([k, mixed[k][i]]);
  const wall = wallRow(filmTop.map((x) => ['movies', x])) + wallRow(showTop.map((x) => ['shows', x])) + wallRow(mix);

  const blurb = { games: 'Metacritic and Steam', books: 'Goodreads', movies: 'IMDb, Metacritic, Rotten Tomatoes', shows: 'IMDb, Metacritic, Rotten Tomatoes', manga: 'MyAnimeList, AniList, Goodreads', anime: 'MyAnimeList, AniList, IMDb' };
  const shelves = KINDS.map((k) => {
    const fan = top(k, 3, (x) => POP[k](x) > 0, { strict: true }).map((x) => `<img src="${esc(smallImg(k, x))}" alt=""${anon(smallImg(k, x))}${fb(k, x)} loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="Shelf.imgFail(this)">`).join('');
    return `<a class="shelf" href="${PAGE[k]}" style="--k:var(--k-${k})"><div class="fan" aria-hidden="true">${fan}</div><h2>${LABEL[k]}</h2><p>${blurb[k]}</p></a>`;
  }).join('');

  const row = (title, kind, items, href) => `<section class="rowsec" style="--k:var(--k-${kind || 'movies'})">` +
    `<div class="rowsec-h"><h2>${kind ? '<span class="dot"></span>' : ''}${esc(title)}</h2>${href ? `<a href="${href}">See all${icon('chevR', 'sm')}</a>` : ''}</div>` +
    `<div class="scroller"><button class="scroll-btn l" type="button" aria-label="Scroll left" hidden>${icon('chevL')}</button>` +
    `<div class="scroll-row">${items.join('')}</div>` +
    `<button class="scroll-btn r" type="button" aria-label="Scroll right">${icon('chevR')}</button></div></section>`;

  const fresh = [];
  const recent = {};
  const known = { books: 5000, games: 3000, manga: 5000, anime: 100000 };
  for (const k of KINDS) recent[k] = top(k, 6, (x) => x.year >= THIS_YEAR && POP[k](x) > (known[k] || 20000), { strict: true });
  for (let i = 0; i < 6; i++) for (const k of ['movies', 'shows', 'games', 'anime', 'books', 'manga']) if (recent[k][i]) fresh.push(card(k, recent[k][i], metaOf(k, recent[k][i])));

  const rows = [
    ...['movies', 'shows', 'anime', 'manga', 'games', 'books'].map((k) =>
      row(`Top ${k === 'manga' || k === 'anime' ? k : LABEL[k].toLowerCase()}`, k, top(k, 18).map((x) => card(k, x, metaOf(k, x))), PAGE[k])),
    fresh.length >= 6 ? row(`New in ${THIS_YEAR}`, null, fresh, null) : '',
    row('Horror', 'movies', top('movies', 18, (x) => (x.genres || []).includes('Horror') && x.votes > 50000).map((x) => card('movies', x, metaOf('movies', x))), 'movies.html?genre=Horror'),
    row('Animated films', 'movies', top('movies', 18, (x) => (x.genres || []).includes('Animation')).map((x) => card('movies', x, metaOf('movies', x))), 'movies.html?genre=Animation'),
    row('Crime series', 'shows', top('shows', 18, (x) => (x.genres || []).includes('Crime')).map((x) => card('shows', x, metaOf('shows', x))), 'shows.html?genre=Crime'),
  ].join('');

  return fill(r('src/home.html'), { wall, shelves, rows });
}

/* What TMDB supplies, for the credit its terms ask for: "Cast photos, some posters and trailers". */
const TMDB_USES = (() => {
  const l = [META.tmdbFaces > 0 && 'cast photos', META.tmdbReleases > 0 && 'release dates', META.tmdbAges > 0 && 'age ratings', META.tmdbPosters > 0 && 'some posters', META.tmdbTrailers > 0 && 'trailers'].filter(Boolean);
  const s = l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] || '';
  return s && s[0].toUpperCase() + s.slice(1);
})();

/* ------------------------------------------------------------- templates */
function fill(tpl, vars) {
  return tpl
    .replace(/\{\{icon:([a-zA-Z]+)(?::([\w-]+))?\}\}/g, (m, n, c) => icon(n, c))
    .replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}
function page({ file, title, description, body, kind, current, scripts = '', head = '', base = '' }) {
  let html = fill(r('src/layout.html'), {
    build: BUILD, data: Object.keys(VERSIONS).map((n) => `${n} ${VERSIONS[n]}`).join(','), title: esc(title), description: esc(description), updated: UPDATED,
    site: SITE, url: SITE + (file === 'index.html' ? '' : file),
    // TMDB's terms: its logo, less prominent than ours, wherever its data is used.
    credits: TMDB_USES ? `<a class="tmdb" href="https://www.themoviedb.org/" target="_blank" rel="noopener" title="This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB."><span>${TMDB_USES} via</span><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="92" height="12" loading="lazy" referrerpolicy="no-referrer"></a>` : '',
    body, scripts, head, base,
    // Home starts with the banner in view, so the bar leaves out what the banner already offers (app.js).
    bodyAttrs: kind ? ` data-kind="${kind}" style="--k:var(--k-${kind})"` : current === 'home' ? ' class="home at-hero"' : '',
  });
  html = html.replace(/\{\{cur:(\w+)\}\}/g, (m, k) => (k === current ? ' aria-current="page"' : ''));
  if (/\{\{\w+(:\w+)*\}\}/.test(html)) throw new Error(`${file}: unfilled placeholder ${html.match(/\{\{\w+(:\w+)*\}\}/)[0]}`);
  put(file, html);
}

const SORTS = {
  movies: [['top', 'Top rated'], ['popular', 'Most popular'], ['mc', 'Metacritic critics'], ['mcu', 'Metacritic users'], ['rt', 'Rotten Tomatoes critics'], ['rta', 'Rotten Tomatoes audience'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']],
  shows: [['top', 'Top rated'], ['popular', 'Most popular'], ['mc', 'Metacritic critics'], ['mcu', 'Metacritic users'], ['rt', 'Rotten Tomatoes critics'], ['rta', 'Rotten Tomatoes audience'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']],
  games: [['top', 'Top rated'], ['steam', 'Steam rating'], ['mcu', 'Metacritic users'], ['popular', 'Most reviewed'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']],
  books: [['top', 'Top rated'], ['popular', 'Most rated'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z'], ['author', 'Author']],
  anime: [['top', 'Top rated'], ['popular', 'Most popular'], ['al', 'AniList'], ['imdb', 'IMDb'], ['mc', 'Metacritic critics'], ['mcu', 'Metacritic users'], ['rt', 'Rotten Tomatoes critics'], ['rta', 'Rotten Tomatoes audience'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']],
  manga: [['top', 'Top rated'], ['popular', 'Most popular'], ['al', 'AniList'], ['gr', 'Goodreads'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z'], ['author', 'Author']],
};
const CAT = {
  games: { title: 'Games · Shelf', desc: 'PC games ranked by Metacritic and Steam reviews. Filter by genre, tag and year.', ph: 'Search games or tags' },
  books: { title: 'Books · Shelf', desc: 'Books ranked by Goodreads rating. Filter by genre and year.', ph: 'Search books or authors' },
  movies: { title: 'Films · Shelf', desc: 'Films ranked by IMDb, Metacritic and Rotten Tomatoes. Filter by genre, subgenre, year and length.', ph: 'Search films, cast or directors' },
  shows: { title: 'Series · Shelf', desc: 'TV series ranked by IMDb, Metacritic and Rotten Tomatoes. Filter by genre, subgenre and year.', ph: 'Search series, cast or creators' },
  anime: { title: 'Anime · Shelf', desc: 'Anime series and films ranked by MyAnimeList, with AniList, IMDb and Rotten Tomatoes scores. Filter by genre, year and status.', ph: 'Search anime, cast or directors' },
  manga: { title: 'Manga · Shelf', desc: 'Manga ranked by MyAnimeList, with AniList and Goodreads scores. Filter by genre and year.', ph: 'Search manga or authors' },
};

/* ----------------------------------------------------------- search index */
/* Every title of every shelf, for the search box, the best known of each shelf first. */
function searchIndex() {
  const rows = [];
  Shelf.INDEXED.forEach((k, ki) => {
    const sorted = DATA[k].slice().sort((a, b) => POP[k](b) - POP[k](a));
    sorted.forEach((x, i) => {
      const score = k === 'books' ? x.rating : k === 'games' ? (x.mc != null ? x.mc : x.steam) : k === 'manga' ? (x.mal != null ? x.mal : x.rating)
        // (An IMDb score standing in for MyAnimeList's keeps its one decimal: as text.)
        : k === 'anime' ? (x.mal != null ? x.mal : x.imdb != null ? x.imdb.toFixed(1) : null) : x.imdb;
      // Authors help tell books apart, and anime's films from its series; for the rest the year does, and directors would double the file.
      const sub = k === 'books' || k === 'manga' ? x.author : x.film ? 'Film' : '';
      rows.push({ p: i / sorted.length, row: { kind: ki, id: x.id, title: x.title, year: x.year || null, score: score == null ? null : score, sub: sub || null } });
    });
  });
  rows.sort((a, b) => a.p - b.p);
  return rows.map((x) => x.row);
}
const SEARCH = searchIndex();
LISTS['list/titles'] = JSON.stringify(pack(SEARCH, ['kind', 'id', 'title', 'year', 'score', 'sub']));
const VERSIONS = Object.fromEntries(Object.entries(LISTS).map(([n, s]) => [n, crypto.createHash('sha256').update(s).digest('hex').slice(0, 8)]));

/* ---------------------------------------------------------------- service worker */
function serviceWorker(shell, data) {
  return `/* Shelf service worker. Generated by scripts/build.js; do not edit. */
var VERSION = '${BUILD}';
var SHELL = ${JSON.stringify(shell)};
// The shelves' lists as they are now: a stored one stays for as long as it is among these.
var LISTS = ${JSON.stringify(data)};
var CORE = 'shelf-core-' + VERSION, DATA = 'shelf-data', IMG = 'shelf-art-v1', FONT = 'shelf-font-v1';
var IMG_MAX = 900;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CORE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return [CORE, DATA, IMG, FONT].indexOf(n) < 0; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return caches.open(DATA); }).then(function (c) {
    return c.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return !LISTS.some(function (f) { return k.url.slice(-f.length) === f; }); }).map(function (k) { return c.delete(k); }));
    });
  }).then(function () { return self.clients.claim(); }));
});

function trim(cache, max) {
  cache.keys().then(function (keys) { if (keys.length > max) Promise.all(keys.slice(0, keys.length - max).map(function (k) { return cache.delete(k); })); });
}

// A list's version is a hash of its content, and only the content it names is stored: for a moment
// after the site is updated, the old list can still answer at the new one's address.
function keep(c, req, res) {
  var v = /\\?v=([0-9a-f]{8})$/.exec(req.url);
  if (!v) return c.put(req, res);
  return res.clone().arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(function (h) {
    var hex = [].map.call(new Uint8Array(h, 0, 4), function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join('');
    if (hex === v[1]) return c.put(req, res);
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var same = url.origin === self.location.origin;

  // Pages: one seen in the last day opens at once from the cache and is brought up to date
  // for next time; an older one waits for the network (the cache stands in when offline).
  if (req.mode === 'navigate') {
    var key = url.origin + url.pathname;
    e.respondWith(caches.open(CORE).then(function (c) {
      return c.match(key).then(function (hit) {
        var net = fetch(req).then(function (res) { if (res.ok) c.put(key, res.clone()); return res; });
        var age = hit ? Date.now() - new Date(hit.headers.get('date') || 0).getTime() : Infinity;
        if (hit && age < 864e5) { e.waitUntil(net.catch(function () {})); return hit; }
        return net.catch(function () { return hit || caches.match('index.html'); });
      });
    }));
    return;
  }
  // Data: its address carries its version, so a stored copy is the right one.
  if (same && url.pathname.indexOf('/data/') >= 0) {
    e.respondWith(caches.open(DATA).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { if (res.ok) e.waitUntil(keep(c, req, res.clone())); return res; });
      });
    }));
    return;
  }
  if (same && /\\.woff2$/.test(url.pathname)) {
    e.respondWith(caches.open(FONT).then(function (c) {
      return c.match(req).then(function (hit) { return hit || fetch(req).then(function (res) { if (res.ok) c.put(req, res.clone()); return res; }); });
    }));
    return;
  }
  // Art from elsewhere, and book covers from here: an address is one picture for good, so it
  // is kept until the cache is full.
  if (req.destination === 'image' && (!same || url.pathname.indexOf('/covers/') >= 0)) {
    e.respondWith(caches.open(IMG).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res.ok || res.type === 'opaque') { c.put(req, res.clone()); trim(c, IMG_MAX); }
          return res;
        });
      });
    }));
    return;
  }
  if (same) e.respondWith(caches.match(req).then(function (hit) { return hit || fetch(req); }));
});
`;
}

/* ------------------------------------------------------------------ run */
/* What goes into _site/, by its path there: text, or { from: a file to copy }. It is written at the
   end (publish), only where it differs from what is there, and whatever else is there is removed:
   the same as starting over, without rewriting some 40,000 small files every time. */
const SITE_FILES = new Map();
function put(name, content) { SITE_FILES.set(name, content); }
function putCopy(name, from) { SITE_FILES.set(name, { from }); }
async function publish() {
  const { readFile, writeFile, rm } = fs.promises;
  const each = async (list, fn) => { for (let i = 0; i < list.length; i += 200) await Promise.all(list.slice(i, i + 200).map(fn)); };
  for (const dir of new Set([...SITE_FILES.keys()].map((n) => path.dirname(n)))) fs.mkdirSync(path.join(OUT, dir), { recursive: true });
  await each([...SITE_FILES], async ([name, c]) => {
    const file = path.join(OUT, name), want = c.from ? await readFile(c.from) : Buffer.from(c);
    const had = await readFile(file).catch(() => null);
    if (!had || !had.equals(want)) await writeFile(file, want);
  });
  const there = fs.readdirSync(OUT, { recursive: true, withFileTypes: true }).map((e) => [path.relative(OUT, path.join(e.parentPath, e.name)).split(path.sep).join('/'), e.isDirectory()]);
  await each(there.filter(([n, dir]) => !dir && !SITE_FILES.has(n)), ([n]) => rm(path.join(OUT, n)));
  // Folders left empty, the innermost first.
  for (const [n] of there.filter(([, dir]) => dir).sort((a, b) => b[0].length - a[0].length)) if (!fs.readdirSync(path.join(OUT, n)).length) fs.rmdirSync(path.join(OUT, n));
}

page({
  file: 'index.html', title: 'Shelf · Find your next game, book, film, series, anime or manga',
  description: 'Games, books, films, series, anime and manga ranked by IMDb, Metacritic, Rotten Tomatoes, Steam, Goodreads and MyAnimeList. Free, fast, no sign-up.',
  body: homePage(), current: 'home',
  scripts: `<script>
document.querySelectorAll('.scroller').forEach(function (s) {
  var row = s.querySelector('.scroll-row'), l = s.querySelector('.l'), r = s.querySelector('.r');
  function upd() { l.hidden = row.scrollLeft < 8; r.hidden = row.scrollLeft + row.clientWidth >= row.scrollWidth - 8; }
  l.onclick = function () { row.scrollBy({ left: -row.clientWidth * 0.85, behavior: 'smooth' }); };
  r.onclick = function () { row.scrollBy({ left: row.clientWidth * 0.85, behavior: 'smooth' }); };
  row.addEventListener('scroll', upd, { passive: true }); upd();
});
</script>`,
});

for (const k of KINDS) {
  page({
    file: PAGE[k], title: CAT[k].title, description: CAT[k].desc, kind: k, current: k,
    body: fill(r('src/catalog.html'), {
      label: LABEL[k], placeholder: CAT[k].ph,
      sorts: SORTS[k].map(([v, l]) => `<option value="${v}">${l}</option>`).join(''),
      ...firstScreen(k),
    }),
    scripts: `<script>window.SHELF_TAXONOMY = ${JSON.stringify(TAXONOMY[k] || [])};</script>\n<script src="assets/catalog.js?v=${BUILD}" defer></script>`,
  });
}

page({
  file: 'backlog.html', title: 'What next · Shelf', current: 'backlog',
  description: 'Drop in a Goodreads, Letterboxd or IMDb export and get your backlog ranked, best first.',
  body: fill(r('src/backlog.html'), {}),
  scripts: `<script src="assets/backlog.js?v=${BUILD}" defer></script>\n<script src="assets/whatnext.js?v=${BUILD}" defer></script>`,
});

/* ------------------------------------------------------------------- FAQ */
// [question, answer]. The page shows them as a list to open; search engines get the same as FAQPage data.
const FAQ = [
  ['Where do the scores come from?', 'From each source directly: IMDb, Metacritic (critics and users), Rotten Tomatoes (critics and audience), Steam and Goodreads, and for anime and manga MyAnimeList and AniList. Every score links to its page there, and none is typed in by hand. Awards come from Wikidata.'],
  ['Why is a score missing?', 'That site has not scored the title, or too few people have rated it yet. Rotten Tomatoes, for one, waits for five critics before it gives a Tomatometer, and the title\'s details say so.'],
  ['How does Top rated order things?', 'By rating, weighed by how many people gave it, so a 9.0 from a few thousand votes does not outrank an 8.8 from a million. Films and series go by IMDb, books by Goodreads, games by Metacritic, and anime and manga by MyAnimeList. To see another source\'s order, sort by it.'],
  ['Which titles are listed?', 'Films and series with 10,000 or more IMDb votes, books with 10,000 or more Goodreads ratings, and PC games scored by Metacritic or with 10,000 or more Steam reviews. Anime and manga need only 1,000, as most of their fans rate elsewhere, and those popular on MyAnimeList (on 100,000 people\'s lists for an anime, 20,000 for a manga) only 100.'],
  ['How do I leave out a genre or a country?', 'Tap it twice. The first tap picks it, the second leaves it out and strikes its name through, and a third clears it. Themes, awards, age ratings, length, release and status work the same way.'],
  ['What are the age ratings?', 'The US ones: G, PG, PG-13, R and NC-17 for films, and TV-Y to TV-MA for series. A title never rated in the US shows the age another country gives it, such as 15+. The filter puts them together by age: 6+ has PG and TV-PG, 12+ has PG-13 and TV-14, and 16+ has R, TV-MA (television\'s R) and everything above. Titles without a rating are hidden while it is on.'],
  ['Where did the anime in Films and Series go, and the manga in Books?', 'To shelves of their own. Anime has both series and films, with a switch beside its heading for one or the other, and Manga is next to it.'],
  ['Why does a series\' MyAnimeList or AniList score link to its first season?', 'Those sites score each season by itself, so a series shows the score of the season it began with.'],
  ['How often is it updated?', 'Scores and new titles every week, trailers and release dates every day.'],
  ['When will a film in cinemas be on streaming, digital or DVD?', 'A recent film\'s details show when it reached cinemas and when it comes to digital (to rent or buy), to a streaming service and to Blu-ray and DVD, as soon as the dates are announced. Filters, then Release, lists the films in cinemas now. The dates are the US ones (or the film\'s own country\'s, for one released at home only there), from TMDB.'],
  ['Why does a trailer sometimes skip?', 'Videos get taken down, or blocked in some countries. The feed then plays the title\'s backup trailer, or moves on to the next title.'],
  ['What does Hide do?', 'It keeps a title out of the trailer feed, More like this and Surprise me. The title stays in the catalogue: to bring it back, open Filters and choose Show: Hidden.'],
  ['Can I mark what I have already watched or read?', 'Yes: Mark watched (or read, or played) in a title\'s details, or bring in everything at once from Filters with a Letterboxd export, your IMDb ratings or a Goodreads library export. Those get a tick and stay out of the trailer feed, More like this and Surprise me.'],
  ['Where are my saved, watched and hidden titles kept?', 'In this browser only. There is no account, so they do not carry over to another device, and clearing your browsing data clears them.'],
  ['What happens to a file I import, or give What next?', 'It never leaves your device: it is read in your browser, and the site has no server to send it to.'],
  ['Does Shelf track me?', 'No accounts, no ads and no analytics. Trailers play in YouTube\'s privacy-enhanced mode, or in Steam\'s own player for games.'],
];
const faqLd = JSON.stringify({
  '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
}).replace(/</g, '\\u003c');
page({
  file: 'faq.html', title: 'FAQ · Shelf', current: 'faq',
  description: 'Where Shelf\'s scores come from, how it orders titles, and what it keeps in your browser.',
  head: `<script type="application/ld+json">${faqLd}</script>`,
  body: `<main id="main" class="wrap faq">
  <header class="cat-head"><div class="cat-title" style="--k:var(--acc)"><h1>FAQ</h1></div></header>
  <div class="faq-list">
${FAQ.map(([q, a]) => `    <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n')}
  </div>
</main>`,
});

page({
  file: '404.html', title: 'Not found · Shelf', description: 'This page does not exist.',
  // Served for any missing path, however deep, so its styles and links must resolve from the site root.
  base: '<base href="/media-shelf/">',
  body: `<main id="main" class="wrap"><div class="empty"><h2>Nothing here</h2><p>That page does not exist.</p><p><a class="btn" href="./">Go home</a></p></div></main>`,
});

for (const f of fs.readdirSync(path.join(ROOT, 'assets'))) putCopy(`assets/${f}`, path.join(ROOT, 'assets', f));
for (const [name, s] of Object.entries(LISTS)) put(`data/${name}.json`, s);
for (const k of KINDS) for (const [id, t] of Object.entries(TITLES[k])) put(`data/${k}/${id}.json`, JSON.stringify(t));
// A page kept open, or in a visitor's cache, from December 2026 still asks for what it knew: the
// whole catalogues and their search index from before the lists were packed, and the index and the
// titles' files from before anime and manga had shelves of their own. They are there for a month.
if (Date.now() < Date.parse('2027-01-24')) {
  for (const k of SOURCES) putCopy(`data/${k}.json`, path.join(DATA_DIR, `${k}.json`));
  const kindThen = { games: 0, books: 1, movies: 2, shows: 3 }, shelf = new Map();
  for (const k of ['anime', 'manga']) for (const x of DATA[k]) shelf.set(k + x.id, x);
  const then = SEARCH.map((x) => {
    const k = Shelf.INDEXED[x.kind], full = shelf.get(k + x.id);
    if (!full) return x;
    put(`data/${Shelf.typeOf(k, full)}/${x.id}.json`, JSON.stringify(TITLES[k][x.id]));
    return { ...x, kind: kindThen[Shelf.typeOf(k, full)], score: k === 'manga' ? full.rating : full.imdb, sub: k === 'manga' ? x.sub : null };
  });
  put('data/list/search.json', JSON.stringify(pack(then, ['kind', 'id', 'title', 'year', 'score', 'sub'])));
  put('data/search.json', JSON.stringify({ kinds: SOURCES, items: then.map((x) => [x.kind, x.id, x.title, x.year, x.score, x.sub || undefined]) }));
}
if (fs.existsSync(EPISODES)) for (const [id, g] of Object.entries(readData('shows-episodes'))) put(`data/episodes/${id}.json`, JSON.stringify(g));
// Book covers kept with the site (scripts/refresh/covers.mjs).
if (fs.existsSync(path.join(ROOT, 'covers'))) for (const f of fs.readdirSync(path.join(ROOT, 'covers'))) putCopy(`covers/${f}`, path.join(ROOT, 'covers', f));
putCopy('manifest.webmanifest', path.join(ROOT, 'manifest.webmanifest'));

const shell = ['./', 'index.html', ...KINDS.map((k) => PAGE[k]), 'backlog.html', 'faq.html', '404.html',
  `assets/app.css?v=${BUILD}`, `assets/app.js?v=${BUILD}`, `assets/catalog.js?v=${BUILD}`,
  `assets/backlog.js?v=${BUILD}`, `assets/whatnext.js?v=${BUILD}`, 'assets/icon.svg', 'assets/inter-latin.woff2', 'manifest.webmanifest'];
put('sw.js', serviceWorker(shell, Object.keys(VERSIONS).map((n) => `/data/${n}.json?v=${VERSIONS[n]}`)));

put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  ['', ...KINDS.map((k) => PAGE[k]), 'backlog.html', 'faq.html'].map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n') + '\n</urlset>\n');

const counts = KINDS.map((k) => `${DATA[k].length} ${k}`).join(', ');
publish().then(() => console.log(`built ${BUILD} into _site/: ${counts}`), (e) => { console.error(e); process.exit(1); });
