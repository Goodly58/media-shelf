/* Steam: review scores, artwork and player tags from the store's own browse API, and every game on
   Steam with its review count from the store's search, for finding the ones the catalogue lacks.
   (The list and the tags came from SteamSpy until December 2026: its list missed hundreds of big
   games, it had no tags for many new ones, and its server was too busy to answer most Mondays.) */
import { get, log, loadCache, saveCache } from './lib.mjs';
import { steamDate } from './gametrailers.mjs';

const BROWSE = 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/';
/** The store's browse API for up to 50 apps at once, asking for the given parts of each. */
function browse(appIds, dataRequest) {
  const input = { ids: appIds.map((appid) => ({ appid })), context: { language: 'english', country_code: 'US' }, data_request: dataRequest };
  return get(`${BROWSE}?input_json=${encodeURIComponent(JSON.stringify(input))}`, { paceMs: 1500 });
}

/** A game's review score as the store shows it ("Very Positive, 92%"): the share of positive
    reviews and their count, from a browse API item; no score without reviews. */
export function reviewSummary(it) {
  const s = it && it.reviews && it.reviews.summary_filtered;
  return s && s.review_count > 0 && Number.isFinite(s.percent_positive) ? { score: s.percent_positive, n: s.review_count } : { score: null, n: 0 };
}

/* Review scores, 50 games a request. (Steam's appreviews endpoint, read one game at a time until
   November 2026, now sends every request to the store's front page.) A game the store no longer
   lists stays due and is asked again next time. */
export async function refreshReviews(appIds, { budgetMin = 60, maxAgeDays = 14 } = {}) {
  const cache = loadCache('steam-reviews');
  const stale = Date.now() - maxAgeDays * 864e5;
  const deadline = Date.now() + budgetMin * 60e3;
  const todo = appIds.filter((id) => !cache[id] || cache[id].at < stale || !cache[id].name);
  log(`steam reviews: ${todo.length} of ${appIds.length} due`);
  let done = 0;
  for (let i = 0; i < todo.length; i += 50) {
    if (Date.now() > deadline) break;
    let j;
    try { j = await browse(todo.slice(i, i + 50), { include_reviews: true }); }
    catch (e) { log(`steam reviews batch ${i}: ${e.message}`); continue; }
    for (const it of j?.response?.store_items || []) {
      if (!it || it.success !== 1 || !it.appid) continue;
      // With Steam's name for the game: the merge checks that the id is really this game's.
      cache[it.appid] = { ...reviewSummary(it), name: it.name, at: Date.now() };
      done++;
    }
  }
  saveCache('steam-reviews', cache);
  log(`steam reviews: ${done} read`);
  return cache;
}

/** A browse API item's player tags by name, most-voted first. names: { tagid: name }. */
export function tagsOf(it, names) {
  return ((it && it.tags) || []).slice().sort((a, b) => (b.weight || 0) - (a.weight || 0)).map((t) => names.get(t.tagid)).filter(Boolean);
}

/* Player tags, 50 games a request. A game the store no longer lists, or shows without tags,
   keeps the ones it had. */
export async function refreshTags(appIds, { budgetMin = 60, maxAgeDays = 30 } = {}) {
  const cache = loadCache('steam-tags');
  const stale = Date.now() - maxAgeDays * 864e5;
  const deadline = Date.now() + budgetMin * 60e3;
  const todo = appIds.filter((id) => !cache[id] || cache[id].at < stale || !(cache[id].tags || []).length);
  log(`steam tags: ${todo.length} of ${appIds.length} due`);
  if (!todo.length) return cache;
  const list = await get('https://api.steampowered.com/IStoreService/GetTagList/v1/?language=english', { paceMs: 1500 });
  const names = new Map((list?.response?.tags || []).map((t) => [t.tagid, t.name]));
  if (!names.size) throw new Error('steam tags: no list of tag names');
  let done = 0;
  for (let i = 0; i < todo.length; i += 50) {
    if (Date.now() > deadline) break;
    let j;
    try { j = await browse(todo.slice(i, i + 50), { include_tag_count: 20 }); }
    catch (e) { log(`steam tags batch ${i}: ${e.message}`); continue; }
    for (const it of j?.response?.store_items || []) {
      if (!it || it.success !== 1 || !it.appid) continue;
      const tags = tagsOf(it, names);
      cache[it.appid] = { tags: tags.length ? tags : cache[it.appid]?.tags || [], at: Date.now() };
      done++;
    }
  }
  saveCache('steam-tags', cache);
  log(`steam tags: ${done} read`);
  return cache;
}

/** The games in a store search answer with at least min reviews: [{ appId, name, reviews }]. */
export function listed(r, min) {
  return ((r && r.store_items) || []).map((i) => ({ appId: i.appid, name: i.name, reviews: reviewSummary(i).n })).filter((a) => a.appId && a.reviews >= min);
}

/**
 * Every released game on Steam with at least min reviews, from the store's search: all of its
 * games (some 145,000) in the order of their ids, 1,000 a request. A page that will not come is
 * left for next week, unless several will not.
 */
export async function popularApps({ min = 1000 } = {}) {
  const out = new Map();
  let failed = 0;
  for (let start = 0, total = 1; start < total; start += 1000) {
    const input = {
      query: { start, count: 1000, sort: 2, filters: { released_only: true, type_filters: { include_games: true } } },
      context: { language: 'english', country_code: 'US', steam_realm: 1 }, data_request: { include_reviews: true },
    };
    let r = null;
    try { r = (await get(`https://api.steampowered.com/IStoreQueryService/Query/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`, { paceMs: 800, timeout: 60000 }))?.response; }
    catch (e) { log(`steam list at ${start}: ${e.message}`); }
    if (!r?.metadata?.total_matching_records) {
      if (!start || ++failed > 5) throw new Error('the store search stopped answering');
      continue;
    }
    total = r.metadata.total_matching_records;
    for (const a of listed(r, min)) out.set(a.appId, a);
  }
  log(`steam list: ${out.size} games with ${min}+ reviews${failed ? `, ${failed} pages missing` : ''}`);
  return [...out.values()];
}

/** Store metadata: is it a game, when did it release, is it still listed, is it for adults only
    (Steam's own label for explicit sexual content, id 3). */
export async function appDetails(appId) {
  const j = await get(`https://store.steampowered.com/api/appdetails?appids=${appId}&l=english`, { paceMs: 1600 });
  const d = j?.[appId];
  if (!d?.success) return null;
  const x = d.data;
  const year = Number((x.release_date?.date || '').match(/\d{4}/)?.[0]) || null;
  return {
    type: x.type, name: x.name, year, day: steamDate(x.release_date?.date), comingSoon: Boolean(x.release_date?.coming_soon),
    genres: (x.genres || []).map((g) => g.description),
    isFree: Boolean(x.is_free),
    adult: (x.content_descriptors?.ids || []).includes(3),
  };
}

/* Exact artwork paths from the store's own browse API, 50 apps per request.
   Art uploaded since 2024 lives under hashed folders, so the old fixed
   /steam/apps/<id>/library_600x900.jpg address 404s for new games. */
const ASSET_BASE = 'https://shared.akamai.steamstatic.com/store_item_assets/';
/* Art of a game the store no longer lists: often still at its plain address, sometimes gone. */
async function keptArt(appId) {
  const at = async (file) => {
    const url = `${ASSET_BASE}steam/apps/${appId}/${file}`;
    return (await get(url, { method: 'HEAD', type: 'response', paceMs: 200, retries: 1 })) ? url : null;
  };
  const lib = await at('library_600x900.jpg');
  return { lib, header: lib ? null : await at('header.jpg') };
}
export async function refreshAssets(appIds, { maxAgeDays = 30 } = {}) {
  const cache = loadCache('steam-assets');
  const stale = Date.now() - maxAgeDays * 864e5;
  // (With neither, and no word on what is kept: from before that was looked at.)
  const todo = appIds.filter((id) => !cache[id] || cache[id].at < stale || (!cache[id].lib && !cache[id].header && !cache[id].kept));
  log(`steam assets: ${todo.length} of ${appIds.length} due`);
  for (let i = 0; i < todo.length; i += 50) {
    const chunk = todo.slice(i, i + 50);
    let j;
    try { j = await browse(chunk, { include_assets: true }); }
    catch (e) { log(`steam assets batch ${i}: ${e.message}`); continue; }
    const seen = new Set();
    for (const it of j?.response?.store_items || []) {
      const a = it.assets;
      const url = (f) => (a && f ? ASSET_BASE + a.asset_url_format.replace('${FILENAME}', f).replace(/\?.*$/, '') : null);
      cache[it.appid] = { lib: url(a?.library_capsule), header: url(a?.header), at: Date.now() };
      seen.add(it.appid);
    }
    for (const id of chunk) if (!seen.has(id)) {
      try { cache[id] = { ...(await keptArt(id)), kept: true, at: Date.now() }; }
      catch (e) { log(`steam art of ${id}: ${e.message}`); }
    }
  }
  saveCache('steam-assets', cache);
  return cache;
}
