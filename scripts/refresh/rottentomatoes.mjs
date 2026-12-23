/* Rotten Tomatoes scores, critics' (Tomatometer) and audience's (Popcornmeter),
   read from each title's page at the exact path Wikidata records. Both sit in a
   JSON block about a third of the way down, so the download stops as soon as it
   has passed it. */
import { get, log, loadCache, saveCache, fold, decode } from './lib.mjs';

const BASE = 'https://www.rottentomatoes.com/';

async function readUntilScore(res) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let html = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    html += dec.decode(value, { stream: true });
    const at = html.indexOf('media-scorecard-json');
    if ((at >= 0 && html.indexOf('</script>', at) > 0) || html.length > 600000) {
      reader.cancel().catch(() => {});
      break;
    }
  }
  return html;
}

export async function rtScore(path) {
  const res = await get(BASE + path, { type: 'response', paceMs: 700, headers: { Accept: 'text/html' } });
  if (!res) return { missing: true };
  const finalPath = new URL(res.url).pathname.replace(/^\//, '').replace(/\/$/, '');
  if (!/^(m|tv)\//.test(finalPath)) { res.body?.cancel?.(); return { missing: true }; }
  const html = await readUntilScore(res);
  const at = html.indexOf('media-scorecard-json');
  const title = decode((html.match(/<title>([^<|]+)/) || [])[1] || '').trim();
  if (at < 0) return { missing: true, title, path: finalPath };
  const s = html.indexOf('>', at) + 1;
  let card = null;
  try { card = JSON.parse(html.slice(s, html.indexOf('</script>', s))); } catch {}
  const cs = card?.criticsScore || {};
  const score = scoreOf(cs);
  // The page's structured data near the top carries its release date.
  const year = Number((html.match(/"dateCreated":"(\d{4})/) || [])[1]) || null;
  return {
    score: Number.isFinite(score) ? score : null,
    n: cs.reviewCount ?? cs.ratingCount ?? null,
    ...audienceOf(card),
    title,
    year,
    path: finalPath,
  };
}

/* Rotten Tomatoes dropped its scorecard's "score" field in November 2026 (scoreOf now reads
   scorePercent). Pages read between then and the fix came back without a score although they had
   one, and guessed addresses came back as misses: entries carry the parser that read them (p),
   and those read by the old one since the break are read again. */
const PARSER = 2, BROKE = Date.parse('2026-11-03');
export function misread(c) {
  return Boolean(c) && c.p !== PARSER && c.at >= BROKE && (c.none || (c.score == null && !c.missing && !c.mismatch));
}

/** Whether a title's last read stands: read from this address within a month (within six days for
    a title from last year on, whose score still moves as reviews come in; the weekly run reads it
    every week), after the audience score was added, and not misread in November 2026's break. */
export function upToDate(c, t, now = Date.now(), { maxAgeDays = 30, recentDays = 6 } = {}) {
  return Boolean(c) && c.src === t.rt && c.at >= now - (t.recent ? recentDays : maxAgeDays) * 864e5
    && Boolean(c.missing || c.mismatch || 'aud' in c) && !misread(c);
}

/** A scorecard half's score as a number: its score field, or (since November 2026, when RT
    dropped that) its scorePercent, "94%"; null when the page gives none. */
export function scoreOf(half) {
  const v = half?.score != null && half.score !== '' ? half.score : String(half?.scorePercent ?? '').replace('%', '').trim();
  const n = v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * The audience half of a page's scorecard: { aud, audN }. RT publishes how many rated
 * a title only in bands ("25,000+ Ratings", "5,000+ Verified Ratings"), so audN is the
 * band's lower end, as the page itself shows it.
 */
export function audienceOf(card) {
  const a = card?.audienceScore || {};
  const band = String(a.bandedRatingCount || '');
  const score = scoreOf(a);
  // Not out yet (RT hides the score), or too few ratings for RT to give one.
  if (card?.hideAudienceScore || !Number.isFinite(score) || /fewer/i.test(band)) return { aud: null, audN: null };
  return { aud: score, audN: Number(band.replace(/\D/g, '')) || null };
}

/** RT's address for a title: lower case, words joined by underscores ("m/the_dark_knight"). */
export function slugRT(title) {
  // Not fold(): RT keeps a leading "the" ("m/the_dark_knight").
  return decode(String(title)).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/(\d),(?=\d)/g, '$1').replace(/['\u2019]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

// Titles compared without spaces or punctuation: "Alien 3" and "Alien³", "Hara-Kiri" and "Harakiri".
const same = (a, b) => fold(a).replace(/ /g, '') === fold(b).replace(/ /g, '');

/** The addresses RT may have a title at: its name with its year first, then the name alone, then
    (a film of two words) the words run together ("m/trollhunter"). */
export function guessRT(t) {
  const base = slugRT(t.title), at = t.kind === 'shows' ? 'tv/' : 'm/';
  if (!base) return [];
  const paths = [`${at}${base}_${t.year}`, at + base];
  if (at === 'm/' && base.split('_').length === 2) paths.push(at + base.replace('_', ''));
  return paths;
}

/** Whether a guessed page is this title's: the same name ("Ghosts (2021)" is Ghosts), a year within
    two of ours (a foreign film often reaches the US later; a series, within one), and a score, as a
    page without any is too thin to tell a namesake apart. Many series have only the audience's. */
export function isRT(r, t) {
  if (!r || r.missing || !r.year) return false;
  const series = t.kind === 'shows';
  return same(r.title.replace(/\s*\(\d{4}\)\s*$/, ''), t.title) && Math.abs(r.year - t.year) <= (series ? 1 : 2) &&
    (r.score != null || (series && r.aud != null));
}

/**
 * Films and series Wikidata has no Rotten Tomatoes link for (or a wrong one): try RT's own
 * addresses, and keep a page only when it is surely the title's, so a remake or namesake's never is.
 * A recent film (from last year on) is tried again within a week: its score still moves, and its
 * page may not have been up at the last try.
 * titles: [{ id, kind, title, year, recent }]. Cache: { id: { score, n, title, year, path, at } | { none, at } }.
 */
export async function findRT(titles, { budgetMin = 12, maxAgeDays = 90, recentDays = 6, cacheName = 'rt-guess' } = {}) {
  const cache = loadCache(cacheName);
  const now = Date.now();
  const deadline = now + budgetMin * 60e3;
  const due = (t, c) => !c || c.at < now - (t.recent ? recentDays : maxAgeDays) * 864e5 || misread(c);
  const todo = titles.filter((t) => due(t, cache[t.id]));
  let n = 0, found = 0;
  for (const t of todo) {
    if (Date.now() > deadline) break;
    const paths = guessRT(t);
    if (!paths.length) continue;
    let hit = null;
    for (const path of paths) {
      let r;
      try { r = await rtScore(path); } catch (e) { log(`rt find ${path}: ${e.message}`); continue; }
      if (isRT(r, t)) { hit = r; break; }
    }
    cache[t.id] = hit ? { ...hit, at: Date.now(), p: PARSER } : { none: true, at: Date.now(), p: PARSER };
    n++;
    if (hit) found++;
    if (n % 50 === 0) saveCache(cacheName, cache);
  }
  saveCache(cacheName, cache);
  log(`rt find: ${n} of ${todo.length} titles tried, ${found} found`);
  return cache;
}

/**
 * Fetch RT scores for titles ({id, title, rt, recent}) in the order given, skipping
 * any whose last read stands (upToDate), until the time budget runs out.
 */
export async function refreshRT(titles, { budgetMin = 60, maxAgeDays = 30, recentDays = 6, cacheName = 'rt' } = {}) {
  const cache = loadCache(cacheName);
  const others = cacheName === 'rt' ? {} : loadCache('rt');
  const now = Date.now();
  const deadline = now + budgetMin * 60e3;
  const fresh = (c, t) => upToDate(c, t, now, { maxAgeDays, recentDays });
  const todo = titles.filter((t) => t.rt && !fresh(cache[t.id], t) && !fresh(others[t.id], t));
  log(`rt: ${todo.length} of ${titles.length} due`);
  let done = 0, scored = 0, mismatch = 0;
  for (const t of todo) {
    if (Date.now() > deadline) break;
    let r;
    try { r = await rtScore(t.rt); }
    catch (e) { log(`rt ${t.rt}: ${e.message}`); continue; }
    // A page whose title shares nothing with ours is a stale or reused slug.
    if (r.title && !r.missing) {
      const a = fold(r.title), b = fold(t.title);
      if (a && b && !a.includes(b) && !b.includes(a) && !sharesWords(a, b)) { r = { ...r, score: null, mismatch: true }; mismatch++; }
    }
    cache[t.id] = { ...r, src: t.rt, at: Date.now(), p: PARSER };
    done++;
    if (r.score != null) scored++;
    if (done % 100 === 0) { saveCache(cacheName, cache); log(`rt: ${done}/${todo.length}, ${scored} scored, ${mismatch} mismatched`); }
  }
  saveCache(cacheName, cache);
  log(`rt: ${done} fetched, ${scored} scored, ${mismatch} mismatched`);
  return cache;
}

function sharesWords(a, b) {
  const A = new Set(a.split(' ').filter((w) => w.length > 3));
  return b.split(' ').some((w) => w.length > 3 && A.has(w));
}
