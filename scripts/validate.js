/* Pre-publish checks for Shelf. Run after the build: node scripts/validate.js
 *
 * The deploy runs this and publishes nothing if it fails, so a broken build
 * stays a failed build instead of becoming a broken site. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { UNUSED } = require('./pack.js');
const { shelve, ofShelf, FROM } = require('./shelves.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '_site');
const fail = [];
const ok = [];
const at = (f) => path.join(OUT, f);
const has = (f) => fs.existsSync(at(f));
const read = (f) => fs.readFileSync(at(f), 'utf8');
// The catalogues the site was built from.
const DATA_DIR = process.env.SHELF_DATA_DIR || path.join(ROOT, 'data');
const source = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), 'utf8'));

if (!has('index.html')) {
  console.error('_site/ is missing or empty: run npm run build first');
  process.exit(1);
}

/* ---------- pages ---------- */
const PAGES = ['index.html', 'games.html', 'books.html', 'manga.html', 'movies.html', 'shows.html', 'anime.html', 'backlog.html', 'faq.html', '404.html'];
const sw = has('sw.js') ? read('sw.js') : '';
const version = (sw.match(/var VERSION = '([^']+)'/) || [])[1];
if (!version) fail.push('sw.js has no VERSION');

for (const p of PAGES) {
  if (!has(p)) { fail.push(`${p} is missing`); continue; }
  const h = read(p);
  if (/\{\{[\w:-]+\}\}/.test(h)) fail.push(`${p}: unfilled template placeholder ${h.match(/\{\{[\w:-]+\}\}/)[0]}`);
  const stamp = (h.match(/name="shelf-build" content="([^"]+)"/) || [])[1];
  if (stamp !== version) fail.push(`${p}: build stamp ${stamp} does not match sw.js ${version}`);
  let n = 0;
  for (const m of h.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (/\bsrc=/.test(m[1])) continue;
    n++;
    // Speculation rules (and any other typed block) are JSON, not script.
    const json = /\btype="(speculationrules|application\/(ld\+)?json)"/.test(m[1]);
    try { if (json) JSON.parse(m[2]); else new Function(m[2]); } catch (e) { fail.push(`${p}: inline ${json ? 'JSON' : 'script'} #${n}: ${e.message}`); }
  }
  for (const m of h.matchAll(/(?:href|src)="((?:assets|data)\/[^"?#]+)/g)) {
    if (!has(m[1])) fail.push(`${p} references ${m[1]}, which is not in _site/`);
  }
}
ok.push(`${PAGES.length} pages: templates filled, scripts parse, references resolve`);

/* ---------- scripts ---------- */
const scripts = fs.readdirSync(at('assets')).filter((f) => f.endsWith('.js'));
for (const f of scripts) {
  try { new Function(read('assets/' + f)); } catch (e) { fail.push(`assets/${f}: ${e.message}`); }
}
try { new Function(sw); } catch (e) { fail.push(`sw.js: ${e.message}`); }
const shell = JSON.parse((sw.match(/var SHELL = (\[[\s\S]*?\]);/) || [])[1] || '[]');
for (const s of shell) {
  const f = s.split('?')[0];
  if (f && f !== './' && !has(f)) fail.push(`sw.js precaches ${s}, which does not exist`);
}
ok.push(`${scripts.length} scripts parse; ${shell.length} precached files exist`);

/* ---------- data ---------- */
const CATALOGUE = {};
const MIN = { games: 1000, books: 1500, movies: 5000, shows: 1500 };
const RANGE = { imdb: [1, 10], mc: [0, 100], mcu: [0, 10], rt: [0, 100], rta: [0, 100], steam: [0, 100], rating: [1, 5], ign: [0, 10], mal: [1, 10], al: [1, 100] };
let total = 0;
for (const kind of Object.keys(MIN)) {
  let rows;
  try { rows = source(kind); } catch (e) { fail.push(`data/${kind}.json: ${e.message}`); continue; }
  if (!Array.isArray(rows)) { fail.push(`data/${kind}.json is not an array`); continue; }
  CATALOGUE[kind] = rows;
  total += rows.length;
  if (rows.length < MIN[kind]) fail.push(`data/${kind}.json has ${rows.length} rows, expected at least ${MIN[kind]}`);
  const ids = new Set();
  for (const r of rows) {
    if (!r.id || !r.title) { fail.push(`${kind}: row without id or title: ${JSON.stringify(r).slice(0, 80)}`); continue; }
    if (ids.has(r.id)) fail.push(`${kind}: duplicate id ${r.id}`);
    ids.add(r.id);
    for (const [k, [lo, hi]] of Object.entries(RANGE)) {
      if (r[k] != null && !(typeof r[k] === 'number' && r[k] >= lo && r[k] <= hi)) fail.push(`${kind} ${r.id}: ${k}=${r[k]} is out of range`);
    }
    if (r.genres && !Array.isArray(r.genres)) fail.push(`${kind} ${r.id}: genres is not a list`);
    if (r.aw != null && !(Array.isArray(r.aw) && r.aw.every((a) => Array.isArray(a) && a.length >= 3 && a.every((x) => typeof x === 'string')))) fail.push(`${kind} ${r.id}: awards are not [key, years, category, ...] lists`);
    // The day it first came out (Newest and Oldest within a year): a date, and not one far in the future.
    if (r.day != null && !(typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day) && r.day.slice(0, 4) <= String(new Date().getFullYear() + 2))) fail.push(`${kind} ${r.id}: day ${r.day} is not a date`);
    // Its age rating (scripts/refresh/ages.mjs): the US one, or an age.
    if (r.age != null && !/^(G|PG|PG-13|R|NC-17|TV-(Y|Y7|G|PG|14|MA)|All ages|\d{1,2}\+)$/.test(r.age)) fail.push(`${kind} ${r.id}: age rating ${r.age} is not one`);
    // Release dates (scripts/refresh/releases.mjs): a country, then dates in cinemas, digital and on disc.
    if (r.rel != null) {
      const x = r.rel, D = /^\d{4}-\d{2}-\d{2}$/;
      const okRel = kind === 'movies' && typeof x === 'object' && /^[A-Z]{2}$/.test(x.c) && (x.t || x.d || x.p) &&
        ['t', 'd', 'p'].every((k) => x[k] == null || D.test(x[k])) && (x.tl == null || x.tl === 1) &&
        (x.dn == null || (typeof x.dn === 'string' && x.dn.length < 30)) &&
        (x.s == null || (Array.isArray(x.s) && x.s.every((v) => Array.isArray(v) && typeof v[0] === 'string' && D.test(v[1]))));
      if (!okRel) fail.push(`${kind} ${r.id}: release dates are not { c, t, d, p, ... }`);
    }
  }
  if (kind === 'games') {
    const bare = rows.filter((r) => r.mc == null && r.steam == null).length;
    if (bare) fail.push(`games: ${bare} rows have neither a Metascore nor a Steam score`);
  }
  if (kind === 'books') {
    const bare = rows.filter((r) => r.rating == null).length;
    if (bare) fail.push(`books: ${bare} rows have no Goodreads rating`);
    const lost = rows.filter((r) => r.cv && !has(`covers/${r.cv}.webp`)).length;
    if (lost) fail.push(`books: ${lost} rows name a kept cover that is not in covers/`);
    const hue = rows.filter((r) => r.cc != null && !/^[0-9a-f]{6}$/.test(r.cc)).length;
    if (hue) fail.push(`books: ${hue} rows with a cover colour that is not six hex digits`);
  }
  if (kind === 'movies' || kind === 'shows') {
    const bad = rows.filter((r) => !/^tt\d+$/.test(r.id)).length;
    if (bad) fail.push(`${kind}: ${bad} rows without an IMDb id`);
    const wrong = rows.filter((r) => !r.votes || !r.year);
    if (wrong.length) fail.push(`${kind}: nobody on IMDb has rated ${wrong.map((r) => `${r.id} ${r.title}`).join(', ')}: a wrong id?`);
    const loose = rows.filter((r) => (r.mc != null && !r.mcSlug) || ((r.rt != null || r.rta != null) && !r.rtPath));
    if (loose.length) fail.push(`${kind}: a score without the page it is from: ${loose.map((r) => `${r.id} ${r.title}`).join(', ')}`);
  }
  const both = rows.flatMap((r) => r.was || []).filter((id) => ids.has(id));
  if (both.length) fail.push(`${kind}: ${both.join(', ')} listed, and taken in by another entry`);
  ok.push(`data/${kind}.json: ${rows.length} rows, ids unique, scores in range`);
}

/* What the browser gets (scripts/pack.js): each shelf's packed lists, read back by the page's own
   code, with each title's own file, must give every title exactly as the catalogue has it. */
{
  const inert = () => {};
  const ctx = {
    document: { addEventListener: inert, querySelector: () => null, documentElement: { getAttribute: inert, setAttribute: inert }, body: { getAttribute: () => null } },
    localStorage: { getItem: () => null, setItem: inert }, navigator: {}, location: { protocol: 'file:' }, setTimeout, clearTimeout,
  };
  ctx.window = ctx;
  vm.runInNewContext(read('assets/app.js'), ctx, { filename: 'assets/app.js' });
  const { unpack } = ctx.Shelf;
  const list = (name) => (has(`data/list/${name}.json`) ? JSON.parse(read(`data/list/${name}.json`)) : null);
  const same = (r) => JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]]));
  const SHELVED = Object.keys(CATALOGUE).length === 4 ? shelve(CATALOGUE) : {};
  // Every title of the catalogues stands on one shelf.
  const placed = Object.entries(SHELVED).flatMap(([shelf, rows]) => rows.map((r) => `${ctx.Shelf.typeOf(shelf, r)} ${r.id}`));
  const wanted = Object.entries(CATALOGUE).flatMap(([k, rows]) => rows.map((r) => `${k} ${r.id}`));
  if (placed.length !== wanted.length || placed.sort().join() !== wanted.sort().join()) fail.push(`the shelves hold ${placed.length} titles, the catalogues ${wanted.length}`);
  for (const [shelf, least] of Object.entries({ manga: 600, anime: 2000 })) if ((SHELVED[shelf] || []).length < least) fail.push(`${shelf}: ${(SHELVED[shelf] || []).length} titles, expected at least ${least}`);
  ok.push(`shelves: ${Object.entries(SHELVED).map(([s, rows]) => `${rows.length} ${s}`).join(', ')}, each title on one`);
  const kept = (what) => Object.fromEntries(Object.keys(CATALOGUE).map((k) => { try { return [k, source(`${k}-${what}`)]; } catch { return [k, null]; } }));
  const allCredits = kept('credits'), allBackups = kept('trailers');
  for (const [kind, rows] of Object.entries(SHELVED)) {
    const credits = ofShelf(kind, rows, allCredits);
    if (FROM[kind].some((k) => allBackups[k])) {
      let had = null;
      try { had = JSON.parse(read(`data/${kind}-trailers.json`)); } catch {}
      if (JSON.stringify(had) !== JSON.stringify(ofShelf(kind, rows, allBackups))) fail.push(`data/${kind}-trailers.json does not hold this shelf's backup trailers`);
    }
    const lists = [list(kind), list(`${kind}-now`), list(`${kind}-yt`), list(`${kind}-cast`)];
    if (!lists[0]) { fail.push(`data/list/${kind}.json is missing`); continue; }
    if (lists.some((l) => l && l.s !== lists[0].s)) fail.push(`data/list/${kind}: its files belong to different lists`);
    const out = unpack(lists[0], lists[1]), yt = lists[2] && unpack(lists[2]), cast = lists[3] && unpack(lists[3]);
    let bad = 0, faces = 0, people = 0, first = '';
    rows.forEach((r, i) => {
      let own = null;
      try { own = JSON.parse(read(`data/${kind}/${r.id}.json`)); } catch {}
      const { v, w, ...back } = { ...(out[i] || {}), ...(yt && yt[i].yt ? { yt: yt[i].yt } : {}), ...(own || {}) };
      const { cast: own2, ...title } = back;
      const want = { ...r };
      for (const f of UNUSED) delete want[f];
      const c = credits[r.id] || null;
      const okCast = JSON.stringify(own2 || null) === JSON.stringify(c) && JSON.stringify((cast && cast[i].cast) || null) === JSON.stringify(c && c.map((p) => p[0]));
      const okPeople = !c || (c.length && c.length <= 10 && c.every((p) => typeof p[0] === 'string' && p[0].trim() && (p[1] === null || typeof p[1] === 'string') && (p[2] === null || /^\/[\w-]+\.(jpg|jpeg|png|webp)$/.test(p[2]))));
      if (!own || same(title) !== same(want) || Boolean(v) !== Boolean(r.yt) || Boolean(w) !== Boolean(r.wiki) || !okCast || !okPeople) { bad++; first = first || r.id; }
      if (c) { people++; if (c.some((p) => p[2])) faces++; }
    });
    if (out.length !== rows.length || bad) fail.push(`data/list/${kind}: ${bad} titles do not read back as the catalogue has them (first: ${first})`);
    else ok.push(`data/list/${kind}: all ${rows.length} titles read back exactly${people ? `, cast for ${people}, ${faces} with photos` : ''}`);
  }
  try {
    const s = unpack(list('titles'));
    if (s.length !== total || s.some((x) => !x.id || !x.title || x.kind == null)) fail.push(`the search index holds ${s.length} titles, the catalogues ${total}`);
    else ok.push(`search index covers all ${total} titles`);
  } catch (e) { fail.push(`data/list/titles.json: ${e.message}`); }
  // Each page and the service worker name the lists by the version they have now.
  const named = ((read('movies.html').match(/name="shelf-data" content="([^"]+)"/) || [])[1] || '').split(',').map((x) => x.split(' '));
  const gone = named.filter(([n, v]) => !has(`data/${n}.json`) || !v || !sw.includes(`/data/${n}.json?v=${v}`));
  if (named.length < 8 || gone.length) fail.push(`the pages name ${named.length} lists, ${gone.length} of them missing or unknown to sw.js`);
  else ok.push(`${named.length} lists, each named by its own version`);
}

/* Titles kept off the site (scripts/refresh/excluded.json) stay off it. */
{
  const excluded = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh', 'excluded.json'), 'utf8'));
  const back = ['movies', 'shows'].flatMap((k) => CATALOGUE[k] || []).filter((r) => excluded[r.id]);
  if (back.length) fail.push(`excluded titles are listed: ${back.map((r) => r.title).join(', ')}`);
  else ok.push(`${Object.keys(excluded).length} excluded titles stay off the site`);
}

for (const kind of ['movies', 'shows', 'anime', 'games']) {
  let b;
  try { b = JSON.parse(read(`data/${kind}-trailers.json`)); } catch (e) { if (e.code !== 'ENOENT') fail.push(`data/${kind}-trailers.json: ${e.message}`); continue; }
  // Films and series: backup YouTube ids. Games: Steam videos, [id, path of the stream].
  const ok1 = kind === 'games'
    ? (id, l) => Array.isArray(l) && l.length && l.every((v) => Array.isArray(v) && Number.isInteger(v[0]) && /^[\w/.?=-]+\.m3u8\?t=\d+$/.test(v[1]))
    : (id, l) => /^tt\d+$/.test(id) && Array.isArray(l) && l.every((v) => /^[\w-]{11}$/.test(v));
  const bad = Object.entries(b).filter(([id, l]) => !ok1(id, l)).length;
  if (bad) fail.push(`data/${kind}-trailers.json: ${bad} entries that are not trailer lists`);
  else ok.push(`data/${kind}-trailers.json: backups for ${Object.keys(b).length} titles`);
}

/* Each series with an episode grid (epg = [seasons, rows]) has its file, the same size:
   a list of ratings (1 to 10, or null) and titles (text, or null for a missing episode) per season. */
{
  const shows = CATALOGUE.shows || [];
  let bad = 0, grids = 0;
  for (const r of shows) {
    if (r.epg == null) continue;
    grids++;
    let g = null;
    try { g = JSON.parse(read(`data/episodes/${r.id}.json`)); } catch {}
    const okSize = Array.isArray(r.epg) && r.epg.length === 2 && r.epg.every((x) => Number.isInteger(x) && x > 0);
    const okGrid = g && Array.isArray(g.n) && g.n.length === r.epg[0] && g.n.every((x) => Number.isInteger(x) && x > 0) &&
      Array.isArray(g.r) && Array.isArray(g.t) && g.r.length === g.n.length && g.t.length === g.n.length &&
      g.r.every((l, i) => Array.isArray(l) && l.length === g.t[i].length && l.every((v) => v === null || (typeof v === 'number' && v >= 1 && v <= 10))) &&
      g.t.every((l) => l.every((v) => v === null || typeof v === 'string')) &&
      Math.max(...g.r.map((l) => l.length)) === r.epg[1] &&
      (g.e == null || (g.e.length === g.n.length && g.e.every((l, i) => l === 0 || (Array.isArray(l) && l.length === g.r[i].length))));
    if (!okSize || !okGrid) bad++;
  }
  if (bad) fail.push(`episodes: ${bad} series whose grid is missing or does not match its size`);
  else ok.push(`data/episodes/: a grid for ${grids} series, each matching its size`);
}

/* ---------- report ---------- */
for (const o of ok) console.log('  ok    ' + o);
for (const f of fail.slice(0, 60)) console.log('  FAIL  ' + f);
if (fail.length > 60) console.log(`  ... and ${fail.length - 60} more`);
if (fail.length) { console.log(`\n${fail.length} check(s) failed`); process.exit(1); }
console.log('\nall checks passed');
