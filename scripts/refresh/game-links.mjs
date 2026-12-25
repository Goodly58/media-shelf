/* Steam pages for the games Metacritic has scored that came without one. The weekly list (steam.mjs)
   finds a listed game's page only among those with 1,000 or more reviews, so smaller ones had no
   Steam score, tags or trailers, and no cover, since a game's cover is Steam's. Each is looked up
   once in the store's own search, and again every two months while it is not found. */
import { get, log, loadCache, saveCache, fold } from './lib.mjs';
import { plainTitle } from './merge.mjs';
import { appDetails } from './steam.mjs';

/** The store search's answer for a title: [{ id, name }], the likeliest first. */
async function search(title) {
  // (A dash before a word would leave out what has it.)
  const term = plainTitle(title).replace(/[^\p{L}\p{N}']+/gu, ' ').trim();
  const j = await get(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=US`, { paceMs: 1600 });
  if (!Array.isArray(j?.items)) throw new Error('no answer from the store search');
  return j.items.map((x) => ({ id: x.id, name: x.name }));
}

const name = (s) => fold(plainTitle(s)).replace(/ (content pack|expansion|expansion pack|dlc)$/, '');
/**
 * What of a search's answer may be the game: 'same' name, or a 'longer' one, which only adds a line
 * after a colon, a dash or a slash ("AUDICA: Rhythm Shooter"). Anything else is another game.
 */
export function likeness(title, steamName) {
  const a = name(title), b = name(steamName);
  if (!a || !b) return null;
  if (a.replace(/ /g, '') === b.replace(/ /g, '')) return 'same';
  const parts = plainTitle(steamName).split(/:\s|\s[-–—/]\s/);
  return parts.length > 1 && name(parts[0]) === a ? 'longer' : null;
}

/**
 * The one of candidates ([{ id, like, type, year, comingSoon, adult }]) that is the game, or null.
 * One of the same name: a game, or an add-on Metacritic scored by itself, out within two years of
 * its year. One of a longer name: a game out in the very year, and the only such one.
 */
export function pickPage(year, candidates) {
  const out = candidates.filter((c) => !c.comingSoon && !c.adult);
  const near = (c, n) => !year || !c.year || Math.abs(c.year - year) <= n;
  const same = out.filter((c) => c.like === 'same' && (c.type === 'game' || c.type === 'dlc') && near(c, 2));
  if (same.length) return same.sort((a, b) => (b.type === 'game') - (a.type === 'game') || Math.abs((a.year || 0) - year) - Math.abs((b.year || 0) - year))[0];
  const longer = out.filter((c) => c.like === 'longer' && c.type === 'game' && year && c.year === year);
  return longer.length === 1 ? longer[0] : null;
}

/** games: [{ id, title, year }] without a Steam page. Keeps { id: { appId or null, name, at } } in the cache steam-links. */
export async function refreshGameLinks(games, { budgetMin = 30, maxAgeDays = 60 } = {}) {
  const cache = loadCache('steam-links');
  const stale = Date.now() - maxAgeDays * 864e5, deadline = Date.now() + budgetMin * 60e3;
  // (unsure: a page of the same name did not come, so it is asked for again next time.)
  const todo = games.filter((g) => !cache[g.id] || (!cache[g.id].appId && (cache[g.id].at < stale || cache[g.id].unsure !== false)));
  log(`steam links: ${todo.length} of ${games.length} games without a Steam page to look up`);
  let found = 0, failed = 0;
  for (const g of todo) {
    if (Date.now() > deadline || failed > 10) break;
    try {
      const hits = (await search(g.title)).map((h) => ({ ...h, like: likeness(g.title, h.name) })).filter((h) => h.like).slice(0, 4);
      const pages = [];
      for (const h of hits) { const d = await appDetails(h.id); if (d) pages.push({ ...h, type: d.type, year: d.year, comingSoon: d.comingSoon, adult: d.adult }); }
      const hit = pickPage(g.year, pages);
      cache[g.id] = { appId: hit ? hit.id : null, name: hit ? hit.name : null, unsure: !hit && pages.length < hits.length, at: Date.now() };
      if (hit) found++;
      failed = 0;
    } catch (e) { failed++; log(`steam links ${g.id}: ${e.message}`); }
  }
  saveCache('steam-links', cache);
  log(`steam links: ${found} found`);
  return cache;
}
