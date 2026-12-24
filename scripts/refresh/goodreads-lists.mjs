/* New books from Goodreads' own genre lists ("Listopia"). Each list row
   carries the book's Goodreads id, title, author, average rating and number
   of ratings, so a book enters the catalogue with a rating read straight
   from Goodreads. /list/ is not disallowed by Goodreads' robots.txt. */
import { get, log, loadCache, saveCache, decode } from './lib.mjs';

const GR = 'https://www.goodreads.com';
const MANGA = 'Manga & Comics';

/* Shelf genre -> Goodreads list tags, and the words a list's title must
   contain to count as that genre's list. Most specific genres first: a book
   on both a manga list and a fantasy list is filed as manga. */
export const GENRE_LISTS = [
  ['Manga & Comics', ['manga'], /manga/i],
  ['Graphic Novels', ['graphic-novels', 'comics'], /graphic novel|comic/i],
  ['Children & Middle Grade', ['middle-grade', 'childrens'], /middle.grade|children/i],
  ['Young Adult', ['young-adult'], /young adult|\bya\b/i],
  ['Horror', ['horror'], /horror/i],
  ['Science Fiction', ['science-fiction'], /science fiction|sci-fi|scifi/i],
  ['Fantasy', ['fantasy'], /fantasy/i],
  ['Romance', ['romance'], /romance/i],
  ['Crime & Detective', ['crime', 'detective'], /crime|detective/i],
  ['Mystery & Thriller', ['thriller', 'mystery'], /thriller|mystery|mysteries|suspense/i],
  ['Historical Fiction', ['historical-fiction'], /historical fiction/i],
  ['Poetry & Essays', ['poetry', 'essays'], /poetry|poems|essays/i],
  ['Memoir & Biography', ['memoir', 'biography'], /memoir|biograph/i, true],
  ['History & Politics', ['history', 'politics'], /history|politic/i, true],
  ['Science & Nature', ['science', 'nature'], /science|nature/i, true],
  ['Philosophy & Psychology', ['philosophy', 'psychology'], /philosoph|psycholog/i, true],
  ['Business & Self-Help', ['self-help', 'business'], /self.help|business/i, true],
  ['Health & Wellbeing', ['health', 'nutrition'], /health|nutrition|wellness/i, true],
  ['Travel & Food', ['travel', 'food'], /travel|food|cooking/i, true],
  ['Art, Music & Film', ['art', 'music'], /\bart\b|\bmusic|film/i, true],
  ['Classics', ['classics'], /classic/i],
  ['Literary Fiction', ['literary-fiction'], /literary fiction/i],
];

/* Manga is read from lists chosen by hand, and from the books readers shelve as manga most: a tag's first
   lists, voted on for fifteen years, leave out most of today's big series (Chainsaw Man, Jujutsu Kaisen).
   Their Western comics and novels go by their own pages (manga.mjs). { list: pages } */
const MANGA_LISTS = { 108216: 5, 17492: 2, 82042: 3, 74343: 2, 19480: 2, 4565: 3, 5168: 2, 33436: 1, 155260: 2, 46128: 2, 33184: 1,
  68881: 2, 17664: 2, 23314: 2, 33367: 1, 35399: 1, 1764: 3, 28241: 2, 4535: 2, 5610: 2, 24535: 2, 2044: 2 };
const MANGA_SHELVES = ['manga', 'shounen', 'shonen', 'seinen', 'shoujo', 'josei', 'manhwa', 'webtoon', 'manga-series', 'horror-manga', 'romance-manga'];
/* Raised when these change, so that the next run reads them again rather than in a month. */
const MANGA_VERSION = 3;

/* Lists that are about something else: a year, a debut crop, cover art,
   a season, a reading challenge, a single author. */
const OFF_TOPIC = /\b(19|20)\d\ds?\b|debut|anticipated|upcoming|cover|protagonist|retelling|challenge|giveaway|to.read|tbr|summer|winter|spring|autumn|beach|book club|books? i |\bmy\b|series about|for (girls|boys|kids who)/i;

function listScore(title, genre) {
  const [, , re, nonfiction] = GENRE_LISTS.find((g) => g[0] === genre);
  if (!re.test(title) || OFF_TOPIC.test(title)) return -1;
  // A list that names a second genre ("Science Fiction & Fantasy") cannot file a book as either.
  if (GENRE_LISTS.some(([g, , other]) => g !== genre && other.test(title.replace(re, '')))) return -1;
  if (nonfiction && /fiction|novel/i.test(title) && !/non.?fiction/i.test(title)) return -1;
  return /^(the )?(best|greatest|top|essential|must.read|favou?rite|all.time)/i.test(title) ? 3 : 1;
}

async function listsForTag(tag, genre, take) {
  const out = [];
  for (const page of [1, 2]) {
    const html = await get(`${GR}/list/tag/${tag}?page=${page}`, { type: 'text', paceMs: 2200 });
    if (!html) break;
    let order = out.length;
    for (const m of html.matchAll(/href="\/list\/show\/(\d+)\.[^"]*"[^>]*>([^<]+)</g)) {
      const [, id, raw] = m;
      const title = decode(raw).trim();
      if (out.some((x) => x.id === id)) continue;
      const score = listScore(title, genre);
      if (score > 0) out.push({ id, title, score, order: order++ });
    }
  }
  // Best-named lists first; within a score, the tag page's own popularity order.
  return out.sort((a, b) => b.score - a.score || a.order - b.order).slice(0, take);
}

/** The books of a list page, or of a shelf's page (/shelf/show/manga: the fifty shelved so most often). */
export function parseList(html) {
  const rows = [], name = (s) => decode(s || '').trim().replace(/Ì„/g, '\u0304').normalize('NFC');   // "ShoÌ„ko" is Shōko
  for (const div of html.split('<div class="elementList"').slice(1)) {
    const [, id, title] = div.match(/class="bookTitle" href="\/book\/show\/(\d+)[^"]*">([^<]+)</) || [];
    const author = (div.match(/class="authorName"[^>]*><span itemprop="name">([^<]+)</) || [])[1];
    const m = div.match(/avg rating ([\d.]+)\s*(?:—|&mdash;)\s*([\d,]+)\s*rating/);
    if (id && m) rows.push({ gr: id, title: decode(title).trim(), author: name(author), rating: Number(m[1]), count: Number(m[2].replace(/,/g, '')) });
  }
  for (const tr of html.split('<tr itemscope itemtype="http://schema.org/Book">').slice(1)) {
    const id = (tr.match(/href="\/book\/show\/(\d+)/) || [])[1];
    const title = (tr.match(/<span itemprop='name' role='heading'[^>]*>([^<]+)</) || [])[1];
    const author = (tr.match(/class="authorName"[^>]*><span itemprop="name">([^<]+)</) || [])[1];
    const m = tr.match(/([\d.]+) avg rating &mdash; ([\d,]+) rating/);
    if (!id || !title || !m) continue;
    rows.push({ gr: id, title: decode(title).trim(), author: name(author), rating: Number(m[1]), count: Number(m[2].replace(/,/g, '')) });
  }
  return rows;
}

/**
 * Crawl the best-matching lists for every genre. Returns the cache:
 * { books: { <gr id>: { title, author, rating, count, genre, at } }, lists: {...}, at }
 */
export async function crawlGenreLists({ listsPerGenre = 2, pages = 3, maxAgeDays = 25, force = false, budgetMin = 40 } = {}) {
  const cache = loadCache('goodreads-lists', { books: {}, lists: {} });
  const all = force || !cache.at || Date.now() - cache.at >= maxAgeDays * 864e5;
  const genres = all ? GENRE_LISTS : GENRE_LISTS.filter(([g]) => g === MANGA && cache.manga !== MANGA_VERSION);
  if (!genres.length) return cache;
  const deadline = Date.now() + budgetMin * 60e3;
  const books = {};
  let complete = true;
  const read = async (path, name) => {
    try { const html = await get(GR + path, { type: 'text', paceMs: 2200 }); return html ? parseList(html) : []; }
    catch (e) { log(`goodreads ${name}: ${e.message}`); return null; }
  };
  for (const [genre, tags] of genres) {
    // Out of time: keep what earlier crawls found and pick up the rest next run.
    if (Date.now() > deadline) { complete = false; break; }
    if (genre === MANGA) {
      const pages = [...MANGA_SHELVES.map((s) => [`/shelf/show/${s}`, `shelf ${s}`]),
        ...Object.entries(MANGA_LISTS).flatMap(([id, n]) => Array.from({ length: n }, (_, i) => [`/list/show/${id}?page=${i + 1}`, `list ${id} p${i + 1}`]))];
      let empty = 0, failed = 0;
      for (const [path, name] of pages) {
        const rows = await read(path, name);
        // Out of time, or refused four times over: the same as when the lists run out of time.
        failed = rows ? 0 : failed + 1;
        if (failed >= 4 || Date.now() > deadline) { complete = false; break; }
        if (!rows?.length) { empty++; continue; }
        for (const r of rows) if (!books[r.gr]) books[r.gr] = { ...r, genre, at: Date.now() };
      }
      log(`goodreads lists: ${genre} via ${pages.length - empty} of ${pages.length} pages; ${Object.keys(books).length} books`);
      // Half of them empty is Goodreads failing: what earlier crawls found stands, and the next run tries again.
      if (empty > pages.length / 2) complete = false;
      continue;
    }
    const lists = [], take = listsPerGenre;
    for (const tag of tags) {
      try { for (const l of await listsForTag(tag, genre, take)) if (!lists.some((x) => x.id === l.id)) lists.push(l); }
      catch (e) { log(`goodreads tag ${tag}: ${e.message}`); }
    }
    cache.lists[genre] = lists.sort((a, b) => b.score - a.score).slice(0, take);
    for (const l of cache.lists[genre]) {
      for (let p = 1; p <= pages; p++) {
        const rows = await read(`/list/show/${l.id}?page=${p}`, `list ${l.id} p${p}`) || [];
        if (!rows.length) break;
        // First genre to claim a book keeps it: the order above runs most specific first.
        for (const r of rows) if (!books[r.gr]) books[r.gr] = { ...r, genre, at: Date.now() };
      }
    }
    log(`goodreads lists: ${genre} via ${cache.lists[genre].map((l) => l.title).join(' / ') || 'nothing'}; ${Object.keys(books).length} books so far`);
  }
  // Manga read alone takes the place of the manga there was; a crawl cut short adds to it.
  const kept = !complete ? cache.books : all ? {} : Object.fromEntries(Object.entries(cache.books).filter(([, b]) => b.genre !== MANGA));
  cache.books = { ...kept, ...books };
  if (complete) { if (all) cache.at = Date.now(); cache.manga = MANGA_VERSION; }
  saveCache('goodreads-lists', cache);
  return cache;
}
