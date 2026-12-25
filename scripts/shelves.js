/* The site's shelves, in the order they stand, and which titles go on each.

   data/ keeps titles by where their scores come from: films and series (IMDb), books (Goodreads),
   games. On the site, anime films and series share a shelf of their own, and so do manga, so they
   are taken out of the others here, as the site is built. The refresh knows nothing of it. */

const SHELVES = ['games', 'books', 'manga', 'movies', 'shows', 'anime'];
/** The files in data/ a shelf's titles come from. */
const FROM = { games: ['games'], books: ['books'], manga: ['books'], movies: ['movies'], shows: ['shows'], anime: ['movies', 'shows'] };

const isAnime = (r) => (r.tags || []).includes('Anime');
const isManga = (r) => (r.genres || []).includes('Manga & Comics');

/** r without the words in drop: what every title on a shelf is goes without saying there. */
function without(r, field, drop) {
  if (!r[field]) return r;
  const left = r[field].filter((w) => !drop.includes(w)), out = { ...r };
  if (left.length) out[field] = left; else delete out[field];
  return out;
}
const asAnime = (r, film) => ({ ...without(without(r, 'tags', ['Anime']), 'genres', ['Animation']), ...(film ? { film: 1 } : {}) });
const asManga = (r) => without(r, 'genres', ['Manga & Comics', 'Graphic Novels']);

/** { games, books, movies, shows } as in data/, to { shelf: titles }. Anime films have film: 1. */
function shelve(data) {
  return {
    games: data.games,
    books: data.books.filter((r) => !isManga(r)),
    manga: data.books.filter(isManga).map(asManga),
    movies: data.movies.filter((r) => !isAnime(r)),
    shows: data.shows.filter((r) => !isAnime(r)),
    // Most IMDb votes first, as both files are, so the numbers still pack as steps down (pack.js).
    anime: [...data.movies.filter(isAnime).map((r) => asAnime(r, true)), ...data.shows.filter(isAnime).map((r) => asAnime(r, false))]
      .sort((a, b) => (b.votes || 0) - (a.votes || 0)),
  };
}

/** What data/ keeps per title in files of its own (cast, backup trailers), for one shelf's titles. */
function ofShelf(shelf, rows, files) {
  const out = {};
  for (const r of rows) for (const k of FROM[shelf]) if (files[k] && files[k][r.id]) out[r.id] = files[k][r.id];
  return out;
}

module.exports = { SHELVES, FROM, shelve, ofShelf };
