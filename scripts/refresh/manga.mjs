/* Manga on Books. A series is one entry, by its first volume. Goodreads has a page for every volume,
   edition and translation, so this says which of them are the same series, and which stands for it. */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, fold } from './lib.mjs';
import { bookGenres } from './taxonomy.mjs';

/** manga.json: names { a series' name in Japanese or on another edition: the one it goes by in English },
    also { Goodreads id: title }, popular series that none of the lists read has;
    not { MyAnimeList id: [title, why] }, popular there but kept off (manga-lookup.mjs);
    novels { Goodreads id: title }, on those lists and shelved as manga, but prose: the novel a manga was made from, illustrated stories. */
export const MANGA = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'refresh', 'manga.json'), 'utf8'));
export const GENRE = 'Manga & Comics';
export const isManga = (b) => (b.genres || []).includes(GENRE);
// Like anime's on IMDb, most of a manga's readers rate it elsewhere: Kaguya-sama has 7,000 ratings on Goodreads.
export const MANGA_RATINGS = 1000;
// One popular on MyAnimeList (manga-lookup.mjs) needs only as many as an anime does on IMDb.
export const LIKED_RATINGS = 100;

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const NUMBERS = { ...Object.fromEntries(WORDS.map((w, i) => [w, i + 1])), i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15 };
const VOLUME = new RegExp(`^(.*?)[\\s,:.\\-–(]*\\b(vol(?:ume)?s?|tome?o?|band|bd|deel|cilt|book)\\b[.:]?\\s*(?:0*(\\d+)|(${WORDS.join('|')})\\b)`, 'i');
// "Vinland Saga Omnibus", "Fullmetal Alchemist: Fullmetal Edition", "Orange: The Complete Collection".
const EDITION = /\s*[,:.–-]\s*[^,:]*\bedition\b.*$|[\s,:.]*\b(?:the )?(?:omnibus|complete (?:manga )?collection|collection|(?:[23]-in-1|deluxe|perfect|ultimate|max|vizbig|(?:collector|master)'?s)(?: edition)?)\b.*$|\s+(?:the )?manga$|\s+[({[](?:the )?(?:manga|manhwa|comic|(?:comic ?\/ ?)?manhua)[)}\]]$/i;
const FOREIGN = /[\u0400-\u04ff\u0600-\u06ff\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const key = (name) => (FOREIGN.test(name) ? name.toLowerCase().replace(/[\s!?！？・~～☆-]+/g, '') : fold(name.replace(/×/g, ' x ').replace(/½/g, '1/2')).replace(/ /g, ''));
const NAMES = new Map(Object.entries(MANGA.names).map(([a, b]) => [key(a), b]));

// What Goodreads writes after a title: "(Death Note, #1)", "(Paperback)".
const ADDED = /\s*\((?:(?:[^()]|\([^()]*\)?)*#[^()]*|[^()]*, \d+|vol[a-z.]* ?[\d-]+|paperback|hardcover|mass market paperback|kindle edition|ebook|nook|comics?|manga|manhwa|manhua|tank[oō]bon[^()]*|bunko|board book|library binding|spiral-bound|unknown binding)\)\s*$/i;
/** A title without that. */
export function plainEdition(title) {
  let t = String(title).trim();
  while (ADDED.test(t)) t = t.replace(ADDED, '');
  return t.replace(/\s+\([^()]*$/, '');   // one its list cut off
}

/** What a title says: { name, vol, english }. "ハイキュー!! 1 [Haikyū!! 1]" is Haikyū!!, volume 1, in Japanese. */
export function mangaTitle(title) {
  // Full-width digits and brackets as plain ones.
  const whole = plainEdition(title).replace(/[（）０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  const foreign = FOREIGN.test(whole);
  // Goodreads adds how a title in another script is read, in brackets.
  const read = foreign && (whole.match(/\[([^\]]*[a-z][^\]]*)\]/i) || whole.match(/\(([^()]*[a-z][^()]*)\)\s*$/i));
  const t = (read ? read[1].replace(/,?\s*#(\d+)$/, ' $1') : whole).trim();
  let m, name = t, vol = 0, english = !foreign, said = true;   // said: the title names its volume in English
  if ((m = t.match(VOLUME)) && m[1]) {
    name = m[1]; vol = m[3] ? Number(m[3]) : NUMBERS[m[4].toLowerCase()];
    if (!/^(vol|book)/i.test(m[2])) english = said = false;
  } else if ((m = t.match(/^(.*?[^\s/:](?:\s*:?\s+|(?<=[a-z])\/))\(?0*(\d{1,2})\)?\s*巻?(?:\s*:.*)?$/)) && !/\b(no|part|season|act|chapter)\.?\s*$/i.test(m[1])) { name = m[1].replace(/\/$/, ''); vol = Number(m[2]); said = false; }
  else if ((m = t.match(/^(.*\S)\s+([IVX]+)$/)) && NUMBERS[m[2].toLowerCase()]) { name = m[1]; vol = NUMBERS[m[2].toLowerCase()]; }
  const plain = name.replace(EDITION, '').replace(/[\s,:([–-]+$/, '') || name;
  const known = NAMES.get(key(plain));
  // own: in English, its volume too; said: and so listed under it as it is.
  return { name: known || plain, vol, english, own: said && !foreign, said: said && !foreign && !known };
}
/** One word per series. */
export const seriesKey = (title) => key(mangaTitle(title).name);

/** The name a manga is listed by: its own, or in English for an edition in another language ("Tokyo Ghoul, Tome 1"). */
export function shelfTitle(title) {
  const t = mangaTitle(title);
  if (t.said || FOREIGN.test(t.name)) return plainEdition(title);
  return t.vol ? `${t.name}, Vol. ${t.vol}` : t.name;
}

// Never a series' own entry, however well rated: a novel, a box or art book, a web comic that was never a book.
export const notOne = (b) => /light novel|\bnovel\b|box(?:ed)? set|artbook|\bart of\b/i.test(b.raw || b.title) || /^not a book$/i.test(b.author || '');
// As with games and anime, what is sold to adults only is left out.
const ADULT = /^(hentai|smut|erotica|pornography)$/i;
export const adultsOnly = (genres) => genres.some((g) => ADULT.test(g));
/** What a Goodreads page's shelves say: manga, and neither a light novel first nor adults only. */
export const shelvedManga = (genres) => bookGenres(genres, []).includes(GENRE) && !adultsOnly(genres)
  && !(genres.findIndex((g) => /^light novel/i.test(g)) >= 0 && genres.findIndex((g) => /^light novel/i.test(g)) < genres.findIndex((g) => /^manga$/i.test(g)));

/** The manga on Goodreads' lists (goodreads-lists.mjs) and in manga.json, as rows named as the shelf names them.
    read(row): what the row's own Goodreads page said, or null while it has not been read. The lists have novels
    and Western comics on them too: what its page shows to be no manga is left out. liked: the popular ones looked up by name. */
export function mangaFound(lists, read = () => null, liked = []) {
  const out = Object.values(lists).filter((b) => b.genre === GENRE)
    .map((b) => ({ title: shelfTitle(b.title), raw: b.title, author: b.author, gr: b.gr, rating: b.rating, ratings: b.count }));
  const at = new Map(out.map((b, i) => [b.gr, i]));
  for (const b of liked) if (at.has(b.gr)) out[at.get(b.gr)] = b; else out.push(b);
  const has = new Set(out.map((b) => b.gr));
  for (const [gr, title] of Object.entries(MANGA.also)) if (!has.has(gr)) out.push({ title, author: '', gr, also: true });
  return out.filter((b) => {
    if (MANGA.novels[b.gr]) return false;
    const page = b.page = read(b);
    if (page && b.also) Object.assign(b, { author: page.author, rating: page.rating, ratings: page.count });
    return !notOne(b) && (!page || shelvedManga(page.genres));
  });
}

/** A series' entries, the one that stands for it first: its first volume, in English, the most rated edition; one already listed stays over its like. */
export function inOrder(entries, listed = new Set(), raws = new Map()) {
  const rank = (b) => {
    // As Goodreads writes it, for a listed one too: its title here may have been put in English.
    const raw = raws.get(b.gr) || b.raw || b.title, t = mangaTitle(raw);
    // A volume 0 is a prequel; a title with no number is the series itself, or all of it.
    // One marked "(Spice & Wolf: Manga, #1)" goes before the novel of that name, and one not yet read is read first.
    return [/(?:^|\s)0(?=\s|:|$)/.test(raw) ? 1.5 : Math.max(t.vol, 1), /\bmanga\b[^()]*#/i.test(raw) ? 0 : 1,
      -(b.ratings || (b.also ? 1e9 : 0)) * (t.own ? 1 : t.english ? 0.99 : 0.6) * (listed.has(b) && t.own ? 1.05 : 1)];
  };
  return entries.map((b) => [rank(b), b]).sort(([a], [b]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(([, b]) => b);
}

/**
 * The books of `listed` (the shelf's manga) and `found` (Goodreads' lists), by series:
 * [{ pick, own: the best of the listed ones, members: the listed ones }]; pick is own unless the lists have a better one,
 * and for a series not listed yet the edition looked up by name (manga-lookup.mjs) if there is one.
 * Same name (unless MyAnimeList has them as two), or the same author and number of ratings: Goodreads counts those per work, so
 * "鬼滅の刃 1 [Kimetsu no Yaiba 1]" and "Demon Slayer, Vol. 1" are found to be one (and "Stepping on
 * Roses, Vol. 1" and "Hadashi de Bara wo Fume": a title without a number is a first volume's). Once taken in, an
 * edition stays so (wasGr), whatever its number of ratings does next.
 */
export function bySeries(listed, found) {
  const all = [], byGr = new Set(), own = new Set(listed);
  for (const b of [...listed, ...found]) if (!b.gr || !byGr.has(b.gr)) { all.push(b); if (b.gr) byGr.add(b.gr); }
  // Goodreads' count for a listed book as the lists have it, so that both were read at one time.
  const now = new Map(found.filter((b) => !b.liked).map((b) => [b.gr, b.ratings])), count = all.map((b) => now.get(b.gr) || b.ratings || 0);
  const vols = all.map((b) => Math.max(mangaTitle(b.title).vol, 1));
  const parent = all.map((_, i) => i);
  const root = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  // Two that go by other entries on MyAnimeList are two series, though of one name (Wind Breaker, and Wind Breaker) or as often rated.
  const ids = all.map((b) => b.fans?.malId || b.malId);
  const join = (i, j) => {
    const a = root(i), b = root(j);
    if (a === b || (ids[a] && ids[b] && ids[a] !== ids[b])) return;
    parent[b] = a; ids[a] = ids[a] || ids[b];
  };
  const names = new Map(), authors = new Map();
  all.forEach((b, i) => {
    const k = seriesKey(b.title), a = fold(b.author || '');
    if (names.has(k)) join(names.get(k), i); else names.set(k, i);
    if (!a || count[i] < 500) return;
    const same = authors.get(a) || authors.set(a, []).get(a);
    for (const j of same) if (vols[i] === vols[j] && Math.abs(count[j] - count[i]) <= Math.max(2, count[i] * 0.0002)) join(j, i);
    same.push(i);
  });
  const at = new Map(all.map((b, i) => [b.gr, i]));
  all.forEach((b, i) => { for (const gr of b.wasGr || b.grs || []) if (at.has(gr)) join(i, at.get(gr)); });
  const groups = new Map(), raws = new Map(found.map((b) => [b.gr, b.raw]));
  all.forEach((b, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(b); });
  return [...groups.values()].map((l) => {
    const members = l.filter((b) => own.has(b));
    const liked = !members.length && l.find((b) => b.liked);
    return { pick: liked || inOrder(l, own, raws)[0], own: members.length ? inOrder(members, own, raws)[0] : null, members, all: l };
  });
}

/** The rows found whose own Goodreads pages decide what is listed: each series' pick from the lists, most rated first. */
export function mangaToRead(listed, found) {
  return bySeries(listed.filter(isManga), found).filter((s) => s.pick !== s.own && (worthListing(s.pick) || s.pick.also))
    .map((s) => s.pick).sort((a, b) => (b.ratings || 0) - (a.ratings || 0));
}

/** Of a series' picks, the ones worth listing: a first volume, rated often enough, with a name in Latin letters. */
export const worthListing = (b) => (b.ratings || 0) >= (b.liked ? LIKED_RATINGS : MANGA_RATINGS) && mangaTitle(b.title).vol <= 1
  && !FOREIGN.test(b.title) && !notOne(b);

/**
 * The shelf's rows with its manga one per series: `rows` is changed in place, and what was added returned.
 * make(b, page) builds a row for a book from the lists whose page has been read.
 */
export function listManga(rows, found, make) {
  const added = [], taken = new Set(rows.flatMap((r) => r.was || []));
  for (const s of bySeries(rows.filter(isManga), found)) {
    let row = s.own;
    if (s.pick !== s.own) {
      const next = s.pick.page && worthListing(s.pick) && make(s.pick, s.pick.page);
      if (next) {
        // A better edition of a series already here takes its place, and its id: that is what people saved.
        if (row) Object.assign(row, next, { wasGr: [...(row.wasGr || []), row.gr], id: row.id, blurb: row.blurb || null, cv: row.cv, year: Math.min(row.year || Infinity, next.year || Infinity) });
        else if (!taken.has(next.id)) { rows.push(row = next); added.push(next); }
      }
    }
    if (!row) continue;
    row.title = shelfTitle(row.title);
    const gone = s.members.filter((b) => b !== row);
    // The Goodreads ids too: an import names the edition someone read.
    const ids = new Set([...(row.wasGr || []), ...gone.flatMap((b) => [b.gr, ...(b.wasGr || [])])].filter((gr) => gr && gr !== row.gr));
    row.wasGr = ids.size ? [...ids] : null;
    if (!gone.length) continue;
    row.was = [...new Set([...(row.was || []), ...gone.flatMap((b) => [b.id, ...(b.was || [])])])];
    for (const b of gone) rows.splice(rows.indexOf(b), 1);
  }
  return added;
}
