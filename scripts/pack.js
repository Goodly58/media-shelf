/* The shelves' data, packed for the browser. By field instead of by title, a list compresses to
   less than half of what it did: like sits next to like, and no field name is written 13,000
   times. assets/app.js reads it back (unpack), and scripts/validate.js checks that every title
   comes out as it went in.

   Per shelf, under _site/data/:
     list/{kind}.json        what cards, search, sorting and filters need, for every title
     list/{kind}-now.json    the fields the daily refresh changes, apart, so that the list itself
                             is only downloaded again once its scores change
     list/{kind}-yt.json     each title's trailer, for the trailer feed
     list/{kind}-cast.json   each title's cast by name, for searching and for following a person
     {kind}/{id}.json        what only one title's details show
   The list files name no titles: they follow the list's order, and s (a hash of its ids) says
   which list they belong to. */
const crypto = require('crypto');

/** What only a title's details show. */
const DETAIL = ['rtPath', 'mcSlug', 'malId', 'alId', 'wiki', 'blurb', 'ignUrl'];
/** What the daily refresh changes: a film's release dates, how many episodes a series has. */
const DAILY = { movies: ['rel'], shows: ['seasons', 'eps'], anime: ['rel', 'seasons', 'eps'] };
/** Kept in data/, but nothing on the site shows it. */
const UNUSED = ['free', 'lent'];
// Lists of words, written as numbers that point into the shelf's own list of those words.
const WORDS = ['genres', 'tags', 'country', 'cast'];

/** A hash of the titles a list holds, in their order. */
const signature = (rows) => crypto.createHash('sha256').update(rows.map((r) => r.id).join('\n')).digest('hex').slice(0, 8);

/** The part of an address many pictures share: "https://upload.wikimedia.org/wikipedia/en/". */
function prefixes(urls) {
  const count = new Map();
  for (const u of urls) {
    const m = /^https:\/\/[^/]+\/(?:[\w-]+\/){0,3}(?=[^/]+\/[^/]+\/[^/]+$|[^/]+$)/.exec(u);
    if (m) count.set(m[0], (count.get(m[0]) || 0) + 1);
  }
  return [...count].filter(([, n]) => n > 20).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([p]) => p);
}

/**
 * rows as { n: how many, s: signature, c: { field: [a value per row, null for none] } }, with some
 * fields written shorter:
 *   w  { field: [word, ...] }, for lists of words, whose values are numbers pointing into it
 *   d  [field, ...], numbers that only go down (votes): the first, then the drop to each next one
 *   p  [prefix, ...], for img: a digit for the prefix, then the rest ("-" for none of them)
 *   id  an IMDb id as a number: 111161 is tt0111161
 *   day a day in the title's own year as month and day: 1014 is 14 October
 */
function pack(rows, fields, sig = signature(rows)) {
  const out = { n: rows.length, s: sig, c: {} };
  for (const f of fields) {
    let col = rows.map((r) => (r[f] === undefined ? null : r[f]));
    if (col.every((v) => v === null)) continue;
    if (WORDS.includes(f)) {
      const count = new Map();
      for (const l of col) for (const w of l || []) count.set(w, (count.get(w) || 0) + 1);
      const words = [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([w]) => w);
      const at = new Map(words.map((w, i) => [w, i]));
      (out.w = out.w || {})[f] = words;
      col = col.map((l) => l && l.map((w) => at.get(w)));
    } else if (f === 'id') {
      col = col.map((v) => (/^tt(\d{7}|[1-9]\d{7,})$/.test(v) ? Number(v.slice(2)) : v));
    } else if (f === 'img') {
      out.p = prefixes(col.filter(Boolean));
      col = col.map((u) => {
        if (u === null) return null;
        const i = out.p.findIndex((p) => u.startsWith(p));
        return i < 0 ? '-' + u : i + u.slice(out.p[i].length);
      });
    } else if (f === 'day') {
      col = col.map((d, i) => (d && d.slice(0, 4) === String(rows[i].year) ? Number(d.slice(5, 7) + d.slice(8)) : d));
    } else if (col.length > 1 && col.every((v, i) => Number.isInteger(v) && (!i || v <= col[i - 1]))) {
      (out.d = out.d || []).push(f);
      col = col.map((v, i) => (i ? col[i - 1] - v : v));
    }
    out.c[f] = col;
  }
  return out;
}

/** A shelf's files: { 'list/movies': {...}, ... } and what each title's own file holds, by id. */
function shelfFiles(kind, rows, credits = {}) {
  const sig = signature(rows), daily = DAILY[kind] || [], files = {};
  const people = (r) => credits[r.id] || null;
  // In the list, whether a title has a trailer (v) or a Wikipedia article (w): their buttons are
  // drawn at once, and the rest of what they need follows.
  const lean = rows.map((r) => ({ ...r, v: r.yt ? 1 : undefined, w: r.wiki ? 1 : undefined }));
  const skip = new Set([...DETAIL, ...daily, ...UNUSED, 'yt']);
  const first = ['id', 'title', 'year'];   // the year before the day, which is written within it
  const fields = [...first, ...new Set(lean.flatMap((r) => Object.keys(r)))].filter((f, i, l) => !skip.has(f) && l.indexOf(f) === i);
  files[`list/${kind}`] = pack(lean, fields, sig);
  if (daily.length) files[`list/${kind}-now`] = pack(rows, daily, sig);
  if (rows.some((r) => r.yt)) files[`list/${kind}-yt`] = pack(rows, ['yt'], sig);
  if (rows.some(people)) files[`list/${kind}-cast`] = pack(rows.map((r) => ({ cast: people(r) ? people(r).map((c) => c[0]) : undefined })), ['cast'], sig);
  const titles = {};
  for (const r of rows) {
    const t = {};
    for (const f of DETAIL) if (r[f] != null) t[f] = r[f];
    if (people(r)) t.cast = people(r);
    titles[r.id] = t;
  }
  return { files, titles };
}

module.exports = { pack, shelfFiles, signature, DETAIL, DAILY, UNUSED };
