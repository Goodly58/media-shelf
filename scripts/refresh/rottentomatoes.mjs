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
  const about = aboutOf(html);
  return {
    score: Number.isFinite(score) ? score : null,
    n: cs.reviewCount ?? cs.ratingCount ?? null,
    ...audienceOf(card),
    title,
    year: Number(String(about.day || '').slice(0, 4)) || null,
    path: finalPath,
    age: ratedOf(html),
    about,
  };
}

/** The title's own block of a page's structured data (near its top, before the scores). */
function dataOf(html) {
  for (const m of String(html).matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try { const j = JSON.parse(m[1]); if (/^(TVSeries|Movie)$/.test(j['@type'])) return j; } catch {}
  }
  return {};
}
/** The age rating it gives ("R"), or null. */
export const ratedOf = (html) => { const r = dataOf(html).contentRating; return typeof r === 'string' && r ? r : null; };

/** What a page's structured data says of its title: the cast and the crew it lists, the day it came out, and its genres. */
export function aboutOf(html) {
  const d = dataOf(html);
  const names = (v) => [].concat(v || []).map((p) => p?.name).filter(Boolean).map(decode);
  return {
    cast: names(d.actor), crew: [d.director, d.creator, d.author, d.producer].flatMap(names),
    day: d.dateCreated || null, genres: [].concat(d.genre || []),
  };
}

/* Rotten Tomatoes dropped its scorecard's "score" field in November 2026 (scoreOf now reads
   scorePercent). Pages read between then and the fix came back without a score although they had
   one: entries carry the parser that read them (p), and those the old one read are read again. */
const PARSER = 2, BROKE = Date.parse('2026-11-03');
export function misread(c) {
  return Boolean(c) && c.p !== PARSER && c.at >= BROKE && c.score == null && !c.missing && !c.mismatch;
}

/** Whether a title's last read stands: read from this address within a month (within six days for
    a title from last year on, whose score still moves as reviews come in; the weekly run reads it
    every week), after the audience score was added, not misread in November 2026's break, and, if
    it was taken for another title's page, by today's rule (isRT). */
export function upToDate(c, t, now = Date.now(), { maxAgeDays = 30, recentDays = 6 } = {}) {
  return Boolean(c) && c.src === t.rt && c.at >= now - (t.recent ? recentDays : maxAgeDays) * 864e5
    && Boolean(c.missing || 'aud' in c) && (!c.mismatch || c.mismatch === RULE) && !misread(c);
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
/** Whether a page is named after the title, or its original title: "Ghosts (2021)" is Ghosts. */
export function named(page, t) {
  const name = page.title.replace(/\s*\(\d{4}\)\s*$/, '');
  return same(name, t.title) || same(name, t.original || '');
}

/** The addresses RT may have a title at, likeliest first: its name with its year, its name alone, a
    film's two words run together ("m/trollhunter"), its name without "The", with the underscore RT
    leaves for a last "?" or "%", and with the next year (when it reached the US). Then the same for
    its original name: "Bordertown" is at "tv/sorjonen". Which of them is the title's, isRT tells. */
export function guessRT(t) {
  const at = t.kind === 'shows' ? 'tv/' : 'm/', out = [];
  for (const name of [t.title, t.original]) {
    const base = name ? slugRT(name) : '';
    if (!base) continue;
    out.push(`${base}_${t.year}`, base);
    if (at === 'm/' && base.split('_').length === 2) out.push(base.replace('_', ''));
    if (base.startsWith('the_')) out.push(base.slice(4));
    if (/[^\p{L}\p{N}]$/u.test(name.trim())) out.push(base + '_');
    out.push(`${base}_${t.year + 1}`);
  }
  return [...new Set(out)].map((p) => at + p);
}

// A person's name to compare: no accents, spaces, nickname (Vivienne "VivziePop" Medrano) or birth year.
const person = (n) => fold(String(n).replace(/"[^"]*"|\([^)]*\)/g, ' ')).replace(/ /g, '');
const people = (l) => new Set((l || []).map(person).filter(Boolean));

/** How many people a page lists who are also in the title's cast or crew. */
function inCommon(r, t) {
  const ours = people(t.who);
  return [...people([...r.about.cast, ...r.about.crew])].filter((n) => ours.has(n)).length;
}

/**
 * Whether a page is about this title, by who made it and when it came out. A name and a year are
 * not enough: Canada's Heartland and a hospital drama called Heartland both began in 2007.
 * true: two people are in both casts or crews within two years (one is enough where a side lists no
 * cast; a remake by the same director has one), or three further apart, as RT may date a film by its
 * re-release; or it came out the same month. false: two casts with nobody in common. null: it can't
 * be told.
 * t: { kind, title, original, year, day, genres, who: its cast, directors and creators }.
 */
export function isRT(r, t) {
  if (!r?.about) return null;
  const { cast, crew, day, genres } = r.about;
  const met = inCommon(r, t), casts = cast.length >= 3 && people(t.who).size >= 3;
  const apart = r.year ? Math.abs(r.year - t.year) : 0;
  if ((met >= (casts ? 2 : 1) && apart <= 2) || (met >= 3 && (t.kind === 'movies' || apart <= 4))) return true;
  const month = Boolean(day && t.day) && Math.abs(Date.parse(day) - Date.parse(t.day)) <= 31 * 864e5;
  // With the same name and month too, nobody in common may be another season's cast (Medici) or
  // another series (the BBC's War of the Worlds and Canal+'s, weeks apart).
  if (!met && casts) return month && named(r, t) ? null : false;
  if (month) return true;
  // Cartoons often list nobody: there the name and the year have to do.
  const drawn = !cast.length && !crew.length && /anim/i.test(genres.join()) && (t.genres || []).includes('Animation');
  return drawn && named(r, t) && (r.year ? apart <= 2 : r.title.includes(`(${t.year})`)) ? true : null;
}

// The rule isRT follows: a score found by an older one is looked at again, and so is a link it turned
// down. A search that found no score stands if it was by rule 2 or later, as 3 only asks for more.
export const RULE = 3;
const FRUITLESS = 2;

/** Whether the last search for a title's page stands: by a rule still good, and within three months
    (within six days for a title from last year on). */
export function searched(c, t, now = Date.now(), { maxAgeDays = 90, recentDays = 6 } = {}) {
  if (!c) return false;
  const scored = c.score != null || c.aud != null;
  return c.rule >= (scored ? RULE : FRUITLESS) && c.at >= now - (t.recent ? recentDays : maxAgeDays) * 864e5;
}

/**
 * Films and series Wikidata has no Rotten Tomatoes link for (or a wrong one, or one to a page
 * without scores, as RT has two for some titles): try RT's own addresses, and keep a page only when
 * it is surely the title's (isRT), so a remake or namesake's never is. A recent film (from last year
 * on) is tried again within a week: its score still moves, and its page may not have been up at the
 * last try.
 * titles: [{ id, kind, title, original, year, day, genres, who, recent }].
 * Cache: { id: { score, n, aud, audN, title, year, path, rule, at } | { none, rule, at } }.
 */
export async function findRT(titles, { budgetMin = 12, cacheName = 'rt-guess' } = {}) {
  const cache = loadCache(cacheName);
  const now = Date.now();
  const deadline = now + budgetMin * 60e3;
  const todo = titles.filter((t) => !searched(cache[t.id], t, now));
  let n = 0, found = 0;
  for (const t of todo) {
    if (Date.now() > deadline) break;
    const paths = guessRT(t);
    if (!paths.length) continue;
    let hit = null, most = 0;
    for (const path of paths) {
      let r;
      try { r = await rtScore(path); } catch (e) { log(`rt find ${path}: ${e.message}`); continue; }
      if (!isRT(r, t)) continue;
      // Of two pages for a title, the one with a score is the one to show, unless it shares far
      // fewer people with the title: that is a remake's.
      const { about, ...page } = r, scored = r.score != null || r.aud != null, met = inCommon(r, t);
      if (hit && (!scored || met * 2 < most)) continue;
      hit = page; most = met;
      if (scored) break;
    }
    cache[t.id] = { ...(hit || { none: true }), rule: RULE, at: Date.now() };
    n++;
    if (hit && (hit.score != null || hit.aud != null)) found++;
    if (n % 50 === 0) saveCache(cacheName, cache);
  }
  saveCache(cacheName, cache);
  log(`rt find: ${n} of ${todo.length} titles tried, ${found} found`);
  return cache;
}

/**
 * Fetch RT scores for titles ({id, title, rt, recent, and what isRT needs}) in the order given, skipping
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
    // Another title's page (a stale or reused address, or a wrong link): nobody in common, or where
    // the page doesn't say who is in it, a name that shares nothing with ours.
    const own = isRT(r, t);
    if (own === false || (own == null && !r.missing && strange(r.title, t.title))) { r = { ...r, score: null, mismatch: RULE }; mismatch++; }
    const { about, ...page } = r;
    cache[t.id] = { ...page, src: t.rt, at: Date.now(), p: PARSER };
    done++;
    if (r.score != null) scored++;
    if (done % 100 === 0) { saveCache(cacheName, cache); log(`rt: ${done}/${todo.length}, ${scored} scored, ${mismatch} mismatched`); }
  }
  saveCache(cacheName, cache);
  log(`rt: ${done} fetched, ${scored} scored, ${mismatch} mismatched`);
  return cache;
}

function strange(theirs, ours) {
  const a = fold(theirs || ''), b = fold(ours);
  if (!a || !b || a.includes(b) || b.includes(a)) return false;
  const A = new Set(a.split(' ').filter((w) => w.length > 3));
  return !b.split(' ').some((w) => w.length > 3 && A.has(w));
}
