/* Shelf · shared by every page: icons, theme, search, favourites, cards. */
(function () {
  'use strict';

  var ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    chevR: '<path d="m9 18 6-6-6-6"/>',
    chevL: '<path d="m15 18-6-6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    shuffle: '<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    games: '<rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/>',
    books: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    manga: '<path d="M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    anime: '<path d="M9.4 8.8A3.7 3.7 0 1 1 14.6 8.8A3.7 3.7 0 1 1 16.3 13.8A3.7 3.7 0 1 1 12 16.9A3.7 3.7 0 1 1 7.7 13.8A3.7 3.7 0 1 1 9.4 8.8Z"/><circle cx="12" cy="12.4" r="1.4"/>',
    movies: '<rect x="2" y="2" width="20" height="20" rx="2.2"/><path d="M7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5"/>',
    shows: '<rect x="2" y="7" width="20" height="15" rx="2"/><path d="m17 2-5 5-5-5"/>',
    logo: '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16.5 4.6l3.8 1-4 15.4-3.8-1z"/>',
    play: '<path d="M7 4.5v15a.8.8 0 0 0 1.2.7l12-7.5a.8.8 0 0 0 0-1.4l-12-7.5A.8.8 0 0 0 7 4.5Z"/>',
    sound: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    mute: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    chevD: '<path d="m6 9 6 6 6-6"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.7V17c0 .6-.5 1-1 1.2C7.9 18.8 7 20.2 7 22M14 14.7V17c0 .6.5 1 1 1.2 1.1.6 2 2 2 3.8M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    eyeOff: '<path d="M10.7 5.1A10.7 10.7 0 0 1 21.9 11.7a1 1 0 0 1 0 .7 10.7 10.7 0 0 1-1.4 2.5"/><path d="M14.1 14.2a3 3 0 0 1-4.3-4.3"/><path d="M17.5 17.5A10.7 10.7 0 0 1 2.1 12.3a1 1 0 0 1 0-.7 10.7 10.7 0 0 1 4.4-5.1"/><path d="m2 2 20 20"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 11v2M13 17v2"/>',
    screen: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4M8 21h8"/><path d="M10 7.5v5l4.5-2.5Z"/>',
    disc: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/>',
    listOrdered: '<path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  };
  function icon(name, cls) {
    return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  var KINDS = {
    games: { label: 'Games', one: 'game', many: 'games', page: 'games.html' },
    books: { label: 'Books', one: 'book', many: 'books', page: 'books.html' },
    movies: { label: 'Films', one: 'film', many: 'films', page: 'movies.html' },
    shows: { label: 'Series', one: 'series', many: 'series', page: 'shows.html' },
    anime: { label: 'Anime', one: 'anime', many: 'anime', page: 'anime.html' },
    manga: { label: 'Manga', one: 'manga', many: 'manga', page: 'manga.html' },
  };
  /* What a title is, whichever shelf it stands on: anime is films (film: 1) and series, manga is
     books. Saved, hidden and finished titles are kept under this. */
  function typeOf(kind, r) { return kind === 'manga' ? 'books' : kind === 'anime' ? (r.film ? 'movies' : 'shows') : kind; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function compact(n) {
    if (n == null) return '';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'k';
    return String(n);
  }

  /* ---------------------------------------------------------- shelf data */
  var BUILD = '', VERSIONS = {};
  (function () {
    var b = document.querySelector('meta[name="shelf-build"]'), d = document.querySelector('meta[name="shelf-data"]');
    if (b) BUILD = b.content;
    // "list/movies 1a2b3c4d,...": each list's own version, so one that has not changed since the
    // last visit is not downloaded again.
    if (d) d.content.split(',').forEach(function (x) { var p = x.split(' '); VERSIONS[p[0]] = p[1]; });
  })();
  function fileUrl(name) { return 'data/' + name + '.json?v=' + (VERSIONS[name] || BUILD); }
  function getFile(name) { return fetch(fileUrl(name)).then(function (r) { if (!r.ok) throw new Error(name + ': ' + r.status); return r.json(); }); }
  /* The titles in a packed list (scripts/pack.js), as objects. extra: a second file with more
     fields for the same titles, left out if it belongs to another version of the list. */
  function unpack(p, extra) {
    var rows = [], i;
    for (i = 0; i < p.n; i++) rows.push({});
    [p, extra && extra.s === p.s ? extra : null].forEach(function (f) {
      if (!f) return;
      Object.keys(f.c).forEach(function (name) {
        var col = f.c[name], words = f.w && f.w[name], last = 0, read = null;
        if (words) read = function (v) { return v.map(function (x) { return words[x]; }); };
        else if (f.d && f.d.indexOf(name) >= 0) read = function (v, r, j) { last = j ? last - v : v; return last; };
        else if (name === 'id') read = function (v) { return typeof v === 'number' ? 'tt' + (v < 1e7 ? ('000000' + v).slice(-7) : v) : v; };
        else if (name === 'img') read = function (v) { return v.charAt(0) === '-' ? v.slice(1) : f.p[v.charAt(0)] + v.slice(1); };
        else if (name === 'day') read = function (v, r) { return typeof v === 'number' ? r.year + '-' + ('0' + Math.floor(v / 100)).slice(-2) + '-' + ('0' + v % 100).slice(-2) : v; };
        for (var j = 0; j < col.length; j++) if (col[j] !== null) rows[j][name] = read ? read(col[j], rows[j], j) : col[j];
      });
    });
    rows.s = p.s;
    return rows;
  }
  /* A shelf's titles: its list, with what the daily refresh keeps (release dates, episode counts). */
  function shelfRows(kind) {
    var daily = kind === 'movies' || kind === 'shows' || kind === 'anime' ? getFile('list/' + kind + '-now').catch(function () { return null; }) : null;
    return Promise.all([getFile('list/' + kind), daily]).then(function (x) { return unpack(x[0], x[1]); });
  }
  /* Every film, series, book or game, with the shelf it is on as r._on: an export from Letterboxd
     or Goodreads makes nothing of anime and manga being apart here. */
  var ALSO = { movies: 'anime', shows: 'anime', books: 'manga' };
  function everyRow(kind) {
    return Promise.all([kind].concat(ALSO[kind] || []).map(function (k) {
      return shelfRows(k).then(function (rows) { return rows.filter(function (r) { r._on = k; return typeOf(k, r) === kind; }); });
    })).then(function (l) { return [].concat.apply([], l); });
  }

  /* ------------------------------------------------------------- images */
  var STEAM = 'https://cdn.cloudflare.steamstatic.com/steam/apps/';
  var OL_COVER = 'https://covers.openlibrary.org/b/id/';
  // Where to look if a kept cover is missing (it is on its way): Open Library's own copy.
  function imgFallback(kind, r) { return typeOf(kind, r) === 'books' && r.cv && r.cover ? OL_COVER + r.cover + '-M.jpg' : ''; }
  // A poster file on Wikipedia, as opposed to one of its thumbnails.
  var WIKI_FILE = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/(?:en|commons))\/(\w\/\w\w)\/([^/]+\.jpe?g)$/i;
  function imgUrl(kind, r) {
    if (kind === 'games' && r.img) return r.img;
    if (kind === 'games' && r.steamId) return STEAM + r.steamId + '/library_600x900.jpg';
    // Book covers are kept with the site; Open Library's own address stands in until one is.
    if (typeOf(kind, r) === 'books') return r.cv ? 'covers/' + r.cv + '.webp' : r.cover ? OL_COVER + r.cover + '-M.jpg' : null;
    if (!r.img) return null;
    // Wikipedia's 250px thumbnail is the same poster re-encoded, often a fifth of the bytes.
    // PNG thumbnails stay PNG and come out no smaller, so those are left alone.
    var m = WIKI_FILE.exec(r.img);
    return m ? m[1] + '/thumb/' + m[2] + '/' + m[3] + '/250px-' + m[3] : r.img;
  }
  // Loading and failure handlers (Shelf.imgOn, Shelf.imgFail) live in the page head, so
  // they work for images that finish before this script runs.

  /* ------------------------------------------------------------- scores */
  function tone(v100) { return v100 == null ? '' : v100 >= 75 ? 'good' : v100 >= 50 ? 'mid' : 'bad'; }

  /* Bayesian average: a 9.0 from 12k votes should not outrank an 8.8 from 1M. Nor should few votes lift a 4.5 towards the average. */
  function weighted(v, n, m, c) { return v == null ? -1 : Math.min(v, (n / (n + m)) * v + (m / (n + m)) * c); }
  /* What anime and manga are ranked by: MyAnimeList's score, which already weighs in how many gave
     it (between equals, the one more people have on their lists). The few titles it does not have
     go where their IMDb or Goodreads rating puts them, by the titles rated on both (December 2026). */
  function fanTop(r) {
    if (r.mal != null) return r.mal + Math.min(r.malN || 0, 9e6) / 1e9;
    if (r.imdb != null) return 7.35 + 0.78 * (weighted(r.imdb, r.votes || 0, 15000, 7.05) - 7.05);
    return r.rating != null ? 7.9 + 1.6 * (weighted(r.rating, r.ratings || 0, 4000, 4.1) - 4.1) : -1;
  }

  /* AniList's own colours: green from 75, orange from 60. */
  function alTone(v) { return v >= 75 ? 'good' : v >= 60 ? 'mid' : 'bad'; }
  var METRICS = {
    imdb: { label: 'IMDb', v: function (r) { return r.imdb; }, badge: function (r) { return r.imdb == null ? '' : '<span class="badge star">' + icon('star') + '<b>' + r.imdb.toFixed(1) + '</b></span>'; } },
    mc: { label: 'Metacritic', v: function (r) { return r.mc; }, badge: function (r) { return r.mc == null ? '' : '<span class="badge ' + tone(r.mc) + '">' + r.mc + '</span>'; } },
    mcu: { label: 'Metacritic users', v: function (r) { return r.mcu; }, badge: function (r) { return r.mcu == null ? '' : '<span class="badge ' + tone(Math.round(r.mcu * 10)) + '">' + r.mcu.toFixed(1) + '</span>'; } },
    rt: { label: 'Rotten Tomatoes', v: function (r) { return r.rt; }, badge: function (r) { return r.rt == null ? '' : '<span class="badge ' + (r.rt >= 60 ? 'good' : 'bad') + '">' + r.rt + '%</span>'; } },
    rta: { label: 'Rotten Tomatoes audience', v: function (r) { return r.rta; }, badge: function (r) { return r.rta == null ? '' : '<span class="badge ' + (r.rta >= 60 ? 'good' : 'bad') + '">' + r.rta + '%</span>'; } },
    steam: { label: 'Steam', v: function (r) { return r.steam; }, badge: function (r) { return r.steam == null ? '' : '<span class="badge ' + tone(r.steam) + '">' + r.steam + '%</span>'; } },
    mal: { label: 'MyAnimeList', v: function (r) { return r.mal; }, badge: function (r) { return r.mal == null ? '' : '<span class="badge star">' + icon('star') + '<b>' + r.mal.toFixed(2) + '</b></span>'; } },
    al: { label: 'AniList', v: function (r) { return r.al; }, badge: function (r) { return r.al == null ? '' : '<span class="badge ' + alTone(r.al) + '">' + r.al + '%</span>'; } },
    rating: { label: 'Goodreads', v: function (r) { return r.rating; }, badge: function (r) { return r.rating == null ? '' : '<span class="badge star">' + icon('star') + '<b>' + r.rating.toFixed(2) + '</b></span>'; } },
  };

  /* ------------------------------------------------------------- awards */
  // r.aw: [[key, years, category, ...], ...] (scripts/refresh/awards.mjs). [one, many].
  var AWARD_NAMES = {
    picture: ['Best Picture'], oscar: ['Oscar', 'Oscars'], palme: ["Palme d'Or"], lion: ['Golden Lion'], bear: ['Golden Bear'],
    bafta: ['BAFTA', 'BAFTAs'], globe: ['Golden Globe', 'Golden Globes'], emmy: ['Emmy', 'Emmys'],
    pulitzer: ['Pulitzer Prize'], booker: ['Booker Prize'], intbooker: ['International Booker'], nba: ['National Book Award'],
    hugo: ['Hugo Award'], nebula: ['Nebula Award'], womens: ["Women's Prize"], newbery: ['Newbery Medal'],
    goty: ['Game of the Year'], tga: ['The Game Awards'], baftag: ['BAFTA Games Award', 'BAFTA Games Awards'],
    dice: ['D.I.C.E. Award', 'D.I.C.E. Awards'], gdc: ['GDC Award', 'GDC Awards'], joystick: ['Golden Joystick', 'Golden Joysticks'],
  };
  // Best Picture and Game of the Year count as awards of their own, for the filter and the headline.
  function awardKeys(r) {
    var keys = [];
    (r.aw || []).forEach(function (a) {
      keys.push(a[0]);
      if (a[0] === 'oscar' && a.indexOf('Best Picture') > 1) keys.push('picture');
      if (a.slice(2).some(function (c) { return /game of the year|^best game$/i.test(c); }) && keys.indexOf('goty') < 0) keys.push('goty');
    });
    return keys;
  }
  /* The one line a card shows for an award winner ("Best Picture", "7 Oscars", "Emmy winner"): the
     most prestigious award first. Only a film's Oscars and BAFTAs are counted, since a film wins
     them at one ceremony; a series wins over years, so its categories would undercount. */
  var COUNTED = { oscar: 1, bafta: 1 };
  var HEADLINE = ['picture', 'goty', 'palme', 'lion', 'bear', 'oscar', 'emmy', 'pulitzer', 'booker', 'intbooker', 'nba', 'hugo', 'nebula', 'womens', 'newbery', 'tga', 'baftag', 'dice', 'gdc', 'bafta', 'globe', 'joystick'];
  function awardLine(r) {
    if (!r.aw) return '';
    var keys = awardKeys(r);
    for (var i = 0; i < HEADLINE.length; i++) {
      var k = HEADLINE[i];
      if (keys.indexOf(k) < 0) continue;
      var name = AWARD_NAMES[k];
      if (!name[1]) return name[0];
      var e = r.aw.filter(function (a) { return a[0] === k; })[0], n = e ? e.slice(2).filter(Boolean).length : 0;
      return COUNTED[k] && n > 1 ? n + ' ' + name[1] : name[0] + ' winner';
    }
    return '';
  }

  /* ------------------------------------------------------------- releases */
  // A recent film's release dates (r.rel, scripts/refresh/releases.mjs): c country, t cinemas (tl: a
  // limited run), d digital (dn: the service it premieres on), p Blu-ray and DVD, s later streaming.
  /* Which ages a rating is for: '0' for everyone, then from '6' (PG, TV-Y7), '12' (PG-13, TV-14, 15+) or
     '16' (R, TV-MA, 18+) up; 'none' for a title without one. */
  var AGES = { G: 0, 'TV-Y': 0, 'TV-G': 0, 'All ages': 0, PG: 8, 'TV-PG': 8, 'TV-Y7': 7, 'PG-13': 13, 'TV-14': 14, R: 17, 'TV-MA': 17, 'NC-17': 18 };
  function ageGroup(r) {
    if (!r.age) return 'none';
    var n = r.age in AGES ? AGES[r.age] : parseInt(r.age, 10);
    return n >= 16 ? '16' : n >= 12 ? '12' : n >= 6 ? '6' : '0';
  }
  function isoToday() {
    var n = new Date();
    return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2);
  }
  function daysFrom(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
  /* Where a film is now: 'soon' (in cinemas from t), 'cinema' (in cinemas, not at home yet), 'new'
     (at home within six weeks), 'coming' (straight to a service or disc, not out yet), 'home', or null. */
  function relState(r) {
    var x = r && r.rel;
    if (!x) return null;
    var now = isoToday(), home = [x.d, x.p].filter(Boolean).sort()[0];
    if (x.t && x.t > now) return 'soon';
    if (home && home <= now) return daysFrom(home, now) <= 45 ? 'new' : 'home';
    // Past five months with no date at home, it is surely out, the date just not known.
    if (x.t) return daysFrom(x.t, now) <= 150 ? 'cinema' : null;
    return home ? 'coming' : null;
  }
  function relDate(iso) {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: iso.slice(0, 4) === isoToday().slice(0, 4) ? undefined : 'numeric' });
  }
  // "in 3 weeks", for a date in the next two months.
  function relUntil(iso) {
    var n = daysFrom(isoToday(), iso);
    if (n < 0 || n > 62) return '';
    return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 14 ? 'in ' + n + ' days' : 'in ' + Math.round(n / 7) + ' weeks';
  }
  // A card's word on it: "In cinemas", "On Netflix", "Cinemas 14 Nov"; nothing once it is long out.
  function relLabel(r) {
    var st = relState(r), x = r.rel;
    if (st === 'soon') return 'Cinemas ' + relDate(x.t);
    if (st === 'cinema') return 'In cinemas';
    if (st === 'new') return x.d && x.d <= isoToday() ? 'On ' + (x.dn || 'digital') : 'On Blu-ray & DVD';
    if (st === 'coming') return x.d ? (x.dn || 'Digital') + ' ' + relDate(x.d) : 'Blu-ray & DVD ' + relDate(x.p);
    return '';
  }

  /* ------------------------------------- saved, finished and hidden titles */
  // Kept in this browser only, as { kind: [id, ...] }, newest first.
  function idStore(key) {
    var data = {}, sets = {};
    try { data = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { data = {}; }
    function set(kind) {
      if (!sets[kind]) { sets[kind] = {}; (data[kind] || []).forEach(function (id) { sets[kind][id] = 1; }); }
      return sets[kind];
    }
    function save() { try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {} }
    return {
      has: function (kind, id) { return Boolean(set(kind)[id]); },
      toggle: function (kind, id) {
        var list = data[kind] || (data[kind] = []);
        var i = list.indexOf(id);
        if (i >= 0) list.splice(i, 1); else list.unshift(id);
        sets[kind] = null;
        save();
        return i < 0;
      },
      // Many at once (an import): returns the ones that were not there already, for an undo.
      addAll: function (kind, ids) {
        var have = set(kind), list = data[kind] || (data[kind] = []), added = [];
        ids.forEach(function (id) { if (!have[id]) { have[id] = 1; added.push(id); } });
        data[kind] = added.slice().reverse().concat(list);
        save();
        return added;
      },
      removeAll: function (kind, ids) {
        var drop = {};
        ids.forEach(function (id) { drop[id] = 1; });
        data[kind] = (data[kind] || []).filter(function (id) { return !drop[id]; });
        sets[kind] = null;
        save();
      },
      list: function (kind) { return (data[kind] || []).slice(); },
      // A title listed under another id now: saved as that one, once.
      move: function (kind, from, to) {
        var list = data[kind] || [], i = list.indexOf(from);
        if (i < 0) return;
        if (list.indexOf(to) >= 0) list.splice(i, 1); else list[i] = to;
        sets[kind] = null;
        save();
      },
    };
  }
  var Favs = idStore('shelf_favs_v2');
  // Films and series hidden from the trailer feed and from suggestions (More like this, Surprise me).
  var Hidden = idStore('shelf_hidden');
  // Titles finished (watched, read, played): ticked on their covers, and kept out of the trailer
  // feed and the suggestions like hidden ones, but listed (and filtered) as finished.
  var Done = idStore('shelf_done');
  // Per shelf: [the state, the button that marks it, the filter for the rest].
  var DONE = {
    movies: ['Watched', 'Mark watched', 'Not watched'], shows: ['Watched', 'Mark watched', 'Not watched'],
    books: ['Read', 'Mark read', 'Not read'], games: ['Played', 'Mark played', 'Not played'],
  };
  DONE.anime = DONE.shows;
  DONE.manga = DONE.books;

  /* -------------------------------------------------------------- cards */
  function coverHTML(kind, r, opts) {
    opts = opts || {};
    var url = imgUrl(kind, r);
    var sub = r.year || '';
    // A cover's own colour (where known) fills the card while the picture loads.
    var hue = r.cc && /^[0-9a-f]{6}$/.test(r.cc) ? ';--cc:#' + r.cc : '';
    var html = '<span class="cover" style="--k:var(--k-' + kind + ')' + hue + '">' +
      '<span class="ph" aria-hidden="true"><b>' + esc(r.title) + '</b><span>' + esc(r.author || r.by || sub) + '</span></span>';
    if (url) {
      // Wikimedia sets cookies on every image it serves; an anonymous request keeps them out.
      html += '<img src="' + esc(url) + '" alt=""' + (/\.wikimedia\.org\//.test(url) ? ' crossorigin="anonymous"' : '') +
        ' loading="' + (opts.eager ? 'eager' : 'lazy') + '"' + (opts.high ? ' fetchpriority="high"' : '') + ' decoding="async"' +
        (kind === 'games' && r.steamId ? ' data-steam="' + r.steamId + '"' : '') +
        (imgFallback(kind, r) ? ' data-fb="' + esc(imgFallback(kind, r)) + '"' : '') +
        ' referrerpolicy="no-referrer" onload="Shelf.imgOn(this)" onerror="Shelf.imgFail(this)">';
    }
    if (opts.badge) html += opts.badge;
    if (opts.fav) {
      var on = Favs.has(typeOf(kind, r), r.id);
      html += '<span class="fav' + (on ? ' on' : '') + '" aria-hidden="true" data-fav="' + esc(r.id) + '"' + savedAs(kind, r) + '>' + icon('heart') + '</span>';
      if (Done.has(typeOf(kind, r), r.id)) html += doneTick(kind);
    }
    return html + '</span>';
  }
  // Where a title's heart and tick are kept, for a card on a shelf of more than one type (typeOf).
  function savedAs(kind, r) { var as = typeOf(kind, r); return as === kind ? '' : ' data-as="' + as + '"'; }
  function doneTick(kind) { return '<span class="done">' + icon('check') + '<span class="sr">' + DONE[kind][0] + '</span></span>'; }

  function cardHTML(kind, r, opts) {
    opts = opts || {};
    var meta = [r.year, opts.meta].filter(Boolean).join(' · ');
    var tag = opts.href ? 'a href="' + esc(opts.href) + '"' : 'button type="button"';
    // No aria-label: the card's own text (rating, title, year) is its name.
    return '<' + tag + ' class="card" data-id="' + esc(r.id) + '">' +
      coverHTML(kind, r, opts) +
      '<span class="card-t">' + esc(r.title) + '</span>' +
      (meta ? '<span class="card-m">' + esc(meta) + '</span>' : '') +
      '</' + (opts.href ? 'a' : 'button') + '>';
  }

  /* -------------------------------------------------------------- toast */
  /* A note at the foot of the screen, with at most one action: opts.action = [label, fn].
     Over an open dialog it goes inside that dialog (opts.host, or the one in use), since
     anything outside sits beneath it, out of sight and out of reach. */
  var toastEl, toastT, toastAct;
  function toast(msg, opts) {
    opts = opts || {};
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.addEventListener('click', function (e) {
        if (!toastAct || !e.target.closest('button')) return;
        var f = toastAct;
        toastAct = null;
        toastEl.classList.remove('on');
        f();
      });
    }
    var a = document.activeElement;
    var host = opts.host || (a && a.closest && a.closest('dialog[open]')) || document.body;
    if (toastEl.parentNode !== host) host.appendChild(toastEl);
    toastEl.textContent = msg;
    toastAct = opts.action ? opts.action[1] : null;
    if (opts.action) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = opts.action[0];
      toastEl.appendChild(b);
    }
    toastEl.classList.toggle('act', Boolean(opts.action));
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('on'); toastAct = null; }, opts.action ? 5000 : 1800);
  }

  /* -------------------------------------------------------------- theme */
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('shelf_theme', t); } catch (e) {}
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-toggle]');
    if (b) setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
  });

  /* ------------------------------------------------------------- search */
  var index = null, indexing = null;
  // The shelves as the index numbers them (scripts/build.js): new ones go at the end.
  var INDEXED = ['games', 'books', 'movies', 'shows', 'manga', 'anime'];
  function fold(s) {
    return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function loadIndex() {
    if (index) return Promise.resolve(index);
    if (!indexing) {
      indexing = getFile('list/titles').then(function (p) {
        index = unpack(p).map(function (x) {
          return { kind: INDEXED[x.kind], id: x.id, title: x.title, year: x.year, score: x.score, sub: x.sub || '', f: fold(x.title), fs: fold(x.sub || '') };
        });
        return index;
      });
    }
    return indexing;
  }
  function searchIndex(q, limit) {
    var f = fold(q);
    if (!f) return [];
    var words = f.split(' ');
    var out = [];
    for (var i = 0; i < index.length; i++) {
      var it = index[i], s = 0;
      if (it.f === f) s = 100;
      else if (it.f.indexOf(f) === 0) s = 80;
      else if ((' ' + it.f).indexOf(' ' + f) >= 0) s = 64;
      else if (words.every(function (w) { return (' ' + it.f + ' ' + it.fs).indexOf(' ' + w) >= 0; })) s = 46;
      else if (f.length > 3 && it.f.indexOf(f) >= 0) s = 36;
      if (s) out.push([s + (index.length - i) / index.length * 10, it]);
    }
    out.sort(function (a, b) { return b[0] - a[0]; });
    return out.slice(0, limit || 40).map(function (x) { return x[1]; });
  }

  var pal, palInput, palList, palSel = 0, palItems = [];
  function buildPalette() {
    pal = document.createElement('dialog');
    pal.className = 'palette';
    pal.setAttribute('aria-label', 'Search');
    pal.innerHTML = '<div class="sheet"><div class="field">' + icon('search') +
      '<input type="search" placeholder="Search any title" autocomplete="off" spellcheck="false" aria-label="Search everything"></div>' +
      '<div class="p-list" role="listbox"></div></div>';
    document.body.appendChild(pal);
    palInput = pal.querySelector('input');
    palList = pal.querySelector('.p-list');
    palInput.addEventListener('input', renderPalette);
    palInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { palSel = Math.min(palSel + 1, palItems.length - 1); paintSel(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { palSel = Math.max(palSel - 1, 0); paintSel(); e.preventDefault(); }
      else if (e.key === 'Enter' && palItems[palSel]) { go(palItems[palSel]); }
    });
    pal.addEventListener('click', function (e) {
      if (e.target === pal) pal.close();
      var a = e.target.closest('.p-item');
      if (a) { e.preventDefault(); go(palItems[Number(a.getAttribute('data-i'))]); }
    });
  }
  function go(it) {
    var here = document.body.getAttribute('data-kind');
    pal.close();
    if (here === it.kind && window.ShelfCatalog) window.ShelfCatalog.open(it.id);
    else location.href = KINDS[it.kind].page + '#' + encodeURIComponent(it.id);
  }
  function scoreText(it) {
    if (it.score == null) return '';
    if (typeof it.score === 'string') return '★ ' + it.score;
    if (it.kind === 'books' || it.kind === 'manga' || it.kind === 'anime') return '★ ' + it.score.toFixed(2);
    if (it.kind === 'movies' || it.kind === 'shows') return '★ ' + it.score.toFixed(1);
    return String(it.score);
  }
  function renderPalette() {
    var q = palInput.value;
    if (!q.trim()) { palList.innerHTML = '<div class="p-hint">Type a title or author</div>'; palItems = []; return; }
    if (!index) { palList.innerHTML = '<div class="p-hint">Loading…</div>'; loadIndex().then(renderPalette); return; }
    palItems = searchIndex(q, 40);
    palSel = 0;
    palList.innerHTML = palItems.length ? palItems.map(function (it, i) {
      return '<a class="p-item" role="option" data-i="' + i + '" href="' + KINDS[it.kind].page + '#' + encodeURIComponent(it.id) + '" style="--k:var(--k-' + it.kind + ')">' +
        '<span class="k">' + icon(it.kind, 'sm') + '</span>' +
        '<span class="t">' + esc(it.title) + '<span class="y">' + esc([it.year, it.sub].filter(Boolean).join(' · ')) + '</span></span>' +
        '<span class="s">' + scoreText(it) + '</span></a>';
    }).join('') : '<div class="p-hint">Nothing matches “' + esc(q) + '”</div>';
    paintSel();
  }
  function paintSel() {
    var els = palList.querySelectorAll('.p-item');
    for (var i = 0; i < els.length; i++) els[i].setAttribute('aria-selected', i === palSel ? 'true' : 'false');
    if (els[palSel]) els[palSel].scrollIntoView({ block: 'nearest' });
  }
  function openSearch(q) {
    if (!pal) buildPalette();
    if (!pal.open) pal.showModal();
    palInput.value = q || '';
    renderPalette();
    palInput.focus();
    loadIndex();
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-search]')) { e.preventDefault(); openSearch(); }
  });
  document.addEventListener('keydown', function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); openSearch(); }
  });

  /* ------------------------------------------------------------ trailers */
  // A pointer over (or a finger on) a way into the trailers is a hint: connect to YouTube
  // now, and let the page fetch the feed itself, so the first trailer starts sooner.
  var warmed = false;
  function warmTrailers() {
    if (warmed) return;
    warmed = true;
    // Games play Steam's own videos; films and series, YouTube's.
    var steam = document.body.getAttribute('data-kind') === 'games';
    (steam ? ['https://video.akamai.steamstatic.com', 'https://shared.akamai.steamstatic.com']
      : ['https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://i.ytimg.com']).forEach(function (h) {
      var l = document.createElement('link');
      l.rel = 'preconnect'; l.href = h;
      document.head.appendChild(l);
    });
    document.dispatchEvent(new CustomEvent('shelf:trailers'));
  }
  ['pointerover', 'touchstart', 'focusin'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (!warmed && e.target.closest && e.target.closest('[data-trailers], #trailerBtn')) warmTrailers();
    }, { passive: true });
  });

  /* ---------------------------------------------------------- home banner */
  // The bar's shelves, Trailers and search stay out of sight while the banner's own are on screen,
  // and come in once those have gone up under the bar.
  // (The build runs this file with no real page, so the page is checked for first.)
  var home = document.body && document.body.classList && document.body.classList.contains('home');
  var kinds = home && document.querySelector('.hero .kinds');
  if (kinds && 'IntersectionObserver' in window) {
    var bar = document.querySelector('header.nav');
    new IntersectionObserver(function (es) {
      document.body.classList.toggle('at-hero', es[0].isIntersecting);
    }, { rootMargin: '-' + (bar ? bar.offsetHeight : 64) + 'px 0px 0px 0px' }).observe(kinds);
  } else if (home) {
    document.body.classList.remove('at-hero');
  }

  /* ------------------------------------------------------------ narrow bar */
  // Where the bar's shelves do not all fit, their row starts at the one the page is on.
  var links = document.querySelector('.nav-links'), here = links && links.querySelector('[aria-current]');
  if (here && links.scrollWidth > links.clientWidth) {
    var box = links.getBoundingClientRect(), at = here.getBoundingClientRect();
    links.scrollLeft += at.left + at.width / 2 - box.left - box.width / 2;
  }
  /* A row that scrolls sideways fades out at an end with more beyond it. */
  function edgeFade(row) {
    var fade = function () {
      var l = row.scrollLeft > 4, r = row.scrollLeft + row.clientWidth < row.scrollWidth - 4;
      row.setAttribute('data-fade', (l ? 'l' : '') + (r ? 'r' : ''));
    };
    row.addEventListener('scroll', fade, { passive: true });
    window.addEventListener('resize', fade);
    fade();
    return fade;
  }
  if (links) edgeFade(links);

  /* ------------------------------------------------------ service worker */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () {
      var b = document.querySelector('meta[name="shelf-build"]');
      navigator.serviceWorker.register('sw.js?v=' + (b ? b.content : 'dev')).catch(function () {});
    });
  }

  var S = window.Shelf || (window.Shelf = {});
  var api = {
    icon: icon, esc: esc, compact: compact, KINDS: KINDS, INDEXED: INDEXED, typeOf: typeOf, METRICS: METRICS, tone: tone, alTone: alTone,
    weighted: weighted, fanTop: fanTop, edgeFade: edgeFade,
    imgUrl: imgUrl, imgFallback: imgFallback, coverHTML: coverHTML, cardHTML: cardHTML, savedAs: savedAs,
    AWARD_NAMES: AWARD_NAMES, awardKeys: awardKeys, awardLine: awardLine,
    ageGroup: ageGroup, isoToday: isoToday, relState: relState, relDate: relDate, relUntil: relUntil, relLabel: relLabel,
    fileUrl: fileUrl, getFile: getFile, unpack: unpack, shelfRows: shelfRows, everyRow: everyRow,
    Favs: Favs, Hidden: Hidden, Done: Done, DONE: DONE, doneTick: doneTick, toast: toast, openSearch: openSearch, fold: fold, warmTrailers: warmTrailers,
  };
  for (var k in api) S[k] = api[k];
})();
