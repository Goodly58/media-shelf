/* Popular manga that Goodreads' lists lack, or that too few there have rated: most of a manga's readers rate
   it elsewhere. Prison School is on 150,000 people's lists on MyAnimeList and has 811 ratings on Goodreads.
   So, as with anime, one that enough people have on their MyAnimeList list is listed too: AniList says what
   else it is called and who made it, and Goodreads' own title lookup (what its search box suggests) which
   of its books is the first volume. */
import { get, log, decode, loadCache, saveCache } from './lib.mjs';
import { goodreadsById, bookKey } from './books.mjs';
import { byIds, key, plain, sameAuthor } from './fans.mjs';
import { MANGA, LIKED_RATINGS, isManga, mangaTitle, shelfTitle, seriesKey, shelvedManga, adultsOnly, notOne, inOrder } from './manga.mjs';

const LOOKUP = 'https://www.goodreads.com/book/auto_complete?format=json&q=';

// Manga with 1,000 to 1,300 ratings on Goodreads, which are listed for those, are on 16,000 people's lists (the median).
export const LIKED = 20000;
const DAYS = 45;   // until one that was not found, or has too few ratings, is looked up again

/** The entries of MyAnimeList's list that enough people have and no book here goes by: their ids, best known first. */
export function wanted(mal, have, least = LIKED) {
  return Object.entries(mal).filter(([id, e]) => e.t && e.n >= least && !/novel/i.test(e.f) && !have.has(Number(id)) && !MANGA.not[id])
    .sort(([, a], [, b]) => b.n - a.n).map(([id]) => Number(id));
}

// The name one goes by here where manga.json has another for it.
const goesBy = (name) => mangaTitle(`${name}, Vol. 1`).name;
const LATIN = /[a-z]/i, straight = (s) => s.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
/** AniList's entries for one of MyAnimeList's (it can have two) as one: { al, en, ro, own, names, who, y, s, n, adult, novel, kind: Manga, Manhwa... }. */
export function asOne(entries, kind = 'Manga') {
  const l = [...entries].sort((a, b) => (a.y || 9999) - (b.y || 9999) || b.n - a.n), [e] = l;
  return { al: e.id, en: e.en ? straight(e.en) : null, ro: straight(e.ro || e.names[0] || ''), own: l.flatMap((x) => x.own || [x.en, x.ro]).filter(Boolean), names: [...new Set(l.flatMap((x) => x.names))],
    who: [...new Set(l.flatMap((x) => x.who || []))], y: e.y, s: e.s, n: e.n, adult: l.some((x) => x.adult), novel: l.every((x) => x.f === 'NOVEL'), kind };
}

/** What to ask Goodreads, one after the other until a book fits. */
export function questions(e) {
  const main = goesBy(e.en || e.ro);
  // Its answers are five books at most: one with a novel, or a common word, for a name takes more than the name.
  const as = { Manhua: 'The Comic / Manhua', Manhwa: 'comic' }[e.kind] || 'Manga', maker = e.who.find((w) => LATIN.test(w));
  return [...new Set([`${main}, Vol. 1`, main, ...(key(main) === key(e.ro) ? [] : [`${e.ro} 1`]), `${main} (${as}) Vol. 1`, ...(maker ? [`${main.split(/[:(]/)[0].trim()} ${maker}`] : [])])];
}

// What Goodreads has a book as in its series: "(Domestic Girlfriend, #1)", "(Prison School, #1-2)", "(Vol. 21)".
const inSeries = (title) => { const m = title.match(/\(([^()]*?),?\s*(?:#|\bvol[a-z]*\.?\s*)(\d+)[^()]*\)?\s*$/i); return m && { name: m[1].replace(/\s+manga$/i, ''), vol: Number(m[2]) }; };
/** An author under another spelling or part of the name: "Jihun Jung" and "Ji-Hun Jeong", "Imigimuru" and "Muru Imigi", "麻生 周一" and "麻生周一". */
export function likeAuthor(author, who) {
  const parts = (s) => plain(s.replace(/-/g, '')).split(' ').filter((w) => w.length > 2), letters = (s) => plain(s).replace(/ /g, '').split('').sort().join('');
  const mine = parts(author), sorted = letters(author), bare = author.replace(/\s/g, '');
  return who.some((w) => parts(w).some((p) => mine.includes(p)) || (sorted.length > 5 && letters(w) === sorted) || w.replace(/\s/g, '') === bare);
}

/**
 * The first volumes of an entry among the books an answer lists ([{ gr, title, author, ratings }]), the one to list first:
 * its author's before one's whose name only looks like it, and those before another's of the same long name (Goodreads
 * credits the writer, the artist or a pen name AniList lacks). Its own name goes before others it is known by.
 */
export function fitting(e, books) {
  const known = (l) => new Set(l.flatMap((n) => [n, n.replace(/\s+manga$/i, ''), goesBy(n)]).map(key)), names = known(e.names), own = known(e.own);
  const fits = new Map();
  for (const b of books) {
    const t = mangaTitle(b.title), s = inSeries(b.title), called = [t.name, s?.name].filter(Boolean).map(key).filter((n) => names.has(n));
    if (!called.length || (t.vol || s?.vol || 1) > 1 || prose(b.title) || MANGA.novels[b.gr]) continue;
    // A one-shot has no volumes: one of its name is the series it grew into (Komi Can't Communicate).
    if (e.kind === 'One-shot' && (t.vol || s?.vol)) continue;
    const mine = called.some((n) => own.has(n));
    const by = sameAuthor(b.author, e.who) ? 0 : likeAuthor(b.author, e.who) ? 1 : mine && called.some((n) => n.length >= 14) ? 2 : 3;
    if (by < 3) fits.set(b.gr, [by, mine ? 0 : 1, b]);
  }
  const order = inOrder([...fits.values()].map(([, , b]) => b)), at = new Map(order.map((b, i) => [b.gr, i]));
  return [...fits.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1] || at.get(a[2].gr) - at.get(b[2].gr)).map(([, , b]) => b);
}
// Webtoon's print editions call themselves graphic novels.
const prose = (title) => notOne({ title: title.replace(/graphic novel/i, '') });

/** The name an entry is listed by: "Domestic Girlfriend, Vol. 1" for "ドメスティックな彼女 1 [Domestic na Kanojo 1]". */
export function titleFor(e, book) {
  const t = mangaTitle(book.title), shouts = (n) => /[A-Z]{5}/.test(n), en = e.en && key(e.en);
  // In English if it has a name in English; not in capitals ("ORANGE MARMALADE") where it is also written without.
  const other = t.own && key(t.name) !== key(e.ro) && e.names.some((n) => key(n) === key(t.name));
  const names = en ? [e.en, e.ro, t.name].filter((n) => n && key(n) === en) : other ? [t.name] : [e.ro, t.name];
  const name = (names.find((n) => !shouts(n)) || names[0]).replace(/([^.])\.$/, '$1');
  return shelfTitle(`${name[0].toUpperCase()}${name.slice(1)}${t.vol || inSeries(book.title)?.vol === 1 ? ', Vol. 1' : ''}`);
}

/** The books Goodreads suggests for a name, at most five: [{ gr, work, title, author, rating, ratings }]. */
async function suggested(name) {
  const l = await get(LOOKUP + encodeURIComponent(name), { paceMs: 2200, retries: 2 });
  if (!Array.isArray(l) || l.some((b) => !b?.bookId || !b.title)) throw new Error('not a list of books');
  return l.map((b) => ({ gr: String(b.bookId), work: String(b.workId || b.bookId), title: decode(b.title), author: decode(b.author?.name || ''), rating: Number(b.avgRating) || null, ratings: Number(b.ratingsCount) || 0 }));
}

/**
 * Looks up the popular manga that no book of `rows` goes by. Cache 'manga-lookup': { MyAnimeList id:
 * { gr, grs: its other editions, title, raw, author, rating, ratings, y, al, s, n, seen, at } or { none: why, seen, at } };
 * seen: how many books Goodreads suggested. The page of the book it settles on is kept with the others (cache 'goodreads');
 * one Goodreads would not show is left to the books step (books.mjs), and nothing is listed before its page has been read.
 */
export async function refreshMangaLookup(rows, { budgetMin = 20 } = {}) {
  const until = Date.now() + budgetMin * 60e3, stale = Date.now() - DAYS * 864e5;
  const cache = loadCache('manga-lookup'), pages = loadCache('goodreads'), fans = loadCache('fans'), mal = loadCache('mal-manga'), shelf = rows.filter(isManga);
  const all = wanted(mal, new Set(shelf.flatMap((r) => [r.malId, fans[r.id]?.mal]).filter(Boolean)));
  // Again too for one whose page, read since, says it is no manga: the next of its name may be.
  const byGr = new Map(Object.values(pages).filter((p) => p.id && p.genres?.length).map((p) => [p.id, p])), novel = (c) => c?.gr && byGr.has(c.gr) && !shelvedManga(byGr.get(c.gr).genres);
  const due = all.filter((id) => !(cache[id]?.at > stale) || novel(cache[id]));
  if (!due.length) return;
  const known = await byIds('MANGA', 'idMal', due);
  const here = new Map(shelf.flatMap((r) => [seriesKey(r.title), r.gr, ...(r.wasGr || [])].map((k) => [k, r])));
  const save = () => { saveCache('manga-lookup', cache); saveCache('goodreads', pages); };
  let n = 0, found = 0, unread = 0, refused = 0, wrong = 0, last;   // refused and wrong: in a row
  const read = async (gr) => {
    if (byGr.has(gr)) return byGr.get(gr);
    if (refused >= 5) throw new Error('refused');
    try { const page = await goodreadsById(gr, 1); refused = 0; return page; } catch (e) { refused++; log(`manga by name, page ${gr}: ${e.message}`); throw e; }
  };
  for (const id of due) {
    if (Date.now() > until || wrong >= 4) break;
    try {
      const { page, ...got } = known.has(id) ? await firstVolume(asOne(known.get(id), mal[id].f), here, suggested, read) : { none: 'not on AniList' };
      cache[id] = { ...got, at: Date.now() };
      if (page) pages[bookKey(got)] = { ...page, at: Date.now() }; else if (got.gr) unread++;
      n++; wrong = 0;
      if (got.ratings >= LIKED_RATINGS) found++;
    } catch (e) { wrong++; last = e; log(`manga by name, ${id}: ${e.message}`); }
    if (n % 25 === 0) save();
  }
  save();
  log(`manga by name: ${found} of ${n} found with ${LIKED_RATINGS} ratings or more${unread ? ` (${unread} with their page still to read)` : ''}; ${due.length - n} of the ${all.length} popular ones not listed here left for the next run`);
  if (wrong >= 4) throw new Error(`manga by name: ${last.message}`);
}

/** Goodreads' first volume of an entry, with its page once that has shown it to be manga, or without if it could not be read. here: what the shelf has, by series and by Goodreads id. */
export async function firstVolume(e, here, suggest, read) {
  if (e.adult) return { none: 'adults only' };
  if (e.novel) return { none: 'a novel' };
  const books = [], judged = new Set();
  let none = 'not found', as;
  for (const q of questions(e)) {
    books.push(...await suggest(q));
    const fits = fitting(e, books);
    for (const b of fits) {
      if (judged.has(b.work)) continue;
      if (b.ratings < LIKED_RATINGS) { if (!judged.size) none = 'too few ratings'; continue; }
      judged.add(b.work);
      const title = titleFor(e, b), like = here.get(seriesKey(title));
      // Another series of its name is no reason to leave it out, if that one is linked and by someone else.
      const row = here.get(b.gr) || (like && (!like.malId || sameAuthor(like.author, e.who)) ? like : null);
      if (row) { none = 'listed'; as = row.id; continue; }
      const page = await read(b.gr).catch(() => undefined);
      if (page === null || page?.genres.length === 0) { none = 'no shelves'; continue; }
      if (page && adultsOnly(page.genres)) return { none: 'adults only', seen: books.length };
      if (page && !shelvedManga(page.genres)) { none = 'not manga'; continue; }
      const author = page?.author || b.author;
      return { title, author: LATIN.test(author) ? author : e.who.find((w) => LATIN.test(w)) || author, gr: b.gr, grs: fits.filter((x) => x.work === b.work && x.gr !== b.gr).map((x) => x.gr), raw: b.title, rating: page?.rating ?? b.rating, ratings: page?.count ?? b.ratings, y: e.y, al: e.al, s: e.s, n: e.n, seen: books.length, page };
    }
  }
  return { none, as, seen: books.length };
}

/** What was found, as rows for mangaFound, with their entries' scores. */
export function likedManga(cache = loadCache('manga-lookup'), mal = loadCache('mal-manga')) {
  const all = Object.entries(cache).filter(([id, b]) => b.gr && b.ratings >= LIKED_RATINGS && !MANGA.not[id]).map(([id, b]) => ({ liked: true, title: b.title, author: b.author, gr: b.gr, grs: b.grs, rating: b.rating, ratings: b.ratings, y: b.y,
    fans: { mal: mal[id]?.s ?? null, malN: mal[id]?.s != null ? mal[id].n : null, malId: Number(id), al: b.s, alN: b.s != null ? b.n : null, alId: b.al } }))
    .sort((a, b) => (b.fans.malN || 0) - (a.fans.malN || 0));
  // A book two entries led to is the better known one's.
  return all.filter((b, i) => all.findIndex((x) => x.gr === b.gr) === i);
}
