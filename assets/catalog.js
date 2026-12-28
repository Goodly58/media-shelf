/* Shelf · catalogue pages (games, books, films, series, anime, manga). */
(function () {
  'use strict';
  var S = window.Shelf, icon = S.icon, esc = S.esc;
  var kind = document.body.getAttribute('data-kind');
  var K = S.KINDS[kind];
  var THIS_YEAR = new Date().getFullYear();
  // Anime and manga had no shelves of their own until December 2026: an address that asks Films,
  // Series or Books for them goes on to the new one. [new shelf, the field and value that asked, films or series]
  var MOVED = { movies: ['anime', 'theme', 'Anime', 'films'], shows: ['anime', 'theme', 'Anime', 'series'], books: ['manga', 'genre', 'Manga & Comics'] }[kind];
  if (MOVED && moveOn()) return;
  // What a title is (films, series, books, games), whichever shelf it is on.
  function typeOf(r) { return S.typeOf(kind, r); }
  // Shelves with films, with series, and with either: those have a billed cast (data/list/{kind}-cast.json),
  // and people who can be followed.
  var FILMS = kind === 'movies' || kind === 'anime', SERIES = kind === 'shows' || kind === 'anime', CAST = FILMS || SERIES;
  // Shelves with a trailer feed, whose titles can also be hidden.
  var TRAILERS = CAST || kind === 'games';
  // Where a shelf's finished titles can be imported from (backlog.js reads each kind of export).
  var IMPORT = { movies: 'Letterboxd or IMDb', shows: 'IMDb', anime: 'Letterboxd or IMDb', books: 'Goodreads', manga: 'Goodreads' };
  var BUILD = (document.querySelector('meta[name="shelf-build"]') || {}).content || '';

  function moveOn() {
    var p = new URLSearchParams(location.search), words = function (k) { return (p.get(k) || '').split(/,(?! )/).filter(Boolean); };
    if (p.get(MOVED[0]) !== 'only' && words(MOVED[1]).indexOf(MOVED[2]) < 0) return false;
    // (The least score and votes asked for were on another scale.)
    [MOVED[0], 'min', 'votes'].forEach(function (k) { p.delete(k); });
    if (p.get('sort') === 'mal') p.delete('sort');
    ['genre', 'theme'].forEach(function (k) {
      var left = words(k).filter(function (w) { return ['Anime', 'Animation', 'Manga & Comics', 'Graphic Novels'].indexOf(w) < 0; });
      if (left.length) p.set(k, left.join(',')); else p.delete(k);
    });
    if (MOVED[3]) p.set('type', MOVED[3]);
    var qs = p.toString();
    location.replace(S.KINDS[MOVED[0]].page + (qs ? '?' + qs : '') + location.hash);
    return true;
  }
  var weighted = S.weighted;
  function runtime(m) { if (!m) return ''; var h = Math.floor(m / 60), r = m % 60; return h ? h + 'h' + (r ? ' ' + r + 'm' : '') : r + 'm'; }
  function years(r) { return r.end && r.end !== r.year ? r.year + '–' + r.end : r.year ? r.year + (typeOf(r) === 'shows' && !r.end && r.year >= THIS_YEAR - 3 ? '–' : '') : ''; }

  var CONFIG = {
    movies: {
      sorts: [['top', 'Top rated'], ['popular', 'Most popular'], ['mc', 'Metacritic critics'], ['mcu', 'Metacritic users'], ['rt', 'Rotten Tomatoes critics'], ['rta', 'Rotten Tomatoes audience'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']],
      badge: { mc: 'mc', mcu: 'mcu', rt: 'rt', rta: 'rta' }, defBadge: 'imdb', avg: 'imdb',
      min: { key: 'imdb', label: 'IMDb rating', max: 10, step: 0.5, fmt: function (v) { return '★ ' + v.toFixed(1); } },
      votes: { label: 'IMDb votes', unit: 'votes', steps: [1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6] },
      fields: function (r) { return [r.title, r.alt, r.by].join(' '); },
      meta: function (r) { return S.relLabel(r) || S.awardLine(r) || (r.genres || [])[0]; },
      top: function (r, c) { return weighted(r.imdb, r.votes || 0, 25000, c); },
      popular: function (r) { return r.votes || 0; },
    },
    shows: {
      sorts: [['top', 'Top rated'], ['popular', 'Most popular'], ['mc', 'Metacritic critics'], ['mcu', 'Metacritic users'], ['rt', 'Rotten Tomatoes critics'], ['rta', 'Rotten Tomatoes audience'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']],
      badge: { mc: 'mc', mcu: 'mcu', rt: 'rt', rta: 'rta' }, defBadge: 'imdb', avg: 'imdb',
      min: { key: 'imdb', label: 'IMDb rating', max: 10, step: 0.5, fmt: function (v) { return '★ ' + v.toFixed(1); } },
      votes: { label: 'IMDb votes', unit: 'votes', steps: [1e4, 25e3, 5e4, 1e5, 25e4, 5e5] },
      fields: function (r) { return [r.title, r.alt, r.by].join(' '); },
      meta: function (r) { return S.awardLine(r) || (r.genres || [])[0]; },
      top: function (r, c) { return weighted(r.imdb, r.votes || 0, 15000, c); },
      popular: function (r) { return r.votes || 0; },
    },
    games: {
      sorts: [['top', 'Top rated'], ['steam', 'Steam rating'], ['mcu', 'Metacritic users'], ['popular', 'Most reviewed'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']],
      badge: { steam: 'steam', popular: 'steam', mcu: 'mcu' }, defBadge: 'mc', avg: 'mc',
      min: { key: 'mc', label: 'Metascore', max: 100, step: 5, fmt: function (v) { return v + '+'; } },
      votes: { label: 'Steam reviews', unit: 'reviews', steps: [1e3, 1e4, 5e4, 1e5, 25e4, 5e5] },
      fields: function (r) { return [r.title].concat(r.tags || []).join(' '); },
      meta: function (r) { return S.awardLine(r) || (r.genres || [])[0]; },
      top: function (r) { return r.mc != null ? r.mc + 100 : r.steam != null ? r.steam * 0.9 : -1; },
      popular: function (r) { return r.steamN || 0; },
    },
    books: {
      sorts: [['top', 'Top rated'], ['popular', 'Most rated'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z'], ['author', 'Author']],
      badge: {}, defBadge: 'rating', avg: 'rating',
      min: { key: 'rating', label: 'Goodreads rating', max: 5, step: 0.25, fmt: function (v) { return '★ ' + v.toFixed(2); } },
      votes: { label: 'Goodreads ratings', unit: 'ratings', steps: [1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6] },
      fields: function (r) { return [r.title, r.author].join(' '); },
      meta: function (r) { return r.author; },
      top: function (r, c) { return weighted(r.rating, r.ratings || 0, 4000, c); },
      popular: function (r) { return r.ratings || 0; },
    },
    // Anime and manga go by their own readers and viewers (MyAnimeList) rather than by IMDb or Goodreads.
    anime: {
      sorts: [['top', 'Top rated'], ['popular', 'Most popular'], ['al', 'AniList'], ['imdb', 'IMDb'], ['mc', 'Metacritic critics'], ['mcu', 'Metacritic users'], ['rt', 'Rotten Tomatoes critics'], ['rta', 'Rotten Tomatoes audience'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z']],
      badge: { al: 'al', imdb: 'imdb', mc: 'mc', mcu: 'mcu', rt: 'rt', rta: 'rta' }, defBadge: 'mal', avg: 'mal',
      min: { key: 'mal', label: 'MyAnimeList score', max: 10, step: 0.5, fmt: function (v) { return '★ ' + v.toFixed(1); } },
      votes: { label: 'MyAnimeList members', unit: 'members', steps: [5e4, 1e5, 25e4, 5e5, 1e6, 2e6] },
      fields: function (r) { return [r.title, r.alt, r.by].join(' '); },
      meta: function (r) { return S.relLabel(r) || S.awardLine(r) || (r.film ? 'Film' : (r.genres || [])[0]); },
      top: S.fanTop,
      popular: function (r) { return r.malN || 0; },
    },
    manga: {
      sorts: [['top', 'Top rated'], ['popular', 'Most popular'], ['al', 'AniList'], ['gr', 'Goodreads'], ['new', 'Newest'], ['old', 'Oldest'], ['az', 'A–Z'], ['author', 'Author']],
      badge: { al: 'al', gr: 'rating' }, defBadge: 'mal', avg: 'mal',
      min: { key: 'mal', label: 'MyAnimeList score', max: 10, step: 0.5, fmt: function (v) { return '★ ' + v.toFixed(1); } },
      votes: { label: 'MyAnimeList members', unit: 'members', steps: [1e4, 25e3, 5e4, 1e5, 25e4, 5e5] },
      fields: function (r) { return [r.title, r.alt, r.author].join(' '); },
      meta: function (r) { return r.author; },
      top: S.fanTop,
      popular: function (r) { return r.malN || 0; },
    },
  }[kind];

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var grid = $('#grid'), metaEl = $('#meta'), activeEl = $('#active'), chipsEl = $('#chips');
  var qEl = $('#q'), sortEl = $('#sort'), typesEl = $('#types');

  var items = [], byId = {}, idx = {}, genreCount = {}, tagCount = {}, avgTop = 0;
  var results = [], shown = 0, PAGE = 60, loaded = false;
  // Manga had the genres of Books until December 2026: what they are called now, as genres or as themes. Some it has no more.
  var RENAMED = kind === 'manga' ? {
    genres: { 'Science Fiction': 'Sci-Fi', 'Mystery & Thriller': 'Mystery', 'Literary Fiction': 'Drama', 'Humor & Satire': 'Comedy', Paranormal: 'Supernatural' },
    tags: { 'Historical Fiction': 'Historical', 'Crime & Detective': 'Crime', 'Food Writing': 'Food', 'Short Stories': 'Anthology' },
    gone: ['Young Adult', 'Teen', 'Art, Music & Film', 'Travel & Food', 'Memoir & Biography', 'History & Politics'],
  } : null;
  // What can be left out as well as picked, and the list that says so. In an address a "-" goes before the name.
  var NOT = { genres: 'noGenres', tags: 'noTags', country: 'noCountry', award: 'noAward', age: 'noAge' };
  // Age ratings by the age they are for (app.js, ageGroup).
  var AGE = { 0: 'All ages', 6: '6+', 12: '12+', 16: '16+' }, aged = false;
  var state = readURL();
  // Ids of the cards the page was built with (the default list), if they are still on it.
  var pre = [].map.call(grid.querySelectorAll('.card[data-id]'), function (c) { return c.getAttribute('data-id'); });

  // done: '' any, 'no' only those not finished yet, 'yes' only finished ones (watched, read, played).
  // who: a person (cast or director), only their titles.
  // type: '' both, 'series' or 'films' (anime).
  // years: the stretches of years picked, [[from, to], ...], a decade each or one typed in; spans: the
  // same with neighbours joined, which is what filters (setYears keeps the two together).
  function defaults() { return { q: '', sort: 'top', genres: [], tags: [], match: 'all', country: [], years: [], spans: [], min: null, votes: null, len: '', status: '', saved: false, hidden: false, done: '', who: '', rel: '', type: '', age: [], noGenres: [], noTags: [], noCountry: [], noAward: [], noAge: [], award: [], view: '', rsort: 'shuffle' }; }

  /* ------------------------------------------------------------- url state */
  function renamed(s) {
    if (!RENAMED) return;
    var said = s.genres.concat(s.tags).filter(function (x) { return RENAMED.gone.indexOf(x) < 0; }), as = function (k, own) {
      var names = RENAMED[k];
      return said.map(function (x) { return own.indexOf(x) >= 0 && !RENAMED.genres[x] && !RENAMED.tags[x] ? x : names[x]; })
        .filter(function (x, i, l) { return x && l.indexOf(x) === i; });
    };
    var genres = as('genres', s.genres);
    s.tags = as('tags', s.tags); s.genres = genres;
  }
  /* Of length, release and status: one that is picked, rather than none or one left out ("-long"). */
  function isPick(v) { return Boolean(v) && v.charAt(0) !== '-'; }
  function readURL() {
    var p = new URLSearchParams(location.search);
    var s = defaults();
    var read = function (key, list) {
      s[key] = list.filter(isPick);
      s[NOT[key]] = list.filter(function (x) { return x && !isPick(x); }).map(function (x) { return x.slice(1); });
    };
    s.q = p.get('q') || '';
    s.type = kind === 'anime' && /^(series|films)$/.test(p.get('type') || '') ? p.get('type') : '';
    if (CONFIG.sorts.some(function (x) { return x[0] === p.get('sort'); })) s.sort = p.get('sort');
    // (A comma with a space after it is part of a name: Art, Music & Film.)
    read('genres', (p.get('genre') || '').split(/,(?! )/));
    read('tags', (p.get('theme') || '').split(','));
    renamed(s);
    s.match = p.get('match') === 'any' ? 'any' : 'all';
    read('country', (p.get('country') || '').split(','));
    read('award', (p.get('award') || '').split(',').filter(function (k) { return S.AWARD_NAMES[k.replace(/^-/, '')]; }));
    read('age', CAST ? (p.get('age') || '').split(',').filter(function (k) { return AGE[k.replace(/^-/, '')]; }) : []);
    setYears(s, (p.get('years') || '').split(',').map(function (x) { var y = x.split('-'); return [Number(y[0]) || null, Number(y[1]) || null]; }));
    s.min = p.get('min') != null ? Number(p.get('min')) : null;
    s.votes = Number(p.get('votes')) > 0 ? Number(p.get('votes')) : null;
    s.len = /^-?(short|mid|long)$/.test(p.get('length') || '') ? p.get('length') : '';
    s.status = /^-?(ongoing|ended|mini)$/.test(p.get('status') || '') ? p.get('status') : '';
    s.saved = p.get('saved') === '1';
    s.hidden = TRAILERS && !s.saved && p.get('hidden') === '1';
    s.done = p.get('seen') === 'no' || p.get('seen') === 'yes' ? p.get('seen') : '';
    s.who = CAST ? (p.get('who') || '').trim() : '';
    s.rel = FILMS && /^-?(cinema|new)$/.test(p.get('rel') || '') ? p.get('rel') : '';
    // One title cannot have both a film's length and a series' status.
    Object.assign(s, s.type ? ofType(s.type) : (isPick(s.len) || isPick(s.rel)) && isPick(s.status) ? { status: '' } : {});
    s.view = p.get('view') === 'trailers' && TRAILERS ? 'trailers' : '';
    if (CONFIG.sorts.some(function (x) { return x[0] === p.get('rsort'); })) s.rsort = p.get('rsort');
    return s;
  }
  function writeURL() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.sort !== 'top') p.set('sort', state.sort);
    var write = function (name, key) {
      var l = state[key].concat(state[NOT[key]].map(function (x) { return '-' + x; }));
      if (l.length) p.set(name, l.join(','));
    };
    write('genre', 'genres'); write('theme', 'tags');
    if (state.match === 'any' && state.genres.length + state.tags.length) p.set('match', 'any');
    write('country', 'country'); write('award', 'award'); write('age', 'age');
    if (state.spans.length) p.set('years', state.spans.map(function (y) { return (y[0] || '') + '-' + (y[1] || ''); }).join(','));
    if (state.min != null) p.set('min', state.min);
    if (state.votes) p.set('votes', state.votes);
    if (state.len) p.set('length', state.len);
    if (state.status) p.set('status', state.status);
    if (state.saved) p.set('saved', '1');
    if (state.hidden) p.set('hidden', '1');
    if (state.done) p.set('seen', state.done);
    if (state.who) p.set('who', state.who);
    if (state.rel) p.set('rel', state.rel);
    if (state.type) p.set('type', state.type);
    if (state.view) p.set('view', state.view);
    if (state.view && state.rsort !== 'shuffle') p.set('rsort', state.rsort);
    var qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }

  /* What picking series or films sets: a length or a release is a film's, a status a series'. */
  function ofType(t) { return t === 'films' ? { type: t, status: '' } : t === 'series' ? { type: t, len: '', rel: '' } : { type: '' }; }
  /* The order, and series or films (anime), as they are set now, each with how many titles it
     leaves within everything else picked. */
  function syncHead() {
    sortEl.value = state.sort;
    if (!typesEl) return;
    var as = { series: Object.assign({}, state, ofType('series')), films: Object.assign({}, state, ofType('films')) }, n = { series: 0, films: 0 };
    if (loaded) items.forEach(function (r) { var t = r.film ? 'films' : 'series'; if (matches(r, as[t])) n[t]++; });
    typesEl.querySelectorAll('[data-type]').forEach(function (b) {
      var t = b.getAttribute('data-type');
      b.setAttribute('aria-pressed', String(state.type === t));
      if (t && loaded) b.lastChild.textContent = n[t].toLocaleString();
    });
  }

  /* --------------------------------------------------------------- loading */
  function skeleton() {
    var s = '';
    for (var i = 0; i < 18; i++) s += '<div class="card skel"><div class="cover"></div><span class="card-t">&nbsp;</span><span class="card-m">&nbsp;</span></div>';
    grid.innerHTML = s;
  }

  function load() {
    if (!pre.length) skeleton();
    qEl.value = state.q;
    qEl.parentNode.classList.toggle('has-value', Boolean(state.q));
    syncHead();
    // With the first screen already drawn, its posters get the connection first and the full
    // list follows once they are in, after 2.5 s at most, or as soon as someone reaches for a control.
    // Prepared ahead of a click (speculation rules), the page waits for the click before the full list.
    if (document.prerendering) { document.addEventListener('prerenderingchange', load, { once: true }); return; }
    if (!pre.length || document.readyState === 'complete') return fetchData();
    var started = false;
    var go = function () { if (!started) { started = true; fetchData(); } };
    window.addEventListener('load', go);
    setTimeout(go, 2500);
    ['pointerdown', 'keydown', 'focusin'].forEach(function (t) { document.addEventListener(t, go, { once: true, passive: true }); });
  }
  function fetchData() {
    S.shelfRows(kind).then(function (rows) {
      items = rows;
      var sum = 0, n = 0;
      items.forEach(function (r, i) {
        byId[r.id] = r;
        // Entries it took in (a manga's later volumes): what was saved of them is saved of it, and links to them open it.
        (r.was || []).forEach(function (old) { byId[old] = r; [S.Favs, S.Hidden, S.Done].forEach(function (st) { st.move(typeOf(r), old, r.id); }); });
        r._i = i;
        r._f = S.fold(CONFIG.fields(r));
        r._aw = S.awardKeys(r);
        r._age = r.age ? [S.ageGroup(r)] : null;
        if (r.age) aged = true;
        r._day = firstDay(r);
        (r.genres || []).forEach(function (g) { genreCount[g] = (genreCount[g] || 0) + 1; });
        (r.tags || []).forEach(function (t) { tagCount[t] = (tagCount[t] || 0) + 1; });
        var v = S.METRICS[CONFIG.min.key].v(r);
        if (v != null) { sum += v; n++; }
      });
      avgTop = n ? sum / n : 0;
      items.forEach(function (r) { r._top = CONFIG.top(r, avgTop); });
      attachCast();
      state = readURL();
      // An address that asks for one person's titles waits for the cast.
      return (state.who ? loadCast().catch(function () {}) : Promise.resolve()).then(function () {
        loaded = true;
        apply();
        opening = false;
        openFromHash();
        // Panels opened while the data was on its way.
        if (genresDlg.open) layoutPicker();
        if (filtersDlg.open) openFilters();
        if (state.view === 'trailers') openReels();
      });
    }).catch(function () {
      grid.innerHTML = '<div class="empty"><h2>Could not load the catalogue</h2><p>Check your connection and reload.</p></div>';
    });
  }

  /* ------------------------------------------------------------------ cast */
  // Each title's billed cast by name (data/list/{kind}-cast.json), fetched once, when it is first
  // wanted: a search, or an address asking for one person's titles. Like the trailers below, it
  // goes by the list's order, so it must belong to the list the page has.
  var castData = null, castReq = null;
  function loadCast() {
    if (!CAST) return Promise.resolve();
    if (!castReq) castReq = S.getFile('list/' + kind + '-cast').then(function (p) {
      castData = S.unpack(p);
      attachCast();
    }).catch(function (err) { castReq = null; castData = null; throw err; });
    return castReq;
  }
  // Each title gets its cast, and its names become searchable.
  function attachCast() {
    if (!castData || !items.length) return;
    if (castData.s !== items.s) { castData = null; return; }
    items.forEach(function (r, i) {
      if (r._cast !== undefined) return;
      r._cast = castData[i].cast || null;
      if (r._cast) r._f = S.fold(CONFIG.fields(r) + ' ' + r._cast.join(' '));
    });
  }
  // Each film's and series' trailer (data/list/{kind}-yt.json), for the trailer feed; a game's come
  // with its backups (reels.js).
  var ytReq = null;
  function loadTrailers() {
    if (kind === 'games') return Promise.resolve();
    if (!ytReq) ytReq = S.getFile('list/' + kind + '-yt').then(function (p) {
      if (p.s !== items.s) throw new Error('trailers for another version of the list');
      S.unpack(p).forEach(function (t, i) { if (t.yt) items[i].yt = t.yt; });
    }).catch(function (err) { ytReq = null; throw err; });
    return ytReq;
  }

  /* What only a title's details show comes in a small file of its own (data/{kind}/{id}.json): its
     pages on Rotten Tomatoes, Metacritic, Wikipedia and IGN, its blurb and its cast. It is asked
     for as a card is pressed, so it is usually here by the time the details open. */
  var asked = {};
  function more(r) {
    if (!asked[r.id]) asked[r.id] = S.getFile(kind + '/' + encodeURIComponent(r.id)).then(function (m) {
      for (var k in m) r[k] = m[k];
      r._more = true;
    }).catch(function () { delete asked[r.id]; });
    return asked[r.id];
  }
  function personLink(n) { return '<a href="?who=' + encodeURIComponent(n) + '" data-who="' + esc(n) + '">' + esc(n) + '</a>'; }

  /* The details' cast: a face (TMDB's photo, or the initials), the name and the part, each the way
     to everything else on the shelf with that person. r.cast: [[name, character, photo], ...]. */
  var FACE = 'https://image.tmdb.org/t/p/w185';
  // "Chris Evans (1981)": the year tells two people apart in the filter; the row shows the name.
  function bareName(n) { return n.replace(/\s\((\d{4}|nm\d+)\)$/, ''); }
  function initials(n) { var w = bareName(n).split(/\s+/).filter(Boolean); return (w[0] ? w[0][0] : '') + (w.length > 1 ? w[w.length - 1][0] : ''); }
  function personHTML(c) {
    return '<a class="person" href="?who=' + encodeURIComponent(c[0]) + '" data-who="' + esc(c[0]) + '" title="' + esc(c[0] + (c[1] ? ' as ' + c[1] : '')) + '">' +
      '<span class="face" data-i="' + esc(initials(c[0])) + '">' + (c[2]
        ? '<img src="' + FACE + esc(c[2]) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.textContent=this.parentNode.getAttribute(\'data-i\')">'
        : esc(initials(c[0]))) + '</span>' +
      '<span class="pn">' + esc(bareName(c[0])) + '</span>' + (c[1] ? '<span class="pc">' + esc(c[1]) + '</span>' : '') + '</a>';
  }
  // late: the title's file has come, or will not.
  function castRow(r, late) {
    var sec = $('#castRow');
    if (!sec) return;
    if (r.cast) sec.querySelector('.cast-row').innerHTML = r.cast.map(personHTML).join('');
    else if (late || r._more) sec.remove();
    else sec.querySelector('.cast-row').innerHTML = new Array(7).join('<span class="person sk"><span class="face"></span><span class="pn">&nbsp;</span></span>');
  }

  /* ------------------------------------------------------------------ years */
  function setYears(s, list) {
    // Up to this year is up to now: it stays open, for next year's titles too.
    s.years = list.map(function (y) { return [y[0], y[1] && y[1] < THIS_YEAR ? y[1] : null]; }).filter(function (y) { return y[0] || y[1]; });
    s.spans = [];
    s.years.slice().sort(function (a, b) { return (a[0] || -1e9) - (b[0] || -1e9); }).forEach(function (y) {
      var last = s.spans[s.spans.length - 1];
      if (last && (!last[1] || last[1] + 1 >= y[0])) last[1] = last[1] && y[1] ? Math.max(last[1], y[1]) : null;
      else s.spans.push([y[0], y[1]]);
    });
    // Every decade at once is no filter.
    s.spans = s.spans.filter(function (y) { return y[0] || y[1]; });
  }
  var DECADES = [[2020, null, '2020s'], [2010, 2019, '2010s'], [2000, 2009, '2000s'], [1990, 1999, '1990s'], [1980, 1989, '1980s'], [null, 1979, 'Older']];
  /* A decade is on when it is picked, or lies within the years typed in. */
  function decadeOn(d) {
    return state.years.concat(state.spans).some(function (y) { return (!y[0] || (d[0] && y[0] <= d[0])) && (!y[1] || (d[1] && y[1] >= d[1])); });
  }
  /* The last year of a stretch: this one, for one with no end. */
  function lastYear(y) { return y[1] || Math.max(THIS_YEAR, y[0] || 0); }
  /* The first and last of the years picked, as the two boxes show them: '' for no first year, or for none picked. */
  function yearBounds() {
    var l = state.spans, n = l.length;
    return n ? [l[0][0] || '', lastYear(l[n - 1])] : ['', state.years.length ? THIS_YEAR : ''];
  }
  /* The boxes as those years, but for the one being typed in. */
  function renderYears(typing) {
    var y = yearBounds();
    [$('#fFrom'), $('#fTo')].forEach(function (box, i) { if (box !== typing) box.value = y[i]; });
  }

  /* -------------------------------------------------------------- filtering */
  /* What was searched for, and the person whose titles are listed. */
  function matchesText(r, s) {
    if (s.q) {
      var words = S.fold(s.q).split(' ');
      for (var i = 0; i < words.length; i++) if ((' ' + r._f).indexOf(' ' + words[i]) < 0) return false;
    }
    return !s.who || hasPerson(r, s.who);
  }
  /* Whether a title's list has any of those picked. */
  function hasOne(list, picks) { return Boolean(list) && picks.some(function (x) { return list.indexOf(x) >= 0; }); }
  /* A row of single choices (length, release, status): none, the one picked, or all but the one left out. */
  function passes(want, is) { return !want || (isPick(want) ? is(want) : !is(want.slice(1))); }
  function isLength(r, v) {
    // (A series' runtime is an episode's.)
    var m = typeOf(r) === 'movies' && r.runtime;
    return Boolean(m) && (v === 'short' ? m < 90 : v === 'mid' ? m >= 90 && m <= 120 : m > 120);
  }
  function isStatus(r, v) { return !r.film && (v === 'mini' ? Boolean(r.mini) : !r.mini && (v === 'ended') === Boolean(r.end)); }
  /* Everything except genres and themes: the pool the genre picker counts within. */
  function matchesBase(r, s) {
    if (!matchesText(r, s)) return false;
    if (s.spans.length && !(r.year && s.spans.some(function (y) { return (!y[0] || r.year >= y[0]) && (!y[1] || r.year <= y[1]); }))) return false;
    if (s.min != null) { var v = S.METRICS[CONFIG.min.key].v(r); if (v == null || v < s.min) return false; }
    // How many people it is rated by: IMDb votes, Goodreads ratings, Steam reviews.
    if (s.votes && !(CONFIG.popular(r) >= s.votes)) return false;
    if (s.type && (s.type === 'films') !== Boolean(r.film)) return false;
    if (!passes(s.len, function (v) { return isLength(r, v); }) || !passes(s.status, function (v) { return isStatus(r, v); })) return false;
    // Age ratings, countries and awards: any of those picked, none of those left out. A title without a rating fits no age.
    if (s.age.length + s.noAge.length && !r._age) return false;
    if ((s.age.length && !hasOne(r._age, s.age)) || hasOne(r._age, s.noAge)) return false;
    if ((s.country.length && !hasOne(r.country, s.country)) || hasOne(r.country, s.noCountry)) return false;
    if ((s.award.length && !hasOne(r._aw, s.award)) || hasOne(r._aw, s.noAward)) return false;
    if (s.saved && !S.Favs.has(typeOf(r), r.id)) return false;
    if (s.hidden && !S.Hidden.has(typeOf(r), r.id)) return false;
    if (s.done && (s.done === 'yes') !== S.Done.has(typeOf(r), r.id)) return false;
    // In cinemas now, or new at home (scripts/refresh/releases.mjs).
    if (!passes(s.rel, function (v) { return S.relState(r) === v; })) return false;
    return true;
  }
  /* In the billed cast, or among the directors (series: creators). */
  function hasPerson(r, who) { return (r._cast && r._cast.indexOf(who) >= 0) || names(r.by).indexOf(who) >= 0; }
  function hasAll(r, s) {
    for (var g = 0; g < s.genres.length; g++) if (!r.genres || r.genres.indexOf(s.genres[g]) < 0) return false;
    for (var t = 0; t < s.tags.length; t++) if (!r.tags || r.tags.indexOf(s.tags[t]) < 0) return false;
    return true;
  }
  function hasAny(r, s) {
    if (!s.genres.length && !s.tags.length) return true;
    for (var g = 0; g < s.genres.length; g++) if (r.genres && r.genres.indexOf(s.genres[g]) >= 0) return true;
    for (var t = 0; t < s.tags.length; t++) if (r.tags && r.tags.indexOf(s.tags[t]) >= 0) return true;
    return false;
  }
  function leftOut(r, s) { return hasOne(r.genres, s.noGenres) || hasOne(r.tags, s.noTags); }
  function matches(r, s) { return matchesBase(r, s) && !leftOut(r, s) && (s.match === 'any' ? hasAny(r, s) : hasAll(r, s)); }

  var SORTERS = {
    top: function (a, b) { return b._top - a._top; },
    popular: function (a, b) { return CONFIG.popular(b) - CONFIG.popular(a); },
    mc: function (a, b) { return (b.mc == null ? -1 : b.mc) - (a.mc == null ? -1 : a.mc) || b._top - a._top; },
    // A user score from a handful of people goes after the rest, ahead of none at all.
    mcu: function (a, b) { return userKey(b) - userKey(a) || (b.mcuN || 0) - (a.mcuN || 0); },
    rt: function (a, b) { return (b.rt == null ? -1 : b.rt) - (a.rt == null ? -1 : a.rt) || (b.rtN || 0) - (a.rtN || 0); },
    rta: function (a, b) { return (b.rta == null ? -1 : b.rta) - (a.rta == null ? -1 : a.rta) || (b.rtaN || 0) - (a.rtaN || 0); },
    // Anime by IMDb and manga by Goodreads, weighed as Films and Books are by them.
    imdb: function (a, b) { return byImdb(b) - byImdb(a); },
    gr: function (a, b) { return byGoodreads(b) - byGoodreads(a); },
    al: function (a, b) { return (b.al || 0) - (a.al || 0) || (b.alN || 0) - (a.alN || 0) || b._top - a._top; },
    steam: function (a, b) { return (b.steam == null ? -1 : b.steam + Math.min(b.steamN || 0, 5e4) / 1e6) - (a.steam == null ? -1 : a.steam + Math.min(a.steamN || 0, 5e4) / 1e6); },
    // By year, then within it by the day it came out where that is known (a recent film's release
    // dates), then by rating. The year leads so the years on the cards still read in order.
    new: function (a, b) { return (b.year || 0) - (a.year || 0) || byDay(a, b, true) || b._top - a._top; },
    old: function (a, b) { return (a.year || 9999) - (b.year || 9999) || byDay(a, b, false) || b._top - a._top; },
    az: function (a, b) { return a.title.localeCompare(b.title); },
    author: function (a, b) { return lastName(a.author).localeCompare(lastName(b.author)) || (a.year || 0) - (b.year || 0); },
  };
  /* The day a title first came out (r.day: a film's release, a series' premiere, a game's release on
     Steam, a book's first publication), else the first of a recent film's release dates. */
  function firstDay(r) { var x = r.rel; return r.day || (x && [x.t, x.d, x.p].filter(Boolean).sort()[0]) || null; }
  /* Earlier day first (later first with later); a title without one after those with one. */
  function byDay(a, b, later) {
    var x = a._day, y = b._day;
    if (x === y) return 0;
    if (!x) return 1;
    if (!y) return -1;
    return (x < y ? -1 : 1) * (later ? -1 : 1);
  }
  function byImdb(r) { return weighted(r.imdb, r.votes || 0, 15000, 7.05); }
  function byGoodreads(r) { return weighted(r.rating, r.ratings || 0, 4000, 4.1); }
  function lastName(s) { s = (s || '').trim(); return s.split(' ').pop() + ' ' + s; }
  function userKey(r) { return r.mcu == null ? -1 : (r.mcuN || 0) < 10 ? r.mcu / 100 - 0.99 : r.mcu; }

  function apply(keepScroll) {
    syncHead();
    // Before the data is in, a choice is only remembered (in the address); the list follows.
    if (!loaded) {
      writeURL();
      if (pre.length) { pre = []; skeleton(); metaEl.style.visibility = 'hidden'; }
      return;
    }
    results = items.filter(function (r) { return matches(r, state); });
    results.sort(SORTERS[state.sort] || SORTERS.top);
    // Keep the cards the page was built with while they are still the top of the list.
    var keep = pre.length && pre.every(function (id, i) { return results[i] && results[i].id === id; });
    if (keep) {
      shown = pre.length;
      grid.querySelectorAll('[data-fav]').forEach(function (f) { f.classList.toggle('on', S.Favs.has(f.getAttribute('data-as') || kind, f.getAttribute('data-fav'))); });
      paintDone();
    } else {
      shown = 0;
      grid.innerHTML = '';
    }
    pre = [];
    renderMore();
    renderMeta();
    renderChips();
    renderActive();
    renderShow();
    if (genresDlg.open) refreshPicker();
    if (filtersDlg.open) refreshCountries();
    writeURL();
    if (window.ShelfReels && window.ShelfReels.isOpen()) window.ShelfReels.refresh();
    else if (!keepScroll && window.scrollY > grid.offsetTop) window.scrollTo({ top: grid.offsetTop - 160 });
  }

  function badgeKey() { return CONFIG.badge[state.sort] || (state.min != null ? CONFIG.min.key : CONFIG.defBadge); }
  function badgeFor(r) {
    var k = badgeKey(), b = S.METRICS[k].badge(r);
    if (!b && kind === 'games' && (k === 'mc' || k === 'steam')) b = S.METRICS[k === 'mc' ? 'steam' : 'mc'].badge(r);
    if (!b && k === 'mal') b = S.METRICS[kind === 'manga' ? 'rating' : 'imdb'].badge(r);
    return b;
  }

  function renderMore() {
    var end = Math.min(shown + PAGE, results.length);
    if (!results.length) {
      grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><h2>No matches</h2><p>Try fewer filters.</p><p id="beside"><button class="btn sm" data-reset>Clear filters</button></p></div>';
      searchBeside();
      return;
    }
    var html = '';
    for (var i = shown; i < end; i++) {
      var r = results[i];
      // The first two rows load at once, the first row ahead of everything; the rest as they near the screen.
      html += S.cardHTML(kind, r, { meta: CONFIG.meta(r), badge: badgeFor(r), fav: true, eager: i < 14, high: i < 7 });
    }
    grid.insertAdjacentHTML('beforeend', html);
    shown = end;
  }

  function avgOf(rows) {
    var k = CONFIG.avg, sum = 0, n = 0;
    for (var i = 0; i < rows.length; i++) { var v = S.METRICS[k].v(rows[i]); if (v != null) { sum += v; n++; } }
    if (!n) return '';
    var a = sum / n;
    return k === 'imdb' ? 'avg ★ ' + a.toFixed(1) : k === 'mc' ? 'avg Metascore ' + Math.round(a) : 'avg ★ ' + a.toFixed(2);
  }
  /* What n of the titles listed are called: anime, or its series or films alone. */
  function noun(n) {
    var k = state.type ? S.KINDS[state.type === 'films' ? 'movies' : 'shows'] : K;
    return n === 1 ? k.one : k.many;
  }
  function renderMeta() {
    var n = results.length;
    metaEl.style.visibility = '';
    metaEl.innerHTML = '<span><b>' + n.toLocaleString() + '</b> ' + noun(n) + (n ? ' · ' + avgOf(results) : '') + '</span>' +
      (n ? '<button class="link-btn" id="surprise">' + icon('shuffle', 'sm') + ' Surprise me</button>' : '');
  }

  /* ---------------------------------------------------------------- picks */
  /* A choice is picked by a tap, left out by the next (its name struck through) and neither by a third. */
  function pickOf(key, v) {
    if (NOT[key]) return state[key].indexOf(v) >= 0 ? 'true' : state[NOT[key]].indexOf(v) >= 0 ? 'mixed' : 'false';
    var cur = segValue(key);
    return cur === v ? 'true' : v && cur === '-' + v ? 'mixed' : 'false';
  }
  function pressed(key, v) { var p = pickOf(key, v); return 'aria-pressed="' + p + '"' + (p === 'mixed' ? ' title="Left out"' : ''); }
  function press(b, key, v) {
    var p = pickOf(key, v);
    b.setAttribute('aria-pressed', p);
    if (p === 'mixed') b.title = 'Left out'; else b.removeAttribute('title');
  }
  function tapped(key, v) {
    var was = pickOf(key, v);
    unpick(key, v);
    if (was !== 'mixed') state[was === 'true' ? NOT[key] : key].push(v);
  }
  function unpick(key, v) {
    [key, NOT[key]].forEach(function (k) { state[k] = state[k].filter(function (x) { return x !== v; }); });
  }
  /* Genres and themes, picked or left out. */
  function kindCount() { return state.genres.length + state.tags.length + state.noGenres.length + state.noTags.length; }
  function clearKinds() { state.genres = []; state.tags = []; state.noGenres = []; state.noTags = []; }
  function countIn(counts, list) { (list || []).forEach(function (x) { counts[x] = (counts[x] || 0) + 1; }); }
  /* Titles per country or award (of: a title's), within everything else picked: how many each has of those
     that are not left out, and how many one that is left out takes with it. */
  function tally(key, of) {
    var free = {}, counts = {};
    free[key] = []; free[NOT[key]] = [];
    var s2 = Object.assign({}, state, free);
    items.forEach(function (r) {
      var list = of(r);
      if (!list || !list.length || !matches(r, s2)) return;
      var out = list.filter(function (x) { return state[NOT[key]].indexOf(x) >= 0; });
      if (!out.length) countIn(counts, list);
      else if (out.length === 1 && (!state[key].length || hasOne(list, state[key]))) countIn(counts, out);
    });
    return counts;
  }

  /* ---------------------------------------------------------- genre chips */
  function byCount(counts) { return function (a, b) { return (counts[b] || 0) - (counts[a] || 0) || a.localeCompare(b); }; }
  /* The quick row: the biggest genres, with anything picked from the full list up front.
     The button that opens the full list sits outside the row, so it is never scrolled away. */
  function renderChips() {
    var top = Object.keys(genreCount).sort(byCount(genreCount)).slice(0, 12), n = kindCount();
    var extra = state.genres.concat(state.noGenres).filter(function (g) { return top.indexOf(g) < 0; });
    var html = '<button class="chip" type="button" data-chip="" aria-pressed="' + !n + '">All</button>';
    state.tags.concat(state.noTags).forEach(function (t) { html += '<button class="chip" type="button" data-tag="' + esc(t) + '" ' + pressed('tags', t) + '>' + esc(t) + '</button>'; });
    extra.concat(top).forEach(function (g) {
      html += '<button class="chip" type="button" data-chip="' + esc(g) + '" ' + pressed('genres', g) + '>' + esc(g) + '</button>';
    });
    chipsEl.innerHTML = html;
    chipsEl.style.visibility = '';
    var gc = $('#genresBtn .count');
    if (gc) { gc.textContent = n; gc.hidden = !n; }
    chipFade();
  }
  var chipFade = S.edgeFade(chipsEl);   // the chip row the page was built with may already overflow

  function filterCount() {
    return (state.spans.length ? 1 : 0) + (state.min != null ? 1 : 0) + (state.votes ? 1 : 0) + (state.len ? 1 : 0) + (state.status ? 1 : 0) + (state.saved ? 1 : 0) + (state.hidden ? 1 : 0) + (state.done ? 1 : 0) + (state.rel ? 1 : 0) + (state.country.length + state.noCountry.length ? 1 : 0) + (state.award.length + state.noAward.length ? 1 : 0) + (state.age.length + state.noAge.length ? 1 : 0);
  }
  function renderActive() {
    var pills = [];
    var add = function (label, key, val, not) { pills.push('<button class="pill' + (not ? ' not" title="Left out' : '') + '" data-drop="' + key + '" data-val="' + esc(val || '') + '">' + esc(label) + icon('x') + '</button>'); };
    var one = function (names, key) { var v = state[key]; if (v) add(names[v.replace('-', '')], key, '', !isPick(v)); };
    var each = function (key, name) { [key, NOT[key]].forEach(function (k, i) { state[k].forEach(function (x) { add(name(x), key, x, i); }); }); };
    if (state.who) add(state.who, 'who');
    one(REL, 'rel');
    state.spans.forEach(function (y, i) { var end = lastYear(y); add(!y[0] ? 'Up to ' + end : y[0] === end ? end : y[0] + '–' + end, 'years', String(i)); });
    if (state.min != null) add(S.METRICS[CONFIG.min.key].label + ' ' + CONFIG.min.fmt(state.min) + (CONFIG.min.key === 'mc' ? '' : '+'), 'min');
    if (state.votes) add(S.compact(state.votes) + '+ ' + CONFIG.votes.unit, 'votes');
    one({ short: 'Under 90 min', mid: '90 to 120 min', long: 'Over 2 hours' }, 'len');
    one({ ongoing: 'Ongoing', ended: 'Ended', mini: 'Miniseries' }, 'status');
    each('age', function (k) { return k > 0 ? 'Ages ' + AGE[k] : AGE[k]; });
    each('country', String);
    each('award', function (k) { return S.AWARD_NAMES[k][0]; });
    if (state.saved) add('Saved', 'saved');
    if (state.hidden) add('Hidden', 'hidden');
    if (state.done) add(S.DONE[kind][state.done === 'yes' ? 0 : 2], 'done');
    if (state.q) add('“' + state.q + '”', 'q');
    var total = pills.length + kindCount();
    activeEl.innerHTML = pills.join('') + (total > 1 ? '<button class="link-btn" data-reset>Clear all</button>' : '');
    var fb = $('#filtersBtn .count');
    var n = filterCount();
    if (fb) { fb.textContent = n; fb.hidden = !n; }
  }

  /* ------------------------------------------------------------ panels */
  var genresDlg = $('#genresDlg'), filtersDlg = $('#filtersDlg');
  // [[group, [theme, ...]], ...]: the taxonomy the data refresh tags titles with, written in by the build.
  var TAX = window.SHELF_TAXONOMY || [];
  var groups = null, expanded = {};

  function showLabel() {
    var n = results.length;
    return n ? 'Show ' + n.toLocaleString() + ' ' + noun(n) : 'No ' + noun(0) + ' match';
  }
  function renderShow() { $('#genreShow').textContent = showLabel(); $('#filterShow').textContent = showLabel(); }

  /* What each genre and theme would give, given everything else that is picked.
     "Match all" counts what each would narrow the list to; "match any" counts each on its own.
     One left out counts the titles it alone keeps off the list. */
  function pickerCounts() {
    var gc = {}, tc = {};
    for (var i = 0; i < items.length; i++) {
      var r = items[i];
      if (!matchesBase(r, state) || (state.match === 'all' && !hasAll(r, state))) continue;
      if (!leftOut(r, state)) { countIn(gc, r.genres); countIn(tc, r.tags); continue; }
      var g = (r.genres || []).filter(function (x) { return state.noGenres.indexOf(x) >= 0; }), t = (r.tags || []).filter(function (x) { return state.noTags.indexOf(x) >= 0; });
      if (g.length + t.length === 1 && (state.match === 'all' || hasAny(r, state))) { countIn(gc, g); countIn(tc, t); }
    }
    return { gc: gc, tc: tc };
  }
  function squash(s) { return S.fold(s).replace(/ /g, ''); }

  /* Lays the picker out once per opening, search or mode change. Picks in between only
     update counts in place, so nothing jumps around while choosing. */
  function layoutPicker() {
    if (!groups) {
      var known = {};
      TAX.forEach(function (g) { g[1].forEach(function (t) { known[t] = 1; }); });
      var rest = Object.keys(tagCount).filter(function (t) { return !known[t]; }).sort(byCount(tagCount));
      groups = TAX.map(function (g) { return [g[0], g[1].filter(function (t) { return tagCount[t]; })]; })
        .concat([['More', rest]]).filter(function (g) { return g[1].length; });
    }
    var c = pickerCounts(), raw = $('#genreFind').value.trim(), find = squash(raw);
    var section = function (title, list, attr, counts, key, limit) {
      var picked = function (n) { return pickOf(key, n) !== 'false'; };
      var hit = find && squash(title).indexOf(find) >= 0;
      var names = list.filter(function (n) {
        if (picked(n)) return true;
        if (!find) return counts[n] > 0;
        return squash(n).indexOf(find) >= 0 || (hit && counts[n] > 0);
      }).sort(byCount(counts));
      if (!names.length) return '';
      var more = 0;
      if (limit && !find && !expanded[title] && names.length > limit + 2) {
        var keep = names.slice(0, limit);
        names.slice(limit).forEach(function (n) { if (picked(n)) keep.push(n); });
        more = names.length - keep.length;
        names = keep;
      }
      return '<div class="opt-group"><h3>' + esc(title) + '</h3><div class="opt-wrap">' + names.map(function (n) {
        var k = counts[n] || 0;
        return '<button class="chip" type="button" ' + attr + '="' + esc(n) + '" ' + pressed(key, n) + (k || picked(n) ? '' : ' disabled') + '>' +
          esc(n) + '<small>' + k.toLocaleString() + '</small></button>';
      }).join('') + (more ? '<button class="chip expand" type="button" data-expand="' + esc(title) + '">+ ' + more + ' more</button>' : '') + '</div></div>';
    };
    // Themes that belong to a picked genre (Slasher under Horror) come first.
    var lead = groups.filter(function (g) { return g[0].split(' & ').some(function (p) { return state.genres.indexOf(p) >= 0; }); });
    var html = section('Genres', Object.keys(genreCount), 'data-chip', c.gc, 'genres', 0) +
      lead.concat(groups.filter(function (g) { return lead.indexOf(g) < 0; })).map(function (g) {
        return section(g[0], g[1], 'data-tag', c.tc, 'tags', 10);
      }).join('');
    $('#genreBody').innerHTML = html || '<p class="p-hint">' + (find ? 'Nothing matches “' + esc(raw) + '”' : 'Nothing left with these filters') + '</p>';
    pickerHead();
  }
  function refreshPicker() {
    var c = pickerCounts();
    genresDlg.querySelectorAll('#genreBody [data-chip], #genreBody [data-tag]').forEach(function (b) {
      var isGenre = b.hasAttribute('data-chip'), name = b.getAttribute(isGenre ? 'data-chip' : 'data-tag');
      var k = (isGenre ? c.gc : c.tc)[name] || 0, key = isGenre ? 'genres' : 'tags';
      press(b, key, name);
      b.disabled = !k && pickOf(key, name) === 'false';
      b.lastChild.textContent = k.toLocaleString();
    });
    pickerHead();
  }
  function pickerHead() {
    var pill = function (attr, not) { return function (n) { return '<button class="pill' + (not ? ' not' : '') + '" type="button" ' + attr + '="' + esc(n) + '" aria-label="Remove ' + esc(n) + '">' + esc(n) + icon('x') + '</button>'; }; };
    $('#genreSel').innerHTML = state.genres.map(pill('data-chip')).join('') + state.tags.map(pill('data-tag')).join('') +
      state.noGenres.map(pill('data-chip', true)).join('') + state.noTags.map(pill('data-tag', true)).join('');
    genresDlg.querySelectorAll('[data-match]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-match') === state.match)); });
    $('#genreClear').hidden = !kindCount();
  }
  function openGenres() {
    $('#genreFind').value = '';
    if (!loaded) {
      $('#genreBody').innerHTML = '<p class="p-hint">Loading…</p>';
      if (!genresDlg.open) genresDlg.showModal();
      return;
    }
    layoutPicker();
    if (!genresDlg.open) genresDlg.showModal();
    $('#genreBody').scrollTop = 0;
  }
  $('#genreFind').addEventListener('input', layoutPicker);

  /* Countries of origin, from each title's Wikipedia categories, counted within everything else picked. */
  var allCountries = false;
  function countryCounts() { return tally('country', function (r) { return r.country; }); }
  function refreshCountries() {
    var cc = countryCounts();
    filtersDlg.querySelectorAll('[data-country]').forEach(function (b) {
      var x = b.getAttribute('data-country');
      press(b, 'country', x);
      b.lastChild.textContent = (cc[x] || 0).toLocaleString();
    });
    var vc = voteCounts();
    filtersDlg.querySelectorAll('[data-votes]').forEach(function (b) {
      var v = Number(b.getAttribute('data-votes')) || null;
      b.setAttribute('aria-pressed', String(state.votes === v));
      if (v) b.lastChild.textContent = (vc[v] || 0).toLocaleString();
    });
    var recount = function (key, counts) {
      filtersDlg.querySelectorAll('[data-seg="' + key + '"]').forEach(function (b) {
        var v = b.getAttribute('data-val');
        press(b, key, v);
        if (v) b.lastChild.textContent = (counts[v] || 0).toLocaleString();
      });
    };
    if (FILMS) recount('rel', relCounts());
    var gc = ageCounts();
    filtersDlg.querySelectorAll('[data-age]').forEach(function (b) {
      var a = b.getAttribute('data-age');
      press(b, 'age', a);
      b.lastChild.textContent = (gc[a] || 0).toLocaleString();
    });
    var ac = awardCounts();
    filtersDlg.querySelectorAll('[data-award]').forEach(function (b) {
      var k = b.getAttribute('data-award');
      press(b, 'award', k);
      b.lastChild.textContent = (ac[k] || 0).toLocaleString();
    });
  }
  /* Titles at or above each step of votes (ratings, reviews), within everything else picked. */
  function voteCounts() {
    var s2 = Object.assign({}, state, { votes: null }), vc = {}, steps = CONFIG.votes.steps;
    for (var i = 0; i < items.length; i++) {
      var r = items[i], n = CONFIG.popular(r);
      if (!n || n < steps[0] || !matches(r, s2)) continue;
      for (var j = 0; j < steps.length; j++) if (n >= steps[j]) vc[steps[j]] = (vc[steps[j]] || 0) + 1;
    }
    return vc;
  }
  /* Films in cinemas now, and new at home, within everything else picked. */
  var REL = { cinema: 'In cinemas', new: 'New at home' };
  function relCounts() {
    var s2 = Object.assign({}, state, { rel: '' }), rc = {};
    for (var i = 0; i < items.length; i++) {
      var r = items[i];
      if (!r.rel) continue;
      var st = S.relState(r);
      if ((st === 'cinema' || st === 'new') && matches(r, s2)) rc[st] = (rc[st] || 0) + 1;
    }
    return rc;
  }
  /* Titles per age, within everything else picked. */
  var AGE_ORDER = ['0', '6', '12', '16'];
  function ageCounts() { return tally('age', function (r) { return r._age; }); }
  /* Award winners per award, within everything else picked. */
  function awardCounts() { return tally('award', function (r) { return r._aw; }); }
  var AWARD_ORDER = ['picture', 'oscar', 'palme', 'lion', 'bear', 'bafta', 'globe', 'emmy', 'pulitzer', 'booker', 'intbooker', 'nba', 'hugo', 'nebula', 'womens', 'newbery', 'goty', 'tga', 'baftag', 'dice', 'gdc', 'joystick'];

  function openFilters() {
    var m = CONFIG.min, y = yearBounds();
    var html = '<div class="row-field"><label>Released</label><div class="range2">' +
      '<input type="number" id="fFrom" inputmode="numeric" placeholder="From" max="' + THIS_YEAR + '" value="' + y[0] + '" aria-label="From year">' +
      '<span>to</span><input type="number" id="fTo" inputmode="numeric" placeholder="To" max="' + THIS_YEAR + '" value="' + y[1] + '" aria-label="To year"></div>' +
      '<div class="seg">' + DECADES.map(function (d, i) {
        return '<button class="chip" type="button" data-dec="' + i + '" aria-pressed="' + decadeOn(d) + '">' + d[2] + '</button>';
      }).join('') + '</div></div>';
    var cur = state.min != null ? state.min : 0;
    html += '<div class="row-field"><label for="fMin">Minimum ' + m.label + ' <output id="fMinOut">' + (cur ? m.fmt(cur) : 'Any') + '</output></label>' +
      '<input type="range" id="fMin" min="0" max="' + m.max + '" step="' + m.step + '" value="' + cur + '"></div>';
    var vc = voteCounts();
    html += '<div class="row-field"><label>Minimum ' + CONFIG.votes.label + '</label><div class="seg">' +
      '<button class="chip" type="button" data-votes="" aria-pressed="' + !state.votes + '">Any</button>' +
      CONFIG.votes.steps.map(function (v) {
        return '<button class="chip" type="button" data-votes="' + v + '" aria-pressed="' + (state.votes === v) + '">' + S.compact(v) + '+' + (loaded ? '<small>' + (vc[v] || 0).toLocaleString() + '</small>' : '') + '</button>';
      }).join('') + '</div></div>';
    // Anime's films have a length and its series a status: while both are listed, the labels say whose.
    var films = FILMS && state.type !== 'series', series = SERIES && state.type !== 'films', both = films && series;
    if (films) html += seg(both ? 'Film length' : 'Length', 'len', [['', 'Any'], ['short', 'Under 90 min'], ['mid', '90 to 120 min'], ['long', 'Over 2 hours']]);
    if (films) {
      var rc = relCounts();
      if (rc.cinema || rc.new || state.rel) html += seg(both ? 'Film release' : 'Release', 'rel', [['', 'Any'], ['cinema', REL.cinema], ['new', REL.new]], rc);
    }
    if (series) html += seg(both ? 'Series status' : 'Status', 'status', [['', 'Any'], ['ongoing', 'Ongoing'], ['ended', 'Ended'], ['mini', 'Miniseries']]);
    if (aged) {
      var gc = ageCounts();
      html += '<div class="row-field"><label>Age rating</label><div class="seg">' + AGE_ORDER.map(function (a) {
        return '<button class="chip" type="button" data-age="' + a + '" ' + pressed('age', a) + '>' + AGE[a] + '<small>' + (gc[a] || 0).toLocaleString() + '</small></button>';
      }).join('') + '</div></div>';
    }
    if (CAST) {
      var cc = countryCounts(), all = Object.keys(cc).sort(byCount(cc));
      var list = allCountries ? all : all.slice(0, 12);
      state.country.concat(state.noCountry).forEach(function (x) { if (list.indexOf(x) < 0) list.push(x); });
      if (list.length) html += '<div class="row-field"><label>Country</label><div class="seg">' + list.map(function (x) {
        return '<button class="chip" type="button" data-country="' + esc(x) + '" ' + pressed('country', x) + '>' + esc(x) + '<small>' + (cc[x] || 0).toLocaleString() + '</small></button>';
      }).join('') + (all.length > list.length ? '<button class="chip expand" type="button" data-more-countries>+ ' + (all.length - list.length) + ' more</button>' : '') + '</div></div>';
    }
    // Hidden titles can be listed (and brought back) once there are any.
    var show = [['', 'Everything'], ['saved', 'Saved only']];
    if (TRAILERS && (state.hidden || anyIn(S.Hidden))) show.push(['hidden', 'Hidden']);
    // Awards this shelf's titles have won, with how many of those listed have won each.
    var ac = awardCounts(), ak = AWARD_ORDER.filter(function (k) { return ac[k] || pickOf('award', k) !== 'false'; });
    if (ak.length) html += '<div class="row-field"><label>Awards</label><div class="seg">' + ak.map(function (k) {
      return '<button class="chip" type="button" data-award="' + k + '" ' + pressed('award', k) + '>' + esc(S.AWARD_NAMES[k][0]) + '<small>' + (ac[k] || 0).toLocaleString() + '</small></button>';
    }).join('') + '</div></div>';
    // Finished titles (watched, read, played) can be left out, or listed alone, once there are any;
    // an export from where they were logged marks them all at once.
    var D = S.DONE[kind], any = state.done || anyIn(S.Done);
    var imp = IMPORT[kind] ? '<button class="btn sm imp" type="button" data-import>' + icon('upload', 'sm') + 'Import from ' + IMPORT[kind] + '</button>' : '';
    if (any || imp) html += '<div class="row-field"><label>' + D[0] + '</label><div class="seg">' +
      (any ? seg(null, 'done', [['', 'Any'], ['no', D[2]], ['yes', D[0]]]) : '') + imp + '</div></div>';
    html += seg('Show', 'show', show);
    $('#filterBody').innerHTML = html;
    if (!filtersDlg.open) filtersDlg.showModal();
  }
  /* Whether any title of this shelf is among those hidden, or finished. */
  function anyIn(store) { return items.some(function (r) { return store.has(typeOf(r), r.id); }); }
  function renderDecades() {
    filtersDlg.querySelectorAll('[data-dec]').forEach(function (c) { c.setAttribute('aria-pressed', String(decadeOn(DECADES[c.getAttribute('data-dec')]))); });
  }
  /* A row of choices, one of them on; with counts, each but the first ("Any") says how many titles it
     leaves, once the list is in. With no label, the choices alone, for a row built around them. */
  function segValue(key) { return key === 'show' ? (state.saved ? 'saved' : state.hidden ? 'hidden' : '') : state[key]; }
  function seg(label, key, opts, counts) {
    var chips = opts.map(function (o) {
      return '<button class="chip" type="button" data-seg="' + key + '" data-val="' + o[0] + '" ' + pressed(key, o[0]) + '>' + o[1] + (counts && loaded && o[0] ? '<small>' + (counts[o[0]] || 0).toLocaleString() + '</small>' : '') + '</button>';
    }).join('');
    return label == null ? chips : '<div class="row-field"><label>' + label + '</label><div class="seg" role="group" aria-label="' + label + '">' + chips + '</div></div>';
  }
  filtersDlg.addEventListener('input', function (e) {
    if (e.target.id === 'fMin') {
      var v = Number(e.target.value);
      state.min = v > 0 ? v : null;
      $('#fMinOut').textContent = v > 0 ? CONFIG.min.fmt(v) : 'Any';
      apply(true);
    } else if (e.target.id === 'fFrom' || e.target.id === 'fTo') {
      var rawFrom = $('#fFrom').value, rawTo = $('#fTo').value;
      // Wait for a whole year: "19" on the way to "1990" is not a filter.
      if ((rawFrom && rawFrom.replace('-', '').length < 3) || (rawTo && rawTo.replace('-', '').length < 3)) return;
      // Nor is a last year before the first: "201" on the way to "2015". A first year moved past the last goes up to now.
      if (rawFrom && rawTo && Number(rawTo) < Number(rawFrom)) { if (e.target.id === 'fTo') return; rawTo = ''; }
      setYears(state, [[Number(rawFrom) || null, Number(rawTo) || null]]);
      renderDecades();
      renderYears(e.target);
      apply(true);
    }
  });
  // Done typing: both boxes as what is picked.
  filtersDlg.addEventListener('change', function (e) { if (e.target.id === 'fFrom' || e.target.id === 'fTo') renderYears(); });

  /* ------------------------------------------------------------- detail */
  var detailDlg = $('#detailDlg'), current = null;
  function scoreBlock(v, cls, label, sub, href) {
    var tag = href ? 'a class="score" href="' + esc(href) + '" target="_blank" rel="noopener"' : 'div class="score"';
    return '<' + tag + '><span class="v ' + cls + '">' + v + '</span><span class="l"><b>' + label + '</b><span>' + sub + '</span></span></' + (href ? 'a' : 'div') + '>';
  }
  /* A source with a critics' and an audience score (Metacritic, Rotten Tomatoes): one block
     under the source's name, each score with its own count and link. */
  function scorePair(source, parts) {
    parts = parts.filter(Boolean);
    return parts.length ? '<div class="score duo"><span class="src">' + source + '</span><div class="duo-in">' + parts.join('') + '</div></div>' : '';
  }
  function part(v, cls, label, sub, href) {
    var tag = href ? 'a class="part" href="' + esc(href) + '" target="_blank" rel="noopener"' : 'span class="part"';
    return '<' + tag + '><span class="v ' + cls + '">' + v + '</span><span class="l"><b>' + label + '</b><span>' + sub + '</span></span></' + (href ? 'a' : 'span') + '>';
  }
  function count(n, one) { return n.toLocaleString() + ' ' + one + (n === 1 ? '' : 's'); }
  function scoresHTML(r) {
    var h = [], is = typeOf(r);
    // Anime's and manga's own viewers and readers lead. Each page is one season's, so a series goes by its first.
    var fan = is === 'books' ? 'manga/' : 'anime/';
    if (r.mal != null) h.push(scoreBlock(r.mal.toFixed(2), 'plain', 'MyAnimeList', S.compact(r.malN) + ' members', r.malId ? 'https://myanimelist.net/' + fan + r.malId : null));
    if (r.al != null) h.push(scoreBlock(r.al + '%', S.alTone(r.al), 'AniList', S.compact(r.alN) + ' users', r.alId ? 'https://anilist.co/' + fan + r.alId : null));
    var mcPage = r.mcSlug ? 'https://www.metacritic.com/' + { movies: 'movie', shows: 'tv', games: 'game' }[is] + '/' + r.mcSlug + '/' : null;
    var metacritic = scorePair('Metacritic', [
      r.mc != null && part(r.mc, S.tone(r.mc), 'Critics', r.mcN ? count(r.mcN, 'review') : 'Metascore', mcPage),
      r.mcu != null && part(r.mcu.toFixed(1), S.tone(Math.round(r.mcu * 10)), 'Users', r.mcuN ? count(r.mcuN, 'rating') : 'User score', mcPage && mcPage + 'user-reviews/'),
    ]);
    if (is === 'movies' || is === 'shows') {
      if (r.imdb != null) h.push(scoreBlock(r.imdb.toFixed(1), 'plain', 'IMDb', S.compact(r.votes) + ' votes', 'https://www.imdb.com/title/' + r.id + '/'));
      h.push(metacritic);
      var rtPage = r.rtPath ? 'https://www.rottentomatoes.com/' + r.rtPath : null;
      h.push(scorePair('Rotten Tomatoes', [
        r.rt != null ? part(r.rt + '%', r.rt >= 60 ? 'good' : 'bad', 'Critics', r.rtN ? count(r.rtN, 'review') : 'Tomatometer', rtPage)
          // Too few critics for a Tomatometer: say so rather than leave a gap.
          : r.rtN != null && part('–', 'plain', 'Critics', count(r.rtN, 'review') + (r.rtN < 5 ? ', too few to score' : ', no score yet'), rtPage),
        // RT gives the audience's count in bands ("25,000+").
        r.rta != null && part(r.rta + '%', r.rta >= 60 ? 'good' : 'bad', 'Audience', r.rtaN ? r.rtaN.toLocaleString() + '+ ratings' : 'Popcornmeter', rtPage),
      ]));
    } else if (kind === 'games') {
      h.push(metacritic);
      if (r.steam != null) h.push(scoreBlock(r.steam + '%', S.tone(r.steam), 'Steam reviews', S.compact(r.steamN) + ' reviews', r.steamId ? 'https://store.steampowered.com/app/' + r.steamId + '/' : null));
      if (r.ign != null) h.push(scoreBlock(r.ign, S.tone(r.ign * 10), 'IGN', 'out of 10', r.ignUrl || null));
    } else {
      if (r.rating != null) h.push(scoreBlock(r.rating.toFixed(2), 'plain', 'Goodreads', S.compact(r.ratings) + ' ratings', r.gr ? 'https://www.goodreads.com/book/show/' + r.gr : r.isbn ? 'https://www.goodreads.com/book/isbn/' + r.isbn : null));
    }
    return h.join('');
  }
  /* Each award with its year(s) and categories: "Oscars 2017 · Best Picture, Best Supporting Actor". */
  function awardsHTML(r) {
    if (!r.aw || !r.aw.length) return '';
    // The award's top category (Best Picture, Outstanding Drama Series, Game of the Year) leads.
    var top = /^(best picture|best film|best motion picture|outstanding (drama|comedy|limited|miniseries)|best television series|(ultimate )?game of the year|best game|best novel|fiction)/i;
    return '<ul class="d-awards" aria-label="Awards">' + r.aw.map(function (a) {
      var n = S.AWARD_NAMES[a[0]] || [a[0]], cats = a.slice(2).filter(Boolean);
      cats.sort(function (x, y) { return top.test(y) - top.test(x); });
      return '<li>' + icon('trophy', 'sm') + '<span><b>' + esc(cats.length > 1 && n[1] ? n[1] : n[0]) + '</b>' + (a[1] ? ' ' + esc(a[1]) : '') +
        (cats.length ? '<span class="d-aw-c">' + esc(cats.join(', ')) + '</span>' : '') + '</span></li>';
    }).join('') + '</ul>';
  }
  /* A recent film's way home: when it reached (or reaches) cinemas, digital, streaming and Blu-ray,
     with the step it is at now ringed. One country's dates, the US's as a rule (scripts/refresh/releases.mjs). */
  function releaseHTML(r) {
    var x = r.rel;
    if (!x) return '';
    var st = S.relState(r), now = S.isoToday(), here = st === 'new' ? [x.d, x.p].filter(function (v) { return v && v <= now; }).sort()[0] : null;
    var item = function (ic, label, iso, note, on) {
      return '<span class="rel' + (on ? ' on' : '') + '">' + icon(ic, 'sm') + '<b>' + esc(label) + '</b>' +
        (iso ? '<span>' + esc(S.relDate(iso)) + '</span>' : '') + (note ? '<em>' + esc(note) + '</em>' : '') + '</span>';
    };
    // [date, html], in date order: the way from cinemas to the shelf at home.
    var l = [];
    if (x.t) l.push([x.t, item('ticket', 'Cinemas', x.t, x.tl ? 'limited' : S.relUntil(x.t), st === 'cinema' || st === 'soon')]);
    if (x.d) l.push([x.d, item('screen', x.dn || 'Digital', x.d, S.relUntil(x.d), here === x.d)]);
    else if (st === 'cinema' || st === 'soon') l.push(['~', item('screen', 'Digital', null, 'not announced yet')]);
    (x.s || []).forEach(function (v) { l.push([v[1], item('screen', v[0], v[1], S.relUntil(v[1]))]); });
    if (x.p) l.push([x.p, item('disc', 'Blu-ray & DVD', x.p, S.relUntil(x.p), here === x.p && here !== x.d)]);
    l.sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0; });
    return '<div class="d-release" title="Release dates in ' + esc(countryName(x.c)) + '">' + l.map(function (v) { return v[1]; }).join('') + '</div>';
  }
  function countryName(c) {
    try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(c) || c; } catch (e) { return c; }
  }
  function metaBits(r) {
    var b = [], is = typeOf(r), rated = r.age ? ' <b class="age" title="Age rating">' + esc(r.age) + '</b>' : '';
    if (is === 'books') { b.push(esc(r.author)); if (r.year) b.push(r.year < 0 ? -r.year + ' BC' : r.year); }
    else if (is === 'shows') { b.push(years(r) + rated); if (r.seasons) b.push(r.seasons + (r.seasons === 1 ? ' season' : ' seasons')); if (r.runtime) b.push(runtime(r.runtime) + ' episodes'); if (r.by) b.push('By ' + names(r.by).map(personLink).join(', ')); }
    else if (is === 'movies') { b.push(r.year + rated); if (r.runtime) b.push(runtime(r.runtime)); if (r.by) b.push('Directed by ' + names(r.by).map(personLink).join(', ')); }
    else { b.push(r.year); if (r.steamId) b.push('On Steam'); }
    return b.filter(Boolean).map(function (x) { return '<span>' + x + '</span>'; }).join('');
  }
  function linksHTML(r) {
    var l = [];
    // (r.w: it has an article, whose name is on its way with the title's file.)
    if (r.wiki || r.w) l.push(['Wikipedia', r.wiki ? 'https://en.wikipedia.org/wiki/' + encodeURIComponent(r.wiki.replace(/ /g, '_')) : null]);
    if (kind === 'games' && r.steamId) l.push(['Steam store', 'https://store.steampowered.com/app/' + r.steamId + '/']);
    // Prices and sales, from SteamDB's own pages rather than a copy of them here.
    if (kind === 'games' && r.steamId) l.push(['Price history', 'https://steamdb.info/app/' + r.steamId + '/', 'Prices and sales on SteamDB']);
    if (CAST) l.push(['IMDb', 'https://www.imdb.com/title/' + r.id + '/']);
    return l.map(function (x) { return '<a class="btn sm"' + (x[1] ? ' href="' + esc(x[1]) + '" target="_blank" rel="noopener"' : '') + (x[2] ? ' title="' + esc(x[2]) + '"' : '') + '>' + x[0] + icon('ext', 'sm') + '</a>'; }).join('');
  }

  function open(id, push) {
    var r = byId[id];
    if (!r) return;
    current = r;
    var tags = (r.genres || []).map(function (g) { return '<a href="?genre=' + encodeURIComponent(g) + '" data-chip="' + esc(g) + '">' + esc(g) + '</a>'; })
      .concat((r.tags || []).slice(0, 6).map(function (t) { return '<a href="?theme=' + encodeURIComponent(t) + '" data-tag="' + esc(t) + '">' + esc(t) + '</a>'; })).join('');
    var saved = S.Favs.has(typeOf(r), r.id), sim = similar(r);
    $('#detailBody').innerHTML =
      '<div class="detail" style="--k:var(--k-' + kind + ')">' +
        S.coverHTML(kind, r, { eager: true }) +
        '<div class="d-head">' +
          '<div class="d-kind">' + (kind === 'anime' ? 'Anime ' + S.KINDS[typeOf(r)].one : K.one.charAt(0).toUpperCase() + K.one.slice(1)) + '</div>' +
          '<h2 class="d-title" id="detailTitle">' + esc(r.title) + '</h2>' +
          '<div class="d-meta">' + metaBits(r) + '</div>' +
        '</div>' +
        '<div class="d-body">' +
          releaseHTML(r) +
          (tags ? '<div class="d-genres">' + tags + '</div>' : '') +
          '<div class="scores" id="scores">' + scoresHTML(r) + '</div>' +
          awardsHTML(r) +
          '<p class="summary" id="summary">' + (r.blurb ? esc(r.blurb) : '') + '</p>' +
          '<div class="d-actions">' +
            '<button class="btn sm" id="saveBtn" aria-pressed="' + saved + '">' + icon('heart', 'sm') + (saved ? 'Saved' : 'Save') + '</button>' +
            doneButton(S.Done.has(typeOf(r), r.id)) +
            (TRAILERS ? hideButton(S.Hidden.has(typeOf(r), r.id)) : '') +
            (r.v || r.tr ? '<button class="btn sm primary" id="trailerBtn">' + icon('play', 'sm') + 'Trailer</button>' : '') +
            '<button class="btn sm" id="shareBtn">' + icon('link', 'sm') + 'Copy link</button>' +
            '<span class="d-links" id="links">' + linksHTML(r) + '</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      (CAST ? '<section class="cast" id="castRow" aria-labelledby="castTitle"><h3 id="castTitle">Cast</h3><div class="cast-row"></div></section>' : '') +
      (r.epg ? '<section class="eps" id="eps" aria-labelledby="epsTitle"><h3 id="epsTitle">Episodes<small>IMDb ratings</small></h3>' +
        '<div class="eps-scroll"></div><p class="eps-best"></p><div class="ep-tip" role="tooltip" hidden></div></section>' : '') +
      (sim.length ? '<div class="similar"><h3>More like this</h3><div class="mini-row" id="simRow">' +
        sim.map(function (x) { return S.cardHTML(kind, x, { meta: CONFIG.meta(x) }); }).join('') + '</div></div>' : '');
    if (!detailDlg.open) detailDlg.showModal();
    detailDlg.querySelector('.sheet').scrollTop = 0;
    if (push !== false) history.replaceState(null, '', location.pathname + location.search + '#' + encodeURIComponent(r.id));
    castRow(r);
    if (r.epg) episodes(r);
    if (r._more) summary(r);
    else more(r).then(function () {
      if (current !== r) return;
      // The same blocks again, now with their links.
      $('#scores').innerHTML = scoresHTML(r);
      $('#links').innerHTML = linksHTML(r);
      if (r.blurb) $('#summary').textContent = r.blurb;
      summary(r);
      castRow(r, true);
    });
  }
  document.addEventListener('pointerdown', function (e) {
    var c = e.target.closest && e.target.closest('.card[data-id]'), r = c && byId[c.getAttribute('data-id')];
    if (r) more(r);
  }, { passive: true });

  function doneButton(on) {
    return '<button class="btn sm" id="doneBtn" aria-pressed="' + on + '">' + icon('check', 'sm') + S.DONE[kind][on ? 0 : 1] + '</button>';
  }
  /* Finished titles keep their place in the catalogue, with a tick, and leave the feed and the suggestions. */
  function setDone(id, on) {
    var as = typeOf(byId[id]);
    if (S.Done.has(as, id) !== on) S.Done.toggle(as, id);
    var b = $('#doneBtn');
    if (b && current && current.id === id) { b.setAttribute('aria-pressed', String(on)); b.innerHTML = icon('check', 'sm') + S.DONE[kind][on ? 0 : 1]; }
    paintDone();
    if (state.done) apply(true);
  }
  /* The ticks on the grid's cards, after titles are marked (or on the cards the page was built with). */
  function paintDone() {
    grid.querySelectorAll('.card[data-id]').forEach(function (c) {
      var as = c.querySelector('[data-as]'), on = S.Done.has(as ? as.getAttribute('data-as') : kind, c.getAttribute('data-id')), tick = c.querySelector('.cover > .done');
      if (on && !tick) c.querySelector('.cover').insertAdjacentHTML('beforeend', S.doneTick(kind));
      else if (!on && tick) tick.remove();
    });
  }

  /* --------------------------------------------------- importing finished */
  /* An export from Letterboxd, IMDb or Goodreads marks everything it says was finished, all at once.
     backlog.js reads it, in this browser; an IMDb export marks series as well as films. */
  var picker = null, backlogJs = null;
  var IMPORT_SAYS = {
    unknown: 'That is not an export from Letterboxd, IMDb or Goodreads',
    watchlist: 'That is a watchlist. Choose watched.csv, or the whole export',
    unrated: 'That list rates nothing. Export your ratings instead',
    none: 'Nothing in it is on the read shelf',
  };
  function loadBacklog() {
    if (window.ShelfBacklog) return Promise.resolve();
    if (!backlogJs) backlogJs = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = 'assets/backlog.js?v=' + BUILD;
      sc.onload = resolve;
      sc.onerror = function () { backlogJs = null; reject(); };
      document.head.appendChild(sc);
    });
    return backlogJs;
  }
  function pickImport() {
    if (!picker) {
      picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.csv,.zip,text/csv,application/zip';
      picker.hidden = true;
      picker.addEventListener('change', function () { var f = picker.files && picker.files[0]; picker.value = ''; if (f) importFile(f); });
      // Inside the open panel: everything outside a modal dialog is out of reach.
      filtersDlg.appendChild(picker);
    }
    picker.click();
  }
  function importFile(file) {
    var B, say = function (msg, action) { S.toast(msg, { host: filtersDlg.open ? filtersDlg : null, action: action }); };
    loadBacklog().then(function () { B = window.ShelfBacklog; return file.arrayBuffer(); }).then(function (buf) {
      var head = new Uint8Array(buf.slice(0, 2));
      // "PK": a ZIP, as Letterboxd's whole export comes.
      if (head[0] === 0x50 && head[1] === 0x4b) return B.readZip(buf).then(B.finishedFromZip);
      return B.readFinished(new TextDecoder().decode(buf), file.name);
    }).then(function (found) {
      if (found.error) return say(IMPORT_SAYS[found.error] || IMPORT_SAYS.unknown);
      var kinds = found.source === 'imdb' ? ['movies', 'shows'] : found.source === 'goodreads' ? ['books'] : ['movies'];
      return Promise.all(kinds.map(S.everyRow)).then(function (lists) {
        var cats = {}, added = {}, parts = [];
        kinds.forEach(function (k, i) { cats[k] = lists[i]; });
        var ids = B.matchFinished(found, cats);
        kinds.forEach(function (k) {
          var n = (ids[k] || []).length;
          added[k] = S.Done.addAll(k, ids[k] || []);
          if (n) parts.push(n.toLocaleString() + ' ' + (n === 1 ? S.KINDS[k].one : S.KINDS[k].many));
        });
        if (!parts.length) return say('None of them are on Shelf');
        doneChanged();
        say(parts.join(' and ') + ' marked ' + (found.source === 'goodreads' ? 'read' : 'watched'), ['Undo', function () {
          kinds.forEach(function (k) { S.Done.removeAll(k, added[k]); });
          doneChanged();
        }]);
      });
    }).catch(function () { say('That file could not be read'); });
  }
  function doneChanged() {
    paintDone();
    apply(true);
    if (filtersDlg.open) openFilters();
  }

  function hideButton(on) {
    return '<button class="btn sm" id="hideBtn" aria-pressed="' + on + '" title="Keep it out of trailers and suggestions">' + icon('eyeOff', 'sm') + (on ? 'Hidden' : 'Hide') + '</button>';
  }
  /* Hidden titles stay in the catalogue but leave the trailer feed and the suggestions. */
  function setHidden(id, on) {
    var as = typeOf(byId[id]);
    if (S.Hidden.has(as, id) !== on) S.Hidden.toggle(as, id);
    var b = $('#hideBtn');
    // Changed in place, so the button keeps focus (and the toast finds the dialog it is in).
    if (b && current && current.id === id) { b.setAttribute('aria-pressed', String(on)); b.innerHTML = icon('eyeOff', 'sm') + (on ? 'Hidden' : 'Hide'); }
    if (window.ShelfReels) window.ShelfReels.sync(id);
    if (state.hidden) apply(true);
  }

  var sumCache = {};
  function summary(r) {
    var el = $('#summary');
    var done = function (text, src) {
      if (current !== r || !el) return;
      if (!text) return;
      // Two sentences is enough to decide; the full article is a click away.
      var sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) || [text];
      var s = sentences.slice(0, 2).join('').trim();
      if (s.length > 330) s = s.slice(0, 330).replace(/\s+\S*$/, '') + '…';
      el.innerHTML = esc(s) + (src ? ' <a class="src" href="' + esc(src) + '" target="_blank" rel="noopener">Wikipedia</a>' : '');
    };
    if (!r.wiki) return;
    if (sumCache[r.id]) return done(sumCache[r.id][0], sumCache[r.id][1]);
    fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(r.wiki.replace(/ /g, '_')))
      .then(function (x) { return x.ok ? x.json() : null; })
      .then(function (j) {
        if (!j || j.type === 'disambiguation' || !j.extract) return;
        sumCache[r.id] = [j.extract, j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page];
        done(sumCache[r.id][0], sumCache[r.id][1]);
      }).catch(function () {});
  }

  /* --------------------------------------------------------- episode grid */
  /* A series' episodes in shades of their IMDb ratings, a row a season, or a column a season where
     its longest season will not fit across (a phone, a 24-episode season). Each series' grid is a
     small file of its own (data/episodes/), read when its details open; r.epg = [seasons, longest
     season] keeps the room for it meanwhile. In a grid file, a title of null marks an episode
     number IMDb has nothing for, and e (where a season counts on from the last) the real numbers. */
  var epFiles = {}, epNow = null;
  var EP_CELL = 38, EP_HEAD = 50;
  // 0 (6.0 or less) to 11 (9.3 and up): the shades in app.css, darker for better in the light theme.
  function shade(v) { return 'h' + Math.max(0, Math.min(11, Math.round((v - 6) / 0.3))); }
  function epNo(g, s, i) { return g.e && g.e[s] ? g.e[s][i] : i + 1; }
  function epAvg(list) {
    var sum = 0, n = 0;
    list.forEach(function (v) { if (v != null) { sum += v; n++; } });
    return n ? sum / n : null;
  }
  function epCell(g, s, i) {
    if (!g) return '<td class="sk"></td>';
    if (i >= g.r[s].length || (g.r[s][i] == null && g.t[s][i] == null)) return '<td class="gap"></td>';
    var v = g.r[s][i];
    return '<td class="' + (v == null ? 'na' : shade(v)) + '" data-ep="' + s + ',' + i + '">' + (v == null ? '' : v.toFixed(1)) + '</td>';
  }
  function avgCell(g, s) {
    var a = g ? epAvg(g.r[s]) : null;
    return '<td class="avg ' + (!g ? 'sk' : a == null ? 'na' : shade(a)) + '">' + (a == null ? '' : a.toFixed(1)) + '</td>';
  }
  /* g null: the grid's frame, while its file loads. */
  function epTable(r, g, across) {
    var seasons = r.epg[0], longest = r.epg[1], h = '', s, i;
    var sLabel = function (x) { return 'S' + (g ? g.n[x] : x + 1); };
    if (across) {
      h += '<thead><tr><td></td><th scope="col">Avg</th><td class="sp"></td>';
      for (i = 0; i < longest; i++) h += '<th scope="col">E' + (i + 1) + '</th>';
      h += '</tr></thead><tbody>';
      for (s = 0; s < seasons; s++) {
        h += '<tr><th scope="row">' + sLabel(s) + '</th>' + avgCell(g, s) + '<td class="sp"></td>';
        for (i = 0; i < longest; i++) h += epCell(g, s, i);
        h += '</tr>';
      }
    } else {
      h += '<thead><tr><td></td>';
      for (s = 0; s < seasons; s++) h += '<th scope="col">' + sLabel(s) + '</th>';
      h += '</tr></thead><tbody><tr><th scope="row">Avg</th>';
      for (s = 0; s < seasons; s++) h += avgCell(g, s);
      h += '</tr><tr class="sp"><td></td></tr>';
      for (i = 0; i < longest; i++) {
        h += '<tr><th scope="row">E' + (i + 1) + '</th>';
        for (s = 0; s < seasons; s++) h += epCell(g, s, i);
        h += '</tr>';
      }
    }
    return '<table class="ep-grid' + (across ? ' across' : '') + '">' + h + '</tbody></table>';
  }
  function epLine(g, s, i) {
    var t = g.t[s][i];
    return 'S' + g.n[s] + ' E' + epNo(g, s, i) + (t ? ' · ' + t : '');
  }
  /* The best-rated episode, or the first two of those tied for it. */
  function bestEp(g) {
    var top = null, at = [];
    g.r.forEach(function (l, s) { l.forEach(function (v, i) {
      if (v == null || (top != null && v < top)) return;
      if (top == null || v > top) { top = v; at = []; }
      at.push([s, i]);
    }); });
    if (top == null) return '';
    var name = function (p) {
      var t = g.t[p[0]][p[1]], no = 'S' + g.n[p[0]] + ' E' + epNo(g, p[0], p[1]);
      return t ? '<b>' + esc(t) + '</b> (' + no + ')' : '<b>' + no + '</b>';
    };
    var names = at.slice(0, 2).map(name).join(at.length > 2 ? ', ' : ' and ') + (at.length > 2 ? ' and ' + (at.length - 2) + ' more' : '');
    return 'Best rated: ' + names + ', ' + top.toFixed(1);
  }
  function episodes(r) {
    var sec = $('#eps');
    if (!sec) return;
    // Seasons as rows when the longest fits across: the label, the average, a gap, the episodes.
    var across = sec.clientWidth >= EP_HEAD + EP_CELL * (r.epg[1] + 1) + 8;
    var done = function (g) {
      var now = $('#eps');
      if (current !== r || !now) return;
      if (!g) { now.remove(); return; }
      epNow = g;
      now.querySelector('.eps-scroll').innerHTML = epTable(r, g, across);
      now.querySelector('.eps-best').innerHTML = bestEp(g);
    };
    if (epFiles[r.id]) return done(epFiles[r.id]);
    sec.querySelector('.eps-scroll').innerHTML = epTable(r, null, across);
    fetch('data/episodes/' + encodeURIComponent(r.id) + '.json?v=' + ((document.querySelector('meta[name="shelf-build"]') || {}).content || ''))
      .then(function (x) { return x.ok ? x.json() : null; })
      .then(function (g) { if (g) epFiles[r.id] = g; done(g); }, function () { done(null); });
  }
  /* The episode under the pointer (or tapped): its rating, number and title, above it. */
  function epTip(td) {
    var sec = $('#eps'), tip = sec && sec.querySelector('.ep-tip');
    if (!tip) return;
    var on = sec.querySelector('td.on');
    if (on) on.classList.remove('on');
    if (!td || !epNow) { tip.hidden = true; return; }
    var p = td.getAttribute('data-ep').split(','), s = Number(p[0]), i = Number(p[1]), v = epNow.r[s][i];
    tip.innerHTML = '<b>' + (v == null ? 'Not rated yet' : v.toFixed(1)) + '</b><span>' + esc(epLine(epNow, s, i)) + '</span>';
    tip.hidden = false;
    td.classList.add('on');
    var c = td.getBoundingClientRect(), b = sec.getBoundingClientRect(), w = tip.offsetWidth;
    var x = c.left - b.left + c.width / 2;
    tip.style.left = Math.max(w / 2, Math.min(b.width - w / 2, x)) + 'px';
    tip.style.top = (c.top - b.top - 6) + 'px';
  }
  detailDlg.addEventListener('pointerover', function (e) {
    var td = e.target.closest && e.target.closest('#eps td[data-ep]');
    if (td) epTip(td);
    else if (!e.target.closest || !e.target.closest('#eps .ep-grid')) epTip(null);
  });
  detailDlg.addEventListener('scroll', function () { epTip(null); }, true);

  /* Same-shelf recommendations: shared genres and themes, weighted by how rare
     they are, plus the same director or author, nudged towards better-rated
     and better-known titles. */
  var idf = null;
  function names(s) { return (s || '').split(/,\s*/).filter(Boolean); }
  function similar(r) {
    if (!idf) {
      idf = {};
      var N = items.length;
      Object.keys(genreCount).forEach(function (g) { idf['g:' + g] = Math.log(N / genreCount[g]); });
      // Themes are finer than genres but noisier, so each counts for less.
      Object.keys(tagCount).forEach(function (t) { idf['t:' + t] = Math.log(N / tagCount[t]) * 0.5; });
    }
    var mine = {};
    (r.genres || []).forEach(function (g) { mine['g:' + g] = 1; });
    (r.tags || []).forEach(function (t) { mine['t:' + t] = 1; });
    var makers = names(r.by || r.author);
    var g = r.genres || [];
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var x = items[i];
      if (x === r || (TRAILERS && S.Hidden.has(typeOf(x), x.id)) || S.Done.has(typeOf(x), x.id)) continue;
      var s = 0, shared = 0;
      // Shared genres count for their rarity; genres the original lacks count a little against.
      if (x.genres) for (var a = 0; a < x.genres.length; a++) {
        if (mine['g:' + x.genres[a]]) { s += idf['g:' + x.genres[a]]; shared++; } else s -= idf['g:' + x.genres[a]] * 0.35;
      }
      if (x.tags) for (var b = 0; b < x.tags.length; b++) if (mine['t:' + x.tags[b]]) s += idf['t:' + x.tags[b]];
      if (g.length > 1 && shared >= g.length) s += 1;
      if (makers.length && names(x.by || x.author).some(function (m) { return makers.indexOf(m) >= 0; })) s += 3.5;
      // (On the anime and manga shelves everything has that much in common already.)
      if (kind !== 'anime' && kind !== 'manga' && (s <= 0 || (!shared && s < 3))) continue;
      if (r.year && x.year) s += Math.max(0, 1 - Math.abs(r.year - x.year) / 25) * 0.8;
      s += Math.max(0, x._top - avgTop) * (CONFIG.min.max === 100 ? 0.07 : CONFIG.min.max === 5 ? 2.5 : 0.8);
      s += Math.log10(1 + CONFIG.popular(x)) * 0.5;
      out.push([s, x]);
    }
    out.sort(function (p, q) { return q[0] - p[0]; });
    var seen = {}, list = [];
    for (var j = 0; j < out.length && list.length < 14; j++) {
      var key = S.fold(out[j][1].title).replace(/\b(part|vol|volume|chapter|season)\b.*$/, '').slice(0, 18);
      if (seen[key]) continue;
      seen[key] = 1;
      list.push(out[j][1]);
    }
    return list;
  }

  function hashId() { return decodeURIComponent(location.hash.slice(1)); }
  function openFromHash() {
    var id = hashId();
    if (id && byId[id]) open(id, false);
    else if (id && !document.getElementById(id)) lookBeside(id);
  }
  /* A search or a person with nothing here may have something on the shelf beside this one (Hayao
     Miyazaki, looked up on Films): a way there with how many, or, for an address opened with it that
     dates from before anime and manga had their own shelves, straight there. */
  var opening = true, besideP = {};
  function besideRows(k) {
    if (!besideP[k]) besideP[k] = Promise.all([S.shelfRows(k), CAST ? S.getFile('list/' + k + '-cast').then(function (p) { return S.unpack(p); }).catch(function () { return null; }) : null]).then(function (x) {
      var rows = x[0], cast = x[1] && x[1].s === rows.s ? x[1] : null;
      rows.forEach(function (r, i) {
        r._cast = cast ? cast[i].cast || null : null;
        r._f = S.fold([r.title, r.alt, r.by, r.author].concat(r._cast || []).join(' '));
      });
      return rows;
    }).catch(function () { besideP[k] = null; return []; });
    return besideP[k];
  }
  function searchBeside() {
    var q = state.q, who = state.who, el = $('#beside');
    if (!q && !who) return;
    var go = opening && MOVED && !state.view && !filterCount() && !kindCount();
    BESIDE.forEach(function (k) {
      besideRows(k).then(function (rows) {
        var hits = rows.filter(function (r) { return matchesText(r, { q: q, who: who }); });
        if (!hits.length || state.q !== q || state.who !== who || $('#beside') !== el) return;
        var p = new URLSearchParams();
        if (q) p.set('q', q);
        if (who) p.set('who', who);
        if (go) {
          if (MOVED[3] && hits.some(function (r) { return Boolean(r.film) === (MOVED[3] === 'films'); })) p.set('type', MOVED[3]);
          location.replace(S.KINDS[k].page + '?' + p);
          return;
        }
        el.insertAdjacentHTML('afterbegin', '<a class="btn sm primary" href="' + S.KINDS[k].page + '?' + esc(p.toString()) + '">' + hits.length.toLocaleString() + ' in ' + S.KINDS[k].label + '</a> ');
      });
    });
  }
  /* A title that is not on this shelf but on the one it was parted from (a link from before anime
     and manga had their own, or a title since told to be one, or not): on to it there. */
  var BESIDE = { movies: ['anime'], shows: ['anime'], anime: ['movies', 'shows'], books: ['manga'], manga: ['books'] }[kind] || [], looked = {};
  function lookBeside(id) {
    if (looked[id]) return;
    looked[id] = true;
    BESIDE.forEach(function (k) {
      S.shelfRows(k).then(function (rows) {
        var hit = rows.filter(function (r) { return r.id === id || (r.was && r.was.indexOf(id) >= 0); })[0];
        if (hit && hashId() === id) location.replace(S.KINDS[k].page + '#' + encodeURIComponent(hit.id));
      }).catch(function () { looked[id] = false; });
    });
  }

  /* -------------------------------------------------------------- events */
  var qT, castAsked = false;
  qEl.addEventListener('input', function () {
    qEl.parentNode.classList.toggle('has-value', Boolean(qEl.value));
    // A search can be for a name in the cast: fetch the cast with the first keystroke.
    if (CAST && !castAsked) { castAsked = true; loadCast().then(function () { if (state.q) apply(true); }, function () { castAsked = false; }); }
    clearTimeout(qT);
    qT = setTimeout(function () { state.q = qEl.value.trim(); apply(); }, 140);
  });
  $('#q + .clear, .field .clear').addEventListener('click', function () { qEl.value = ''; qEl.parentNode.classList.remove('has-value'); state.q = ''; apply(); qEl.focus(); });
  sortEl.addEventListener('change', function () { state.sort = sortEl.value; apply(); });

  document.addEventListener('click', function (e) {
    var t = e.target;
    var fav = t.closest('[data-fav]');
    if (fav) {
      e.preventDefault(); e.stopPropagation();
      var fid = fav.getAttribute('data-fav');
      var on = S.Favs.toggle(fav.getAttribute('data-as') || kind, fid);
      document.querySelectorAll('[data-fav="' + CSS.escape(fid) + '"]').forEach(function (f) { f.classList.toggle('on', on); });
      S.toast(on ? 'Saved' : 'Removed from saved');
      if (state.saved) apply(true);
      return;
    }
    // A name (cast, director, creator): everything this shelf has with that person, nothing else filtered.
    var who = t.closest('[data-who]');
    if (who) {
      e.preventDefault();
      var person = who.getAttribute('data-who'), sortWas = state.sort;
      state = defaults();
      state.sort = sortWas;
      state.who = person;
      qEl.value = ''; qEl.parentNode.classList.remove('has-value');
      if (detailDlg.open) detailDlg.close();
      loadCast().catch(function () {}).then(function () { apply(); });
      return;
    }
    var chip = t.closest('[data-chip]');
    if (chip) {
      e.preventDefault();
      var g = chip.getAttribute('data-chip');
      if (!g) clearKinds();
      else if (chip.closest('#detailBody')) { clearKinds(); state.genres = [g]; detailDlg.close(); }
      else if (chip.closest('.pill')) unpick('genres', g);
      else tapped('genres', g);
      apply(true);
      return;
    }
    var tag = t.closest('[data-tag]');
    if (tag) {
      e.preventDefault();
      var v = tag.getAttribute('data-tag');
      if (tag.closest('#detailBody')) { clearKinds(); state.tags = [v]; detailDlg.close(); }
      // (In the trailer feed a theme is the playing title's own, so it is only picked there or not.)
      else if (tag.closest('.pill') || (tag.closest('.reel-tags') && pickOf('tags', v) === 'true')) unpick('tags', v);
      else tapped('tags', v);
      apply(true);
      return;
    }
    var ty = t.closest('[data-type]');
    if (ty) {
      Object.assign(state, ofType(ty.getAttribute('data-type')));
      apply();
      return;
    }
    if (t.closest('[data-open="genres"]')) { openGenres(); return; }
    var mt = t.closest('[data-match]');
    if (mt) { state.match = mt.getAttribute('data-match'); apply(true); layoutPicker(); return; }
    if (t.closest('#genreClear')) { clearKinds(); apply(true); layoutPicker(); return; }
    var ex = t.closest('[data-expand]');
    if (ex) { expanded[ex.getAttribute('data-expand')] = true; layoutPicker(); return; }
    var ct = t.closest('[data-country]');
    if (ct) { tapped('country', ct.getAttribute('data-country')); apply(true); return; }
    var vt = t.closest('[data-votes]');
    if (vt) {
      var vv = Number(vt.getAttribute('data-votes')) || null;
      state.votes = state.votes === vv ? null : vv;
      apply(true);
      return;
    }
    var ag = t.closest('[data-age]');
    if (ag) { tapped('age', ag.getAttribute('data-age')); apply(true); return; }
    var aw = t.closest('[data-award]');
    if (aw) { tapped('award', aw.getAttribute('data-award')); apply(true); return; }
    if (t.closest('[data-more-countries]')) { allCountries = true; openFilters(); return; }
    if (t.closest('#filtersBtn')) { openFilters(); return; }
    if (t.closest('[data-trailers]') && TRAILERS && loaded) { e.preventDefault(); openReels(null, true); return; }
    if (t.closest('#trailerBtn') && current) {
      var tid = current.id;
      detailDlg.close();
      if (window.ShelfReels && window.ShelfReels.isOpen()) window.ShelfReels.open({ start: tid });
      else openReels(tid, true);
      return;
    }
    if (t.closest('[data-close]')) { t.closest('dialog').close(); return; }
    var dec = t.closest('[data-dec]');
    if (dec) {
      // Those that are on, with this one added or taken away.
      var pressed = DECADES[dec.getAttribute('data-dec')];
      setYears(state, DECADES.filter(function (d) { return d === pressed ? !decadeOn(d) : decadeOn(d); }));
      renderDecades();
      renderYears();
      apply(true);
      return;
    }
    var sg = t.closest('[data-seg]');
    if (sg) {
      var key = sg.getAttribute('data-seg'), val = sg.getAttribute('data-val');
      if (key === 'show') { state.saved = val === 'saved'; state.hidden = val === 'hidden'; }
      else if (key === 'done') state.done = val;
      else { var wasOn = pickOf(key, val); state[key] = !val || wasOn === 'mixed' ? '' : wasOn === 'true' ? '-' + val : val; }
      // (Anime: the other type's, which no title can have as well.)
      if (isPick(state.status)) {
        if (key === 'status') { if (isPick(state.len)) state.len = ''; if (isPick(state.rel)) state.rel = ''; }
        else if ((key === 'len' || key === 'rel') && isPick(state[key])) state.status = '';
      }
      filtersDlg.querySelectorAll('[data-seg]').forEach(function (c) { press(c, c.getAttribute('data-seg'), c.getAttribute('data-val')); });
      apply(true);
      return;
    }
    var drop = t.closest('[data-drop]');
    if (drop) {
      var d = drop.getAttribute('data-drop');
      if (d === 'years') setYears(state, state.spans.filter(function (y, i) { return String(i) !== drop.getAttribute('data-val'); }));
      else if (d === 'min') state.min = null;
      else if (d === 'votes') state.votes = null;
      else if (d === 'q') { state.q = ''; qEl.value = ''; qEl.parentNode.classList.remove('has-value'); }
      else if (d === 'saved') state.saved = false;
      else if (d === 'hidden') state.hidden = false;
      else if (NOT[d]) unpick(d, drop.getAttribute('data-val'));
      else state[d] = '';
      apply(true);
      return;
    }
    if (t.closest('[data-reset]')) {
      var was = state;
      state = defaults(); state.sort = was.sort; state.type = was.type;
      qEl.value = ''; qEl.parentNode.classList.remove('has-value');
      if (filtersDlg.open) openFilters();
      apply(true);
      return;
    }
    if (t.closest('#surprise')) {
      // A surprise is a suggestion too: never a hidden or finished title, unless those are what is listed.
      var pool = results.filter(function (x) {
        return (!TRAILERS || state.hidden || !S.Hidden.has(typeOf(x), x.id)) && (state.done === 'yes' || !S.Done.has(typeOf(x), x.id));
      });
      if (pool.length) open(pool[Math.floor(Math.random() * Math.min(pool.length, 400))].id);
      return;
    }
    if (t.closest('#doneBtn') && current) { setDone(current.id, !S.Done.has(typeOf(current), current.id)); return; }
    if (t.closest('[data-import]')) { pickImport(); return; }
    if (t.closest('#hideBtn') && current) {
      var hid = current.id, hide = !S.Hidden.has(typeOf(current), hid);
      setHidden(hid, hide);
      if (hide) S.toast('Hidden from trailers and suggestions', { host: detailDlg, action: ['Undo', function () { setHidden(hid, false); }] });
      else S.toast('Back in trailers and suggestions', { host: detailDlg });
      return;
    }
    if (t.closest('#saveBtn') && current) {
      var now = S.Favs.toggle(typeOf(current), current.id);
      var sb = $('#saveBtn');
      sb.setAttribute('aria-pressed', String(now));
      sb.innerHTML = icon('heart', 'sm') + (now ? 'Saved' : 'Save');
      var cardFav = grid.querySelector('[data-fav="' + CSS.escape(current.id) + '"]');
      if (cardFav) cardFav.classList.toggle('on', now);
      return;
    }
    if (t.closest('#shareBtn') && current) {
      var url = location.origin + location.pathname + '#' + encodeURIComponent(current.id);
      (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { S.toast('Link copied'); }, function () { prompt('Copy this link', url); });
      return;
    }
    var card = t.closest('.card[data-id]');
    if (card && !card.matches('a')) {
      e.preventDefault();
      // Pressed before the list is in: its details open as soon as it is (openFromHash).
      if (!loaded) history.replaceState(null, '', location.pathname + location.search + '#' + encodeURIComponent(card.getAttribute('data-id')));
      else open(card.getAttribute('data-id'));
    }
  });

  detailDlg.addEventListener('close', function () {
    current = null;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  });
  [detailDlg, genresDlg, filtersDlg].forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
  });
  document.addEventListener('keydown', function (e) {
    if (!detailDlg.open || !current) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var i = results.indexOf(current);
    if (i < 0) return;
    var next = results[i + (e.key === 'ArrowRight' ? 1 : -1)];
    if (next) open(next.id);
  });
  window.addEventListener('hashchange', openFromHash);

  var io = new IntersectionObserver(function (es) {
    if (es[0].isIntersecting && shown < results.length) renderMore();
  }, { rootMargin: '1200px 0px' });
  io.observe($('#sentinel'));

  /* ----------------------------------------------------------- trailer reels */
  var reelsJs = null, reelsPushed = false;
  function loadReels() {
    if (!reelsJs) reelsJs = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = 'assets/reels.js?v=' + (($('meta[name="shelf-build"]') || {}).content || '');
      sc.onload = resolve;
      sc.onerror = function () { reelsJs = null; reject(); };
      document.head.appendChild(sc);
    });
    return reelsJs;
  }
  /* push: add a history entry, so Back (or a phone's back gesture) closes the feed
     rather than leaving the page. Opened from the address, there is none to add. */
  function openReels(startId, push) {
    if (!TRAILERS || !loaded) return;
    state.view = 'trailers';
    if (push) { history.pushState({ reels: 1 }, '', location.pathname + location.search + location.hash); reelsPushed = true; }
    writeURL();
    Promise.all([loadReels(), loadTrailers()]).then(function () { window.ShelfReels.open({ start: startId }); }, function () { S.toast('Could not load trailers'); });
  }
  function closeReels() {
    state.view = '';
    if (reelsPushed) { reelsPushed = false; history.back(); } else writeURL();
  }
  window.addEventListener('popstate', function () {
    if (new URLSearchParams(location.search).get('view') === 'trailers') return;
    if (window.ShelfReels && window.ShelfReels.isOpen()) { reelsPushed = false; window.ShelfReels.close(true); }
    state.view = '';
    // Genres or filters changed inside the feed carry over to the grid, and a feed opened
    // from a title's details goes back to those details.
    if (loaded) { writeURL(); apply(true); openFromHash(); }
  });

  window.ShelfCatalog = {
    open: open, kind: kind, more: more,
    results: function () { return results; },
    byId: function (id) { return byId[id]; },
    avgTop: function () { return avgTop; },
    state: function () { return state; },
    filterCount: filterCount,
    kindCount: kindCount,
    sorters: SORTERS, sorts: CONFIG.sorts,
    setOrder: function (v) { state.rsort = v; writeURL(); if (window.ShelfReels) window.ShelfReels.refresh(); },
    openFilters: openFilters,
    closeReels: closeReels,
    setHidden: setHidden,
    importFile: importFile,
  };
  if (TRAILERS) {
    document.addEventListener('shelf:trailers', function () {
      loadReels().catch(function () {});
      if (loaded) loadTrailers().catch(function () {});
    });
    if (state.view === 'trailers') S.warmTrailers();
  }
  load();
})();
