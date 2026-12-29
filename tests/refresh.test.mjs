/* Unit tests for the refresh pipeline's matching and cleaning rules. No
   network: these are the pure functions that decide what gets written. */
import fs from 'node:fs';
import { slugify, broadGenres, articleMatches, classifyGame, bookGenre, shapeGrid, setCoverFiles, isVideoExtra, mergeCredits, firstOfRel, plainTitle, sameGame, oneEntryEach, onePerPage, rtPage, tidy, mangaKinds, volume, laterVolumes, bookYear, lendPosters, authorName, foldDubs, fanScores } from '../scripts/refresh/merge.mjs';
import { parseMalList, parseMalPage, pickAnime, pickManga, fitManga, sameAuthor, entry, key, doubles, popularAnime, FIXED as FANS } from '../scripts/refresh/fans.mjs';
import { MANGA, mangaTitle, seriesKey, shelfTitle, mangaFound, mangaToRead, listManga } from '../scripts/refresh/manga.mjs';
import { wanted, asOne, questions, likeAuthor, fitting, titleFor, firstVolume, likedManga } from '../scripts/refresh/manga-lookup.mjs';
import { parseList } from '../scripts/refresh/goodreads-lists.mjs';
import { episodeTitle, castNames, character, animeFilm } from '../scripts/refresh/imdb.mjs';
import { loadAnime, isAnime, fromJapan, FIXED } from '../scripts/refresh/anime.mjs';
import { tmdbFaces, facesFor } from '../scripts/refresh/castphotos.mjs';
import { tmdbPoster } from '../scripts/refresh/posters.mjs';
import { releaseInfo, releaseDue, service, primaryDay, VERSION } from '../scripts/refresh/releases.mjs';
import { usRating, ageIn, malAge, certsOf, ageRating } from '../scripts/refresh/ages.mjs';
import { publishedOn } from '../scripts/refresh/books.mjs';
import { reviewSummary, tagsOf, listed } from '../scripts/refresh/steam.mjs';
import { screenTags, screenBroad, screenCountries, gameTags, bookGenres, bookTags, mangaWords, mangaWordsOfBook, inMangaWords, clientTaxonomy } from '../scripts/refresh/taxonomy.mjs';
import { fold } from '../scripts/refresh/lib.mjs';
import { assess } from '../scripts/refresh/health.mjs';
import { pickTrailer, pickTrailers, kinoPick, kinoRanked, tmdbPick, tmdbRanked } from '../scripts/refresh/trailers.mjs';
import { slugRT, audienceOf, scoreOf, misread, upToDate, guessRT, aboutOf, ratedOf, isRT, searched, RULE } from '../scripts/refresh/rottentomatoes.mjs';
import { userOf, matchScreen, isOwn, ownPages, notOwn, slugMC, movedTo, nextPage, metascore } from '../scripts/refresh/metacritic.mjs';
import { coverStem } from '../scripts/refresh/covers.mjs';
import { steamTrailers, steamDate, steamDay } from '../scripts/refresh/gametrailers.mjs';
import { category } from '../scripts/refresh/awards.mjs';
import { likeness, pickPage } from '../scripts/refresh/game-links.mjs';
import { coverOf } from '../scripts/refresh/metacritic.mjs';
import { gameArt } from '../scripts/refresh/merge.mjs';

let pass = 0, fail = 0;
function ok(label, cond, detail) {
  if (cond) { pass += 1; return; }
  fail += 1;
  console.log(`  FAIL  ${label}${detail !== undefined ? `  (${JSON.stringify(detail)})` : ''}`);
}

console.log('titles');
ok('fold drops accents, punctuation and a leading article', fold('The Café: Amélie & Co.') === 'cafe amelie and co');
ok('slugify makes stable ids', slugify("Assassin's Creed® II") === 'assassins-creed-ii', slugify("Assassin's Creed® II"));

console.log('screen themes');
const getOut = ['2017 horror films', '2010s satirical films', 'American body horror films', 'Films about racism in the United States',
  'Films about cults', 'Films directed by Jordan Peele', 'Blumhouse Productions films'];
const tags = screenTags(getOut, ['horror film']);
ok('subgenres and themes come from categories', ['Satire', 'Body Horror', 'Race & Racism', 'Cults'].every((x) => tags.includes(x)), tags);
ok('a studio is not a theme', !screenTags(['Ghost House Pictures films'], []).includes('Ghosts'));
ok('the Great Depression is not mental health', !screenTags(['Great Depression films'], []).includes('Mental Health'));
ok('Dragon Ball is not about dragons', !screenTags(['Dragon Ball films'], []).includes('Dragons'));
ok('a city name is not a religion', !screenTags(['Films set in Islamabad'], []).includes('Religion'));
const nations = screenCountries(['2017 films', 'American satirical films', 'British horror films', '2010s French-language films']);
ok('countries come from nationality prefixes', nations.includes('United States') && nations.includes('United Kingdom'), nations);
ok('a language is not a country', !nations.includes('France'), nations);
ok('broad genres fill a single-genre title', JSON.stringify(screenBroad(['2005 action films', 'American crime films', '2005 films'])) === '["Action","Crime"]');

console.log('game and book tags');
const gt = gameTags(['Souls-like', 'Action', 'Open World', 'Singleplayer', 'Great Soundtrack']);
ok('Steam tags worth filtering by are kept', gt.includes('Souls-like') && gt.includes('Open World'), gt);
ok('generic Steam tags are dropped', !gt.includes('Singleplayer') && !gt.includes('Great Soundtrack'), gt);
const shelves = ['Fantasy', 'Classics', 'Fiction', 'Adventure', 'Young Adult', 'Audiobook', 'High Fantasy'];
ok('Goodreads shelves give genres', JSON.stringify(bookGenres(shelves, ['Horror'])) === '["Fantasy","Classics","Young Adult"]', bookGenres(shelves, ['Horror']));
ok('no shelves keeps the fallback genre', JSON.stringify(bookGenres(null, ['Horror'])) === '["Horror"]');
ok('shelves give subgenre tags', bookTags(shelves, []).includes('Epic Fantasy'), bookTags(shelves, []));
const tax = clientTaxonomy();
ok('every shelf has a picker taxonomy', ['movies', 'shows', 'games', 'books', 'manga'].every((k) => tax[k].length > 5));
const seen = new Set(), dupes = [];
for (const [, list] of tax.movies) for (const x of list) { if (seen.has(x)) dupes.push(x); seen.add(x); }
ok('no theme sits in two groups', !dupes.length, dupes);
const themes = tax.manga.flatMap((g) => g[1]);
ok('nor one of a manga', new Set(themes).size === themes.length, themes.filter((x, i) => themes.indexOf(x) !== i));
const onePiece = mangaWords({ g: ['Comedy', 'Action', 'Mahou Shoujo', 'Unheard Of'], t: ['Pirates', 'Male Protagonist', 'Shounen', "Boys' Love", 'Robots', 'Artificial Intelligence'] });
ok("a manga's genres and themes are AniList's in the site's words, who it is for first", JSON.stringify(onePiece) === `{"genres":["Action","Comedy","Magical Girl"],"tags":["Shounen","Pirates","Boys' Love","LGBTQ","AI & Robots"]}`, onePiece);
const shelved = mangaWordsOfBook(['Manga & Comics', 'Graphic Novels', 'Science Fiction', 'Romance'], ['Teen', 'Humor & Satire', 'Vampires', 'Food Writing']);
ok("and Goodreads' for one it does not have", JSON.stringify(shelved) === '{"genres":["Sci-Fi","Romance","Comedy"],"tags":["Vampires","Food"]}', shelved);
ok('said again, they stay as they are', JSON.stringify(mangaWordsOfBook(onePiece.genres, onePiece.tags)) === JSON.stringify(onePiece) && inMangaWords(onePiece.genres, onePiece.tags) && !inMangaWords(['Horror'], ['Teen']) && !inMangaWords(['Young Adult']) && !inMangaWords([]));

console.log('genres');
const g = broadGenres(['superhero film', 'action film', 'crime film', 'drama television series', 'science fiction film']);
ok('broad genres map to IMDb names', ['Action', 'Crime', 'Drama', 'Sci-Fi'].every((x) => g.includes(x)), g);
ok('no duplicates', new Set(g).size === g.length, g);

console.log('game art');
ok('exact article title matches', articleMatches('Lone Echo', 'Lone Echo'));
ok('disambiguator is ignored', articleMatches('Overwatch (2016 video game)', 'Overwatch'));
ok('an edition suffix is allowed', articleMatches('Sniper Elite V2', 'Sniper Elite V2 Remastered'));
ok('a numbered sequel is not the original', !articleMatches('Mass Effect (video game)', 'Mass Effect 3'));
ok('a different game is rejected', !articleMatches('Monster Hunter', 'Card Hunter'));
ok('a list article is rejected', !articleMatches('List of Yu-Gi-Oh! video games', 'Yu-Gi-Oh! Legacy of the Duelist'));

console.log('game genres');
ok('first prominent tag decides', classifyGame(['Roguelike', 'Action', 'Indie']) === 'Roguelike');
ok('horror outranks survival when it comes first', classifyGame(['Survival Horror', 'Survival']) === 'Horror');
ok('unknown tags give nothing', classifyGame(['Singleplayer', 'Great Soundtrack']) === null);

console.log('book genres');
ok('subjects overrule an off-topic list', bookGenre('Travel & Food', ['Fantasy fiction', 'Magic', 'Wizards', 'Juvenile fiction']) === 'Fantasy');
ok('a supported list genre stands', bookGenre('Romance', ['Love stories', 'Fiction, romance, contemporary']) === 'Romance');
ok('no subjects keeps the list genre', bookGenre('Horror', []) === 'Horror');

console.log('trailers');
const wd = { tt1: { c: [['aaaaaaaaaaa', '', ''], ['bbbbbbbbbbb', 'trailer', 'English']], at: 1 }, tt2: { c: [['ccccccccccc', '', '']], at: 1 }, tt3: { c: [], at: 1 } };
const check = { aaaaaaaaaaa: { ok: true, title: 'The Godfather' }, bbbbbbbbbbb: { ok: true, title: 'Clip' }, ccccccccccc: { ok: true, title: 'Casablanca' }, ddddddddddd: { ok: false } };
ok('a marked Wikidata trailer is chosen', pickTrailer('tt1', { wd, check }) === 'bbbbbbbbbbb');
ok('an unmarked id (the paid film listing) is not a trailer', pickTrailer('tt2', { wd, check }) === null);
ok('a title no source has seen is undecided', pickTrailer('tt9', { wd, check }) === undefined);
ok('a title the sources know has none', pickTrailer('tt3', { wd, check }) === null);
ok('an official trailer wins over Wikidata', pickTrailer('tt1', { wd, check, kino: { tt1: { yt: 'eeeeeeeeeee' } } }) === 'eeeeeeeeeee');
ok('a video YouTube refused is skipped', pickTrailer('tt1', { wd, check, kino: { tt1: { yt: 'ddddddddddd' } } }) === 'bbbbbbbbbbb');
ok('KinoCheck: its own trailer pick', kinoPick({ trailer: { youtube_video_id: 'gaZ-S1aFB24', categories: ['Trailer'] }, videos: [] }) === 'gaZ-S1aFB24');
ok('KinoCheck: a teaser when there is no trailer', kinoPick({ trailer: null, videos: [{ youtube_video_id: 'aaaaaaaaaaa', categories: ['Clip'] }, { youtube_video_id: 'bbbbbbbbbbb', categories: ['Teaser'] }] }) === 'bbbbbbbbbbb');
ok('KinoCheck: nothing for a clip', kinoPick({ trailer: null, videos: [{ youtube_video_id: 'aaaaaaaaaaa', categories: ['Clip'] }] }) === null);
ok('KinoCheck: nothing for an error', kinoPick({ error: 'Error', message: 'movie not found' }) === null);
ok('TMDB: the official trailer', tmdbPick({ results: [{ site: 'YouTube', key: 'aaaaaaaaaaa', type: 'Teaser', official: true }, { site: 'YouTube', key: 'bbbbbbbbbbb', type: 'Trailer', official: true }, { site: 'Vimeo', key: 'x', type: 'Trailer' }] }) === 'bbbbbbbbbbb');
ok('TMDB: nothing but featurettes', tmdbPick({ results: [{ site: 'YouTube', key: 'aaaaaaaaaaa', type: 'Featurette', official: true }] }) === null);
ok('TMDB: the others kept in order', JSON.stringify(tmdbRanked({ results: [
  { site: 'YouTube', key: 'teaser00000', type: 'Teaser', official: true, published_at: '2020' },
  { site: 'YouTube', key: 'trailer1old', type: 'Trailer', official: true, published_at: '2019' },
  { site: 'YouTube', key: 'trailer2new', type: 'Trailer', official: true, published_at: '2021' },
  { site: 'YouTube', key: 'fanmade0000', type: 'Trailer', official: false, published_at: '2022' },
  { site: 'YouTube', key: 'clip0000000', type: 'Clip', official: true },
] })) === JSON.stringify(['trailer2new', 'trailer1old', 'fanmade0000', 'teaser00000']));
ok('KinoCheck: its pick, then the rest', JSON.stringify(kinoRanked({ trailer: { youtube_video_id: 'aaaaaaaaaaa', categories: ['Trailer'] }, videos: [{ youtube_video_id: 'bbbbbbbbbbb', categories: ['Teaser'] }, { youtube_video_id: 'aaaaaaaaaaa', categories: ['Trailer'] }, { youtube_video_id: 'ccccccccccc', categories: ['Trailer'] }] })) === JSON.stringify(['aaaaaaaaaaa', 'ccccccccccc', 'bbbbbbbbbbb']));
{
  const tmdb = { tt5: { yt: 'main0000000', alt: ['studio20000', 'studio30000'] } };
  const kino = { tt5: { yt: 'kino0000000' } };
  const check = { main0000000: { ok: true, by: 'Studio' }, studio20000: { ok: true, by: 'Studio' }, kino0000000: { ok: true, by: 'KinoCheck' } };
  ok('backups: a trailer and two more', JSON.stringify(pickTrailers('tt5', { tmdb, kino, check })) === JSON.stringify(['main0000000', 'kino0000000', 'studio20000']));
  ok('backups: another channel comes first', pickTrailers('tt5', { tmdb, kino, check })[1] === 'kino0000000');
  ok('backups: a dead trailer hands over to the next', pickTrailers('tt5', { tmdb, kino, check: { ...check, main0000000: { ok: false } } })[0] === 'studio20000');
  ok('backups: none known yet is undecided', pickTrailers('tt6', { tmdb, kino, check }) === undefined);
  ok('backups: the trailer alone is the first of them', pickTrailer('tt5', { tmdb, kino, check }) === 'main0000000');
}

console.log('rotten tomatoes addresses');
ok('a title becomes RT\'s address', slugRT('The Dark Knight') === 'the_dark_knight');
ok('apostrophes go, accents fold', slugRT("Schindler's List") === 'schindlers_list' && slugRT('Amélie') === 'amelie', [slugRT("Schindler's List"), slugRT('Amélie')]);
ok('punctuation becomes one underscore', slugRT('Spider-Man: No Way Home') === 'spider_man_no_way_home', slugRT('Spider-Man: No Way Home'));
ok('commas inside numbers go', slugRT('10,000 BC') === '10000_bc', slugRT('10,000 BC'));

console.log('audience scores');
const card = (a, hide = false) => ({ audienceScore: a, hideAudienceScore: hide });
ok('RT audience: score and the band it comes from', JSON.stringify(audienceOf(card({ score: '79', bandedRatingCount: '25,000+ Ratings' }))) === '{"aud":79,"audN":25000}');
ok('RT audience: verified ratings count the same way', audienceOf(card({ score: '85', bandedRatingCount: '5,000+ Verified Ratings' })).audN === 5000);
ok('RT audience: too few ratings is no score', audienceOf(card({ score: '90', bandedRatingCount: 'Fewer than 50 Ratings' })).aud === null);
ok('RT audience: a hidden score is no score', audienceOf(card({ score: '90', bandedRatingCount: '250+ Ratings' }, true)).aud === null);
// November 2026: RT's scorecard dropped "score" and gives only "scorePercent".
ok('RT: the score from scorePercent, "94%"', scoreOf({ scorePercent: '94%', reviewCount: 337 }) === 94 && scoreOf({ score: '79' }) === 79);
ok('RT: no score when the page gives none', scoreOf({ scorePercent: '' }) === null && scoreOf({}) === null && scoreOf(null) === null);
ok('RT audience: the new format, score and band', JSON.stringify(audienceOf(card({ scorePercent: '94%', bandedRatingCount: '250,000+ Ratings' }))) === '{"aud":94,"audN":250000}');
const nov9 = Date.parse('2026-11-09T13:00:00Z');
ok('RT: a page read without a score in the break is read again', misread({ score: null, n: 337, aud: null, at: nov9 }));
ok('RT: but not one read before it, by the fixed parser, or missing or another film\'s', !misread({ score: null, n: 3, at: Date.parse('2026-10-20') }) && !misread({ score: null, n: 3, at: nov9, p: 2 }) && !misread({ missing: true, at: nov9 }) && !misread({ score: null, mismatch: true, at: nov9 }) && !misread({ score: 94, at: nov9 }) && !misread(undefined));
{
  const at = Date.parse('2026-11-14T12:00:00Z'), days = (n) => at - n * 864e5;
  const read = (n) => ({ src: 'm/x', at: days(n), score: 96, n: 226, aud: 95, p: 2 });
  ok('RT: a recent title is read again after six days, the rest after a month',
    !upToDate(read(6.5), { rt: 'm/x', recent: true }, at) && upToDate(read(5.5), { rt: 'm/x', recent: true }, at)
    && upToDate(read(20), { rt: 'm/x' }, at) && !upToDate(read(31), { rt: 'm/x' }, at));
  const { aud, ...beforeAudience } = read(1);
  ok('RT: read again at a new address, without the audience score, or misread in the break',
    !upToDate(read(1), { rt: 'm/y' }, at) && !upToDate(beforeAudience, { rt: 'm/x' }, at)
    && !upToDate({ src: 'm/x', at: days(5), score: null, n: 337, aud: null }, { rt: 'm/x' }, at) && !upToDate(undefined, { rt: 'm/x' }, at));
  ok('RT: a page an older rule took for another title\'s is read again, one today\'s rule did is not',
    !upToDate({ ...read(1), score: null, mismatch: true }, { rt: 'm/x' }, at) && upToDate({ ...read(1), score: null, mismatch: RULE }, { rt: 'm/x' }, at));
}
{
  const at = Date.parse('2026-12-23T12:00:00Z'), days = (n) => at - n * 864e5;
  ok('RT: a search stands three months, a recent title\'s six days', searched({ none: true, rule: RULE, at: days(80) }, {}, at) && !searched({ none: true, rule: RULE, at: days(91) }, {}, at) && !searched({ none: true, rule: RULE, at: days(7) }, { recent: true }, at) && !searched(undefined, {}, at));
  ok('RT: a score an older rule took is judged again, a search it gave up on is not', !searched({ score: 80, rule: 2, at }, {}, at) && !searched({ score: null, aud: 90, rule: 2, at }, {}, at) && searched({ score: 80, rule: RULE, at }, {}, at) && searched({ none: true, rule: 2, at }, {}, at) && !searched({ none: true, at }, {}, at));
}
ok('RT addresses: a film\'s, then its words run together, then the next year\'s', guessRT({ kind: 'movies', title: 'Troll Hunter', year: 2010 }).join() === 'm/troll_hunter_2010,m/troll_hunter,m/trollhunter,m/troll_hunter_2011');
ok('RT addresses: a series\', without "The" too', guessRT({ kind: 'shows', title: 'The Night Of', year: 2016 }).join() === 'tv/the_night_of_2016,tv/the_night_of,tv/night_of,tv/the_night_of_2017' && guessRT({ kind: 'shows', title: '\u4e09\u4f53', year: 2023 }).length === 0);
ok('RT addresses: the underscore a last sign leaves, and the original name', guessRT({ kind: 'shows', title: '3%', year: 2016 }).includes('tv/3_') && guessRT({ kind: 'shows', title: 'Bordertown', original: 'Sorjonen', year: 2016 }).join() === 'tv/bordertown_2016,tv/bordertown,tv/bordertown_2017,tv/sorjonen_2016,tv/sorjonen,tv/sorjonen_2017');
{
  const about = aboutOf('<title>x</title><script type="application/ld+json">{"@type":"BreadcrumbList"}</script><script type="application/ld+json">{"@type":"TVSeries","actor":[{"name":"James Nesbitt &amp; Co"}],"director":{"name":"Ana Lily"},"producer":[{"name":"Joe Oh"}],"dateCreated":"2008-02-07","genre":["Drama"]}</script>');
  ok('RT: who made a title and its first day, from the page', JSON.stringify(about) === '{"cast":["James Nesbitt & Co"],"crew":["Ana Lily","Joe Oh"],"day":"2008-02-07","genres":["Drama"]}', about);
  ok('RT: its age rating', ratedOf('<script type="application/ld+json">{"@type":"Movie","contentRating":"R"}</script>') === 'R' && ratedOf('<script type="application/ld+json">{"@type":"Movie"}</script>') === null);
  ok('RT: a page without them says nothing', JSON.stringify(aboutOf('<title>x</title>')) === '{"cast":[],"crew":[],"day":null,"genres":[]}');

  // The page's side and ours. All real: name and year alone gave four series another one's scores in December 2026.
  const page = (title, day, cast, crew = [], genres = []) => ({ title, year: day ? Number(day.slice(0, 4)) : null, score: 80, about: { cast, crew, day, genres } });
  const show = (title, day, who, more = {}) => ({ kind: 'shows', title, year: Number(day.slice(0, 4)), day, who, genres: [], ...more });
  const film = (...a) => ({ ...show(...a), kind: 'movies' });
  ok('RT: someone in both casts makes it the title\'s, whatever RT calls it', isRT(page('CSI: New York', '2005-01-10', ['Gary Sinise', 'Melina Kanakaredes', 'Hill Harper']), show('CSI: NY', '2004-09-22', ['Gary Sinise', 'Eddie Cahill', 'Hill Harper'])) === true);
  ok('RT: a namesake with another cast is not it (India\'s Candy and Hulu\'s)', isRT(page('Candy', '2022-05-09', ['Jessica Biel', 'Timothy Simons', 'Melanie Lynskey']), show('Candy', '2021-09-08', ['Ronit Roy', 'Richa Chadha', 'Manu Rishi Chadha'])) === false);
  ok('RT: nor one of the same year (the two Heartlands of 2007)', isRT(page('Heartland', '2007-06-18', ['Treat Williams', 'Kari Matchett', 'Rockmond Dunbar']), show('Heartland', '2007-10-14', ['Amber Marshall', 'Michelle Morgan', 'Shaun Johnston'])) === false);
  ok('RT: nor a film of a like name eight days apart (Maharaj, Maharaja)', isRT(page('Maharaja (2024)', '2024-06-13', ['Vijay Sethupathi', 'Anurag Kashyap', 'Abhirami']), film('Maharaj', '2024-06-21', ['Junaid Khan', 'Jaideep Ahlawat', 'Shalini Pandey'])) === false);
  ok('RT: nor a cartoon that shares only its name (Bordertown)', isRT(page('Bordertown', '2016-01-03', [], ['Seth MacFarlane', 'Mark Hentemann'], ['Comedy', 'Animation']), show('Bordertown', '2016-10-16', ['Ville Virtanen'], { genres: ['Crime'] })) === null);
  ok('RT: the same month is enough where RT names no cast (One Piece)', isRT(page('One Piece', '1999-10-20', [], ['Kônosuke Uda']), show('One Piece', '1999-10-20', ['Mayumi Tanaka', 'Eiichiro Oda', 'Kazuya Nakai'])) === true);
  ok('RT: same name and month but other people can\'t be told (Medici\'s casts, two Wars of the Worlds)', isRT(page('The War of the Worlds', '2019-10-06', ['Eleanor Tomlinson', 'Rafe Spall', 'Robert Carlyle']), show('War of the Worlds', '2019-10-28', ['Gabriel Byrne', 'Elizabeth McGovern', 'Daisy Edgar-Jones'])) === null);
  ok('RT: a remake by the same director is not it (HIT, 2020 and 2022)', isRT(page('Hit: The First Case', null, ['Rajkummar Rao', 'Sanya Malhotra', 'Milind Gunaji'], ['Sailesh Kolanu']), film('HIT', '2020-02-27', ['Vishwak Sen', 'Ruhani Sharma', 'Murli Sharma', 'Sailesh Kolanu'])) === null);
  ok('RT: but one person is enough where the page names no cast', isRT(page('Tales from Earthsea', '2007-10-01', [], ['Goro Miyazaki']), film('Tales from Earthsea', '2006-07-29', ['Junichi Okada', 'Aoi Teshima', 'Bunta Sugawara', 'Gorō Miyazaki'])) === true);
  const books = ['Dylan Moran', 'Bill Bailey', 'Tamsin Greig'];
  ok('RT: years apart (a late US premiere), it takes three people', isRT(page('Black Books', '2003-10-04', books), show('Black Books', '2000-09-29', books)) === true && isRT(page('Black Books', '2003-10-04', books), show('Black Books', '2000-09-29', books.slice(1))) === null);
  ok('RT: a film\'s date may be a re-release\'s, a series\' that far off is a revival\'s', isRT(page('Pride & Prejudice', '2025-04-20', books), film('Pride & Prejudice', '2005-09-16', books)) === true && isRT(page('Saved by the Bell', '2020-11-25', books), show('Saved by the Bell', '1989-08-20', books)) === null);
  ok('RT: nicknames, accents and birth years don\'t hide a person', isRT(page('Helluva Boss', '2019-11-25', [], ['Vivienne "VivziePop" Medrano']), show('Helluva Boss', '2020-10-31', ['Vivienne Medrano'], { year: 2019 })) === true && isRT(page('X', null, ['Penelope Cruz']), film('X', '2010-01-01', ['Penélope Cruz (1974)'])) === true);
  const cartoon = { genres: ['Animation'] }, kids = ['Kids & Family', 'Animation'];
  ok('RT: a cartoon that lists nobody goes by its name and year', isRT(page('Invader ZIM', '2000-04-15', [], [], kids), show('Invader ZIM', '2001-03-30', ['Andy Berman'], cartoon)) === true && isRT(page('ThunderCats (1985)', null, [], [], kids), show('Thundercats', '1985-01-23', ['Larry Kenney'], cartoon)) === true);
  ok('RT: but not an undated one, a remake years later, or anything else', isRT(page('Thundercats', null, [], [], kids), show('Thundercats', '1985-01-23', [], cartoon)) === null && isRT(page('Thundercats', '2011-07-29', [], [], kids), show('Thundercats', '1985-01-23', [], cartoon)) === null && isRT(page('Smoke', '2018-01-01', [], [], ['Drama']), show('Smoke', '2018-10-10', [])) === null);
  ok('RT: no page is nobody\'s', !isRT({ missing: true }, show('X', '2010-01-01', [])) && !isRT(null, show('X', '2010-01-01', [])));

  const empty = { score: null, aud: null, path: 'm/shiver_2026' }, full = { score: 45, aud: 23, path: 'm/thrash' };
  ok('RT: a linked page without a score gives way to one found with one, and only then', rtPage(empty, full) === full && rtPage(full, empty) === full && rtPage({ ...full, path: 'm/a' }, full).path === 'm/a' && rtPage(empty, { ...empty, path: 'm/b' }) === empty && rtPage(empty, { none: true }) === empty);
  ok('RT: nor does a missing page or another title\'s count', rtPage({ missing: true }, full) === full && rtPage({ ...full, mismatch: 2 }, undefined) === null && rtPage(undefined, { none: true }) === null);

  const row = (title, year, by, votes, rtPath, alt) => ({ title, year, by, votes, rtPath, alt, rt: 80, rtN: 9, rta: 70, rtaN: 50 });
  const rows = [
    row('HIT', 2020, 'Sailesh Kolanu', 11174, 'm/hit_the_first_case'), row('Hit: The First Case', 2022, 'Sailesh Kolanu', 9000, 'm/hit_the_first_case'),
    row('Mulholland Drive', 2001, 'David Lynch', 439111, 'm/mulholland_dr', 'Mulholland Dr.'), row('Mulholland Dr.', 1999, 'David Lynch', 11433, 'm/mulholland_dr'),
    row('Maharaj', 2024, 'Siddharth P Malhotra', 99999, 'm/maharaja_2024'), row('Maharaja', 2024, 'Nithilan Saminathan', 88441, 'm/maharaja_2024'),
    row('Dragon Ball Z', 1996, 'Daisuke Nishio', 183738, 'tv/dragon_ball_z'), row('Dragon Ball Z', 1989, 'Daisuke Nishio', 106738, 'tv/dragon_ball_z'),
    row('Heat', 1995, 'Michael Mann', 700000, 'm/heat_1995'), row('No Page', 2000, 'X', 5, null),
  ];
  onePerPage(rows);
  ok('RT: a page two titles point to stays with the one it names, then the better known', rows.filter((r) => r.rtPath).map((r) => r.title + r.year).join() === 'Hit: The First Case2022,Mulholland Drive2001,Maharaja2024,Dragon Ball Z1996,Dragon Ball Z1989,Heat1995', rows.map((r) => r.title + ' ' + r.rtPath));
  ok('RT: and the other goes without its scores', [rows[0].rt, rows[0].rtN, rows[0].rta, rows[0].rtaN].every((v) => v === null) && rows[1].rt === 80);
}
{
  // Real: the series and its original are two entries on IMDb, and RT's page is of both.
  const both = [{ id: 'tt0249327', title: 'Yu-Gi-Oh!', year: 2000, votes: 26617, by: 'A', rta: 84, rtPath: 'tv/yu_gi_oh_duel_monsters' }, { id: 'tt0247902', title: 'Yu-Gi-Oh! Duel Monsters', alt: 'Yu-Gi-Oh!', year: 2000, votes: 4629, by: 'B', rta: 84, rtPath: 'tv/yu_gi_oh_duel_monsters' }];
  onePerPage(both);
  ok('RT: a title listed twice, once under its original name, keeps its page on both', both.every((r) => r.rta === 84), both);
}
ok('RT audience: none at all', audienceOf(card({ score: '' })).aud === null && audienceOf(null).aud === null);
{
  // All real: whose page a Metacritic address is, by the IMDb id the page gives.
  const page = (imdb, title, day, cast, crew = []) => ({ imdb, title, year: day ? Number(day.slice(0, 4)) : null, about: { cast, crew, day, genres: [] } });
  const film = (id, title, day, who) => ({ id, kind: 'movies', title, year: Number(day.slice(0, 4)), day, who, genres: [] });
  const chaos = film('tt0402910', 'Chaos', '2005-12-15', ['Jason Statham', 'Ryan Phillippe', 'Wesley Snipes']);
  ok('Metacritic: our IMDb id makes the page ours, whatever its name', isOwn(page('tt0402910', 'Something Else', null, []), chaos));
  ok('Metacritic: another id is another film, of the same name and year too (Chaos)', !isOwn(page('tt0405977', 'Chaos', '2005-08-12', ['Kevin Gage', 'Sage Stallone', 'Kelly K.C. Quann'], ['David DeFalco']), chaos));
  ok('Metacritic: another id for the same title (IMDb has it twice) is still ours (Hostage)', isOwn(page('tt31806048', 'Hostage', '2025-08-21', ['Suranne Jones', 'Julie Delpy', 'Corey Mylchreest']), { ...film('tt31407004', 'Hostage', '2025-08-21', ['Suranne Jones', 'Julie Delpy', 'Ashley Thomas']), kind: 'shows' }));
  const bsg = page('tt0407362', 'Battlestar Galactica (2003)', '2004-10-18', ['Edward James Olmos', 'Mary McDonnell', 'Jamie Bamber']), mini = { ...film('tt0314979', 'Battlestar Galactica', '2003-12-08', ['Edward James Olmos', 'Mary McDonnell', 'Jamie Bamber']), kind: 'shows' };
  ok('Metacritic: unless that other id is a title we list too (Battlestar Galactica, miniseries and series)', isOwn(bsg, mini) === true && isOwn(bsg, mini, new Set(['tt0314979', 'tt0407362'])) === false);
  ok('Metacritic: but not a sequel\'s with the same people (Occupation)', !isOwn(page('tt6774786', 'Occupation', '2018-07-20', ['Dan Ewing', 'Temuera Morrison', 'Rhiannon Fish'], ['Luke Sparke']), film('tt8615822', 'Occupation: Rainfall', '2020-10-01', ['Dan Ewing', 'Temuera Morrison', 'Daniel Gillies', 'Luke Sparke'])));
  const apart = isOwn(page(null, 'Chaos', '2005-08-12', ['Kevin Gage', 'Sage Stallone', 'Kelly K.C. Quann']), chaos), apocalypse = film('tt0078788', 'Apocalypse Now', '1979-05-19', ['Martin Sheen', 'Marlon Brando', 'Robert Duvall']);
  ok('Metacritic: a page without an id is another film\'s by its cast or its name (Apocalypse Now Redux), and by its name alone it does not tell', apart === false && isOwn(page(null, 'Apocalypse Now Redux', '2001-08-03', []), apocalypse) === false && isOwn(page(null, 'Apocalypse Now', null, []), apocalypse) === null);

  const at = (own, imdb = null, more = {}) => ({ own, imdb, at: 1e12, ...more });
  const list = [{ mcId: 1, slug: 'blame', title: 'Blame', year: 2017, score: 54, n: 10, imdb: null }, { mcId: 2, slug: 'heat', title: 'Heat', year: 1995, score: 76, n: 22, imdb: null }, { mcId: 3, slug: 'heartland', title: 'Heartland', year: 2007, score: 42, n: 14, imdb: null }];
  const ours = [{ id: 'tt6574146', title: 'Blame!', year: 2017 }, { id: 'tt0113277', title: 'Heat', year: 1995 }, { id: 'tt1094229', title: 'Heartland', year: 2007 }], wd = { tt1094229: { mc: 'movie/heartland' } };
  const owners = { tt6574146: { blame: at(false) }, tt0113277: { heat: at(true) }, tt1094229: { heartland: at(false) } };
  const before = matchScreen(ours, list, wd, 'movie'), after = matchScreen(ours, list, wd, 'movie', owners);
  ok('Metacritic: a page known to be another title\'s is no match, by name or by Wikidata', before.size === 3 && [...after.keys()].join() === 'tt0113277' && after.get('tt0113277').how === 'own', [...after.keys()]);
  // My Bloody Valentine: the remake's page, linked to the 1981 film, goes to the remake by its own id.
  const valentine = [{ mcId: 4, slug: 'my-bloody-valentine', title: 'My Bloody Valentine', year: 2009, score: 51, n: 11, imdb: 'tt0082782' }];
  const both = [{ id: 'tt0082782', title: 'My Bloody Valentine', year: 1981 }, { id: 'tt1179891', title: 'My Bloody Valentine', year: 2009 }];
  const found = matchScreen(both, valentine, {}, 'movie', { tt0082782: { 'my-bloody-valentine': at(false, 'tt1179891') } });
  ok('Metacritic: a score goes to the title its page\'s id names', matchScreen(both, valentine, {}, 'movie').get('tt0082782')?.how === 'imdb' && !found.has('tt0082782') && found.get('tt1179891')?.score === 51 && found.get('tt1179891').how === 'imdb');
  const two = [{ mcId: 5, slug: 'the-catch', title: 'The Catch', year: 2015, score: 60, n: 5, imdb: null }, { mcId: 6, slug: 'the-catch-2016', title: 'The Catch', year: 2016, score: 59, n: 28, imdb: null }], abc = [{ id: 'tt4396862', title: 'The Catch', year: 2016 }];
  ok('Metacritic: of two of a name, the nearer in year, then the other if it was not ours (series too)', matchScreen(abc, two, {}, 'tv').get('tt4396862').slug === 'the-catch-2016' && matchScreen(abc, two, {}, 'tv', { tt4396862: { 'the-catch-2016': at(false) } }).get('tt4396862').slug === 'the-catch' && matchScreen(abc, two, {}, 'tv').get('tt4396862').how === 'title');
  const late = [{ mcId: 7, slug: 'my-life-as-a-dog', title: 'My Life as a Dog', year: 1987, score: 82, n: 15, imdb: null }, { mcId: 8, slug: 'le-cercle-rouge-1970', title: 'Le Cercle Rouge (1970)', year: 2003, score: 92, n: 19, imdb: null }, { mcId: 9, slug: 'stolen', title: 'Stolen', year: 2010, score: 34, n: 12, imdb: null }];
  const old = [{ id: 'tt0089606', title: 'My Life as a Dog', original: 'Mitt liv som hund', year: 1985 }, { id: 'tt0065531', title: 'The Red Circle', original: 'Le cercle rouge', year: 1970 }, { id: 'tt1656186', title: 'Stolen', year: 2012 }, { id: 'tt1183911', title: 'Stolen', year: 2009 }];
  const wide = matchScreen(old, late, {}, 'movie');
  ok('Metacritic: an old or foreign film by its US release, or its original name; never past a nearer namesake', wide.get('tt0089606')?.slug === 'my-life-as-a-dog' && wide.get('tt0065531')?.slug === 'le-cercle-rouge-1970' && wide.get('tt1183911')?.slug === 'stolen' && !wide.has('tt1656186') && [...wide.values()].every((m) => m.how === 'title'));
  // Hostage: its page carries IMDb's other id for the same series, and stays its own.
  ok('Metacritic: a page found to be the title\'s stays so, whatever its id', matchScreen([{ id: 'tt31407004', title: 'Hostage', year: 2025 }], [{ mcId: 10, slug: 'hostage-2025', title: 'Hostage', year: 2025, score: 65, n: 25, imdb: 'tt31806048' }], {}, 'tv', { tt31407004: { 'hostage-2025': at(true, 'tt31806048') } }).get('tt31407004')?.how === 'own');
  ok('Metacritic: known for that address only', notOwn(owners, 'tt6574146', 'blame') && !notOwn(owners, 'tt6574146', 'blame-2017') && !notOwn({}, 'tt6574146', 'blame') && !notOwn(owners, 'tt6574146', null) && !notOwn({ x: { y: at(null) } }, 'x', 'y') && ownPages(owners, 'tt0113277')[0].slug === 'heat' && !ownPages(owners, 'tt6574146').length && !ownPages({}, 'x').length);

  ok('Metacritic: its address for a name', ['The Informant!', 'Red, White & Royal Blue', 'Star Wars: Episode IV - A New Hope', 'Nip/Tuck', 'Don\'t Trust the B---- in Apartment 23', 'Amélie', '千と千尋の神隠し'].map(slugMC).join() === 'the-informant!,red-white-royal-blue,star-wars-episode-iv---a-new-hope,niptuck,dont-trust-the-b-----in-apartment-23,amelie,');
  const moved = (...slugs) => ({ status: 301, errors: [{ code: 301, context: { status: 301, availableOn: slugs.map(([slug, edition]) => ({ slug, edition })) } }] });
  ok('Metacritic: where a renamed page is now', movedTo(moved(['dark-phoenix', 'us'])) === 'dark-phoenix' && movedTo(moved(['a-uk/pc', 'uk'], ['a/pc', 'us'])) === 'a' && [{ status: 404, errors: [{ code: 404 }] }, moved(), { data: { item: {} } }, null].every((x) => movedTo(x) === null));
  // Home (2009), the documentary: the list and then Wikidata have other films' pages, and it has none by name.
  const home = { id: 'tt1014762', title: 'Home', year: 2009, listed: 'home', linked: [undefined, 'home-2015'] }, asks = [], known = {};
  for (let s; (s = nextPage(home, known, 1e12)) && asks.length < 9;) { asks.push(s); (known.tt1014762 ||= {})[s] = at(/^home(-2015)?$/.test(s) ? false : null, null, { score: null, n: null }); }
  ok('Metacritic: the next address where one is another title\'s or no page, and all of them stay known', asks.join() === 'home,home-2015,home-2009' && notOwn(known, 'tt1014762', 'home') && notOwn(known, 'tt1014762', 'home-2015'), asks);
  const day = 864e5, derry = { id: 'tt7120662', title: 'Derry Girls', year: 2018, linked: [] }, girls = (more) => ({ tt7120662: { 'derry-girls': at(true, 'tt7120662', more) } }), read = girls({ score: 87, n: 5 });
  ok('Metacritic: a page once found is asked no more, but one the list leaves out is read again in time', nextPage(derry, read, 1e12 + 300 * day) === null && nextPage(derry, read, 1e12 + 366 * day) === 'derry-girls' && nextPage({ ...derry, recent: true }, read, 1e12 + 31 * day) === 'derry-girls' && nextPage({ ...derry, listed: 'derry-girls' }, read, 1e12 + 999 * day) === null);
  ok('Metacritic: and at once if its score was never read', nextPage(derry, girls({}), 1e12) === 'derry-girls' && nextPage({ ...derry, listed: 'derry-girls' }, girls({}), 1e12) === null);

  const shown = (...a) => { const r = metascore(...a); return `${r.mc}/${r.mcN} ${r.mcSlug}`; }, m = (how, slug = 'x') => ({ score: 70, n: 20, slug, how });
  ok('Metacritic: the list\'s score for its own page, or that of the page the list leaves out', shown('tt7120662', m('own'), read) === '70/20 x' && shown('tt7120662', undefined, read) === '87/5 derry-girls' && shown('tt7120662', m('wikidata'), read) === '87/5 derry-girls');
  ok('Metacritic: Wikidata\'s page until one is known to be its own, and never a name alone', shown('a', m('wikidata'), {}) === '70/20 x' && shown('a', m('title'), {}) === 'null/null null' && shown('a', m('wikidata'), { a: { y: at(true, 'a', { score: null, n: 2 }) } }) === 'null/null null');
  const was = { mc: 61, mcN: 9, mcSlug: 'y' };
  ok('Metacritic: the last score stands until its page is read, is gone or another\'s, or if it never had one', shown('a', undefined, {}, was) === '61/9 y' && shown('a', undefined, { a: { y: at(true, 'a') } }, was) === '61/9 y' && [{ a: { y: at(true, 'a', { score: null, n: 2 }) } }, { a: { y: at(false) } }, { a: { y: at(null, null, { score: null, n: null }) } }, { a: { z: at(true, 'a', { score: null, n: 2 }) } }].every((o) => shown('a', undefined, o, was) === 'null/null null') && shown('tt0247382', undefined, {}, { mc: 75 }) === 'null/null null');
}
ok('Metacritic users: score and count', JSON.stringify(userOf({ data: { item: { score: 7.1, reviewCount: 2061 } } })) === '{"score":7.1,"n":2061}');
ok('Metacritic users: its 0 for fewer than four ratings is no score (Detectorists)', userOf({ data: { item: { score: 0, reviewCount: 3 } } }).score === null && userOf({ data: { item: { score: 1.6, reviewCount: 4 } } }).score === 1.6);
ok('Metacritic users: nobody has rated it', userOf({ data: { item: { score: 0, reviewCount: 0 } } }).score === null);
ok('Metacritic users: not enough to score yet', userOf({ data: { item: { score: null, reviewCount: 2 } } }).score === null);
ok('Metacritic users: no such page', userOf({ errors: [{ code: 404 }] }) === null);

console.log('game trailers');
{
  const base = 'https://video.akamai.steamstatic.com/store_trailers/10/';
  const mv = (id, name, highlight, path = id + '/abc/1/hls_264_master.m3u8?t=5') => ({ id, name, highlight, hls_h264: base + path });
  const j = { 10: { success: true, data: { movies: [mv(1, 'Gameplay', false), mv(2, 'Launch Trailer', true), mv(3, 'Trailer DE USK', true), mv(4, 'Story Trailer', true), mv(5, 'Old', true, '5/x/1/hls.m3u8'.replace('5/x', '5/x'))] } } };
  const t = steamTrailers(10, j);
  ok('Steam: highlighted first, in the order Steam gives', JSON.stringify(t.map((x) => x[0])) === JSON.stringify([2, 4, 5]));
  ok('Steam: a version made for another country is left out', !t.some((x) => x[0] === 3));
  ok('Steam: the stream path after the folder of the app', t[0][1] === '2/abc/1/hls_264_master.m3u8?t=5');
  ok('Steam: a game with no videos', steamTrailers(10, { 10: { success: true, data: [] } }).length === 0 && steamTrailers(10, null).length === 0);
}

console.log('awards');
ok('a category without its award name', category('Academy Award for Best Picture', 'Academy Awards') === 'Best Picture');
ok('game awards use a minus sign', category('The Game Awards − Best Art Direction', 'The Game Awards') === 'Best Art Direction');
ok('an award with no categories', category("Palme d'Or", "Palme d'Or") === '' && category('Booker Prize', 'Booker Prize') === '');
ok('a prize for a kind of book', category('Pulitzer Prize for Fiction', 'Pulitzer Prize') === 'Fiction');

console.log('steam list and tags');
const tagNames = new Map([[1, 'Metroidvania'], [2, 'Difficult'], [3, 'Indie']]);
ok('tags by name, most-voted first, unknown ones left out', JSON.stringify(tagsOf({ tags: [{ tagid: 3, weight: 5 }, { tagid: 9, weight: 99 }, { tagid: 1, weight: 40 }, { tagid: 2, weight: 12 }] }, tagNames)) === '["Metroidvania","Difficult","Indie"]');
ok('a game without tags has none', tagsOf({}, tagNames).length === 0 && tagsOf(null, tagNames).length === 0);
const app = (appid, n) => ({ appid, name: 'G' + appid, reviews: { summary_filtered: { review_count: n, percent_positive: 90 } } });
ok('the games with enough reviews', JSON.stringify(listed({ store_items: [app(1, 20000), app(2, 999), { appid: 3, name: 'New' }, app(0, 5000), app(4, 1000)] }, 1000)) === '[{"appId":1,"name":"G1","reviews":20000},{"appId":4,"name":"G4","reviews":1000}]' && listed(null, 1).length === 0);
ok('names without trademark signs', plainTitle('STAR WARS\u2122 Republic Commando\u2122') === 'STAR WARS Republic Commando' && plainTitle(' EA SPORTS FC\u2122 26') === 'EA SPORTS FC 26' && plainTitle('Call of Duty\u00ae 2') === 'Call of Duty 2' && plainTitle(undefined) === '');
ok('Steam\'s name for the id is the same game', [['Hades', 'Hades'], ['Helldivers 2', 'HELLDIVERS\u2122 2'], ['The Division 2', 'Tom Clancy\u2019s The Division\u00ae 2'], ['PlayerUnknown\'s Battlegrounds', 'PUBG: BATTLEGROUNDS'], ['Combat Master: Season 5', 'Combat Master: Season 6'], ['Hitman 3', 'HITMAN World of Assassination'], ['\u4e09\u56fd', 'War of the Three Kingdoms']].every(([a, b]) => sameGame(a, b)));
ok('or another one', [['Bulletstorm', 'Hades'], ['Need for Speed: Most Wanted (2012)', 'Deus Ex: Human Revolution - Director\'s Cut'], ['Prototype 2', 'Resident Evil Revelations'], ['Hitman 2', 'Portal 2'], ['PGA Tour 2K23', 'World of Epicia Demo']].every(([a, b]) => !sameGame(a, b)));
const twins = oneEntryEach([{ id: 'grid-2019', title: 'GRID (2019)', steamId: 7, steam: 69, blurb: 'Racing.' }, { id: 'grid', title: 'GRID', steamId: 7, steam: 69, mc: 74 }, { id: 'nioh', title: 'Nioh', steamId: 8, mc: 88 }, { id: 'nioh-ce', title: 'Nioh: Complete Edition', steamId: 8, mc: 84 }, { id: 'x', title: 'The Talos-adjacent Recursed', steamId: 9 }, { id: 'y', title: 'Recursed', steamId: 9 }, { id: 'z', title: 'No Steam' }], { 9: 'Recursed' });
ok('a game listed twice is one entry, with what only its twin had; editions with a page each stay', twins.map((r) => r.id).join() === 'grid,nioh,nioh-ce,y,z' && twins[0].blurb === 'Racing.', twins);
ok('a genre from the first tag that has one, however far down', classifyGame(['Choices Matter', 'Story Rich', 'Superhero', 'Singleplayer', 'Comedy', 'Nudity', 'Interactive Fiction']) === 'Adventure' && classifyGame(['Difficult', 'Metroidvania', 'Platformer']) === 'Metroidvania' && classifyGame(['Indie']) === null);

console.log('book covers');
ok('a kept cover is named for its Open Library id', coverStem({ cover: 12836879, gr: '1' }) === '12836879');
ok('no Open Library cover: the Goodreads one, by Goodreads id', coverStem({ gr: '1237398' }, { 1237398: { img: 'https://example.org/c.jpg' } }) === 'g1237398');
ok('a Goodreads cover it shows already stays, whatever Open Library has later', coverStem({ cover: 12599141, gr: '7', cv: 'g7' }, { 7: { img: 'https://example.org/c.jpg' } }) === 'g7' && coverStem({ cover: 12836879, gr: '7', cv: '12836879' }, { 7: { img: 'https://example.org/c.jpg' } }) === '12836879');
ok('Open Library has nothing usable: the Goodreads one, if there is one', coverStem({ cover: 5, gr: '7' }, { 7: { img: 'https://example.org/c.jpg' } }, { 5: 1 }) === 'g7' && coverStem({ cover: 5, gr: '7' }, {}, { 5: 1 }) === '5');
ok('no cover anywhere: nothing to keep', coverStem({ gr: '5' }, { 5: { none: true } }) === null && coverStem({}) === null);

console.log('source health');
const now = Date.now(), old = now - 9e9;
const fake = (caches) => (name, dflt) => caches[name] ?? dflt;
const entries = (n, hits, at = now) => Object.fromEntries([...Array(n)].map((_, i) => [i, i < hits ? { score: 80, aud: 70, at } : { none: true, at }]));
const run = (steps, caches, snap, notes, traffic) => assess({ since: now - 1000, steps: steps.map((name) => (typeof name === 'string' ? { name, seconds: 1 } : name)), snap, notes, traffic, load: fake(caches) });
ok('a source answering as usual is fine', run(['rt'], { rt: entries(100, 88) }).ok);
ok('a quiet week with nothing due is fine', run(['steam'], { 'steam-tags': entries(100, 90, old) }).ok);
ok('a site failing most requests is a problem', /rottentomatoes/.test(run(['rt'], { rt: {} }, {}, [], { 'www.rottentomatoes.com': { ok: 3, failed: 120 } }).problems.join()));
ok('a few failed requests are not', run(['rt'], { rt: entries(100, 88) }, {}, [], { 'www.rottentomatoes.com': { ok: 900, failed: 12 } }).ok);
ok('a sharp drop in answers is a problem', /Rotten Tomatoes/.test(run(['rt'], { rt: entries(100, 30) }).problems.join()));
ok('RT pages with too few critics to score are not a problem, those with enough are', run(['rt'], { rt: Object.fromEntries([...Array(90)].map((_, i) => [i, { score: null, aud: null, n: i % 5, at: now }])) }).ok
  && !run(['rt'], { rt: Object.fromEntries([...Array(90)].map((_, i) => [i, { score: null, aud: null, n: 30, at: now }])) }).ok);
const users = (n, e) => run(['mcusers'], { 'mc-user': Object.fromEntries([...Array(n)].map((_, i) => [i, { none: true, ...e(i), at: now }])) }).ok;
ok('Metacritic pages with under four ratings are not a problem; ones that had a score, have the ratings, or are gone are', users(90, (i) => ({ n: i % 4 }))
  && !users(90, () => ({ n: 0, had: true })) && !users(90, () => ({ n: 30 })) && !users(90, () => ({ n: null })));
ok('titles Wikidata knows are answers with or without an article, unknown ones are not', run(['wikidata'], { wikidata: Object.fromEntries([...Array(90)].map((_, i) => [i, { genres: ['anime'], creators: [], at: now }])) }).ok
  && !run(['wikidata'], { wikidata: Object.fromEntries([...Array(90)].map((_, i) => [i, { none: true, genres: [], creators: [], at: now }])) }).ok);
ok('a small sample is not judged', run(['rt'], { rt: entries(10, 1) }).ok);
ok('Metacritic games answering a fifth of the time is normal', run(['gamesmc'], { 'mc-games': entries(60, 12) }).ok);
ok('a source whose step did not run is not judged', run(['rt'], { rt: entries(100, 88), 'steam-reviews': {} }).rows.every((r) => /Rotten Tomatoes/.test(r.label)));
ok('RT pages that stop giving the audience score are a problem', /audience/.test(run(['rt'], { rt: Object.fromEntries(Object.entries(entries(100, 88)).map(([k, e]) => [k, { ...e, aud: null }])) }).problems.join()));
ok('a failed step is a problem', /rt: failed/.test(run([{ name: 'rt', seconds: 1, error: 'timeout' }], { rt: entries(100, 88) }).problems.join()));
ok('a crawl that shrank is a problem', /shrank/.test(run(['metacritic'], { 'mc-movies': new Array(5000), 'mc-tv': new Array(3300) }, { 'mc-movies': 17000, 'mc-tv': 3300 }).problems.join()));
ok('notes from the run are problems', !run(['rt'], { rt: entries(100, 88) }, {}, ['books: would have shrunk']).ok);
const reasked = Object.fromEntries([...Array(60)].map((_, i) => [i, { none: true, again: 1, at: now }]));
ok('posters TMDB had none for last time either are not a problem, new ones without are',
  run(['posters'], { 'tmdb-posters': reasked }).ok && !run(['posters'], { 'tmdb-posters': { ...reasked, ...Object.fromEntries([...Array(50)].map((_, i) => ['n' + i, { none: true, at: now }])) } }).ok);
ok('episodes that came back empty are a problem', /IMDb episodes/.test(run(['episodes'], { 'imdb-episodes': {} }, { 'imdb-episodes': 2800 }).problems.join()));

console.log('episode grids');
ok('a numbered-only title is no title', ['Episode #1.3', 'Episode dated 4 May 2005', 'Episode 12', 'Ep. 4'].every((t) => episodeTitle(t) === ''));
ok('a real title is kept, trimmed', episodeTitle('  Ozymandias ') === 'Ozymandias' && episodeTitle('The Episode') === 'The Episode' && episodeTitle('Episode IX') === 'Episode IX');
const grid = (e, r, t) => ({ n: e.map((_, i) => i + 1), e, r, t: t || e.map((l) => l.map((x) => 'T' + x)) });
const plain = shapeGrid(grid([[1, 2, 3], [1, 2]], [[8, 8.5, 9], [7, null]]));
ok('seasons numbered 1, 2, 3 keep their order and need no numbers', plain && !plain.e && JSON.stringify(plain.r) === '[[8,8.5,9],[7,null]]' && plain.t[1][1] === 'T2', plain);
const holed = shapeGrid(grid([[1, 2, 4]], [[8, 8, 9]]));
ok('a missing episode leaves an empty cell in its place', holed && !holed.e && JSON.stringify(holed.r) === '[[8,8,null,9]]' && holed.t[0][2] === null, holed);
const late = shapeGrid(grid([[2, 3, 4]], [[8, 8, 9]]));
ok('a season starting at episode 2 keeps episode 1 empty', late && late.r[0].length === 4 && late.t[0][0] === null, late);
const on = shapeGrid(grid([[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]], [new Array(10).fill(8), new Array(10).fill(7)]));
ok('a season numbered on from the last keeps its numbers', on && on.e && on.e[0] === 0 && on.e[1][0] === 11 && on.r[1].length === 10, on);
ok('one rated episode makes no grid', shapeGrid(grid([[1, 2, 3]], [[8, null, null]])) === null);
ok('a season of hundreds (a daily show) makes no grid', shapeGrid(grid([Array.from({ length: 61 }, (_, i) => i + 1)], [new Array(61).fill(7)])) === null);
ok('no episodes, no grid', shapeGrid(null) === null && shapeGrid({ n: [], e: [], r: [], t: [] }) === null);

console.log('cast');
const people = new Map([['nm1', ['Chris Evans', '1981']], ['nm2', ['Chris Evans', '1966']], ['nm3', ['Scarlett Johansson', '1984']], ['nm4', ['Sam Smith', null]], ['nm5', ['Sam Smith', null]], ['nm6', null]]);
const named = castNames(new Map([['tt1', [['nm1', 'Steve Rogers'], ['nm3', null]]], ['tt2', [['nm2', 'Himself']]], ['tt3', [['nm4', 'A'], ['nm5', 'B'], ['nm6', 'C']]], ['tt4', [['nm6', 'D']]]]), people);
ok('names in billing order, with their parts', JSON.stringify(named.tt1) === '[["Chris Evans (1981)","Steve Rogers"],["Scarlett Johansson",null]]', JSON.stringify(named.tt1));
ok('two people with one name are told apart by birth year', named.tt2[0][0] === 'Chris Evans (1966)');
ok('without a birth year, by IMDb id', named.tt3.map((c) => c[0]).join() === 'Sam Smith (nm4),Sam Smith (nm5)', JSON.stringify(named.tt3));
ok('someone IMDb has no name for is left out, and a title with nobody has no cast', !('tt4' in named));
ok('a part from IMDb\'s characters cell', character('["Andy Dufresne"]') === 'Andy Dufresne' && character('\\N') === null && character('[]') === null && character('not json') === null);

console.log('cast photos');
const credits = { cast: [
  { name: 'Morgan Freeman', order: 1, profile_path: '/jPsLqiYGSofU4s6BjrxnefMfabb.jpg' },
  { name: 'Tim Robbins', order: 0, profile_path: '/djLVFETFTvPyVUdrd7aLVykobof.jpg' },
  { name: 'Bob Gunton', order: 2, profile_path: null },
  { name: 'Someone', order: 3, profile_path: 'https://evil.example/x.jpg' },
] };
const faces = tmdbFaces(credits);
ok('TMDB\'s cast in its billing order, only those with a photo', JSON.stringify(faces.map((f) => f[0])) === '["Tim Robbins","Morgan Freeman"]', JSON.stringify(faces));
ok('no credits, no faces', tmdbFaces(null).length === 0 && tmdbFaces({}).length === 0);
const matched = facesFor([['Tim Robbins', 'Andy Dufresne'], ['Morgan Freeman', "Ellis Boyd 'Red' Redding"], ['Bob Gunton', 'Warden Norton']], faces);
ok('each billed name gets its photo by name', matched[0][2] === '/djLVFETFTvPyVUdrd7aLVykobof.jpg' && matched[1][2] === '/jPsLqiYGSofU4s6BjrxnefMfabb.jpg' && matched[2][2] === null, JSON.stringify(matched));
ok('a name told apart by its year still finds the photo', facesFor([['Morgan Freeman (1937)', 'Red']], faces)[0][2] === '/jPsLqiYGSofU4s6BjrxnefMfabb.jpg');
ok('accents and case do not stop a match', facesFor([['TIM ROBBINS', null]], faces)[0][2] === '/djLVFETFTvPyVUdrd7aLVykobof.jpg');
const rowsC = [{ id: 'tt1' }, { id: 'tt2' }, { id: 'tt3' }];
const prevC = { tt2: [['Ann Lee', 'Nurse', '/old.jpg']] };
const mergedC = mergeCredits(rowsC, { tt1: [['Tim Robbins', 'Andy Dufresne']], tt2: [['Ann Lee', 'Nurse']] }, { tt1: { c: faces } }, prevC);
ok('a title TMDB was asked about gets its photos', mergedC.tt1[0][2] === '/djLVFETFTvPyVUdrd7aLVykobof.jpg');
ok('one TMDB was not asked about this run keeps the photos it had', mergedC.tt2[0][2] === '/old.jpg');
ok('a title with no cast has none', !('tt3' in mergedC));
ok('without IMDb\'s cast this run, the last cast stands', mergeCredits(rowsC, null, {}, prevC).tt2[0][0] === 'Ann Lee');

console.log('release dates');
const day = (d, type, note = '') => ({ certification: '', iso_639_1: '', note, release_date: d + 'T00:00:00.000Z', type });
const tm = (results, extra = {}) => ({ id: 1, ...extra, release_dates: { results } });
const full = releaseInfo(tm([
  { iso_3166_1: 'GB', release_dates: [day('2026-09-25', 3)] },
  { iso_3166_1: 'US', release_dates: [day('2026-08-30', 1, 'Venice'), day('2026-11-21', 4), day('2026-10-03', 3), day('2026-12-09', 5, 'Blu-ray, DVD')] },
]));
ok('the US dates: cinemas, digital, Blu-ray and DVD', JSON.stringify(full) === '{"c":"US","t":"2026-10-03","d":"2026-11-21","p":"2026-12-09"}', JSON.stringify(full));
const netflix = releaseInfo(tm([{ iso_3166_1: 'US', release_dates: [day('2026-10-17', 2, 'limited'), day('2026-11-07', 4, 'Netflix')] }]));
ok('a limited run, then Netflix', JSON.stringify(netflix) === '{"c":"US","t":"2026-10-17","tl":1,"d":"2026-11-07","dn":"Netflix"}', JSON.stringify(netflix));
const peacock = releaseInfo(tm([{ iso_3166_1: 'US', release_dates: [day('2026-10-03', 3), day('2026-11-21', 4, 'Premium VOD'), day('2027-02-06', 4, 'Peacock'), day('2027-03-01', 4, 'Peacock')] }]));
ok('streaming after digital: a date per service', JSON.stringify(peacock.s) === '[["Peacock","2027-02-06"]]' && !peacock.dn, JSON.stringify(peacock));
const indian = releaseInfo(tm([
  { iso_3166_1: 'US', release_dates: [day('2026-10-02', 3)] },
  { iso_3166_1: 'IN', release_dates: [day('2026-10-02', 3), day('2026-10-30', 4, 'Prime Video')] },
], { origin_country: ['IN'] }));
ok('home release only in its own country: that country\'s dates', JSON.stringify(indian) === '{"c":"IN","t":"2026-10-02","d":"2026-10-30","dn":"Prime Video"}', JSON.stringify(indian));
const cinemaOnly = releaseInfo(tm([{ iso_3166_1: 'FR', release_dates: [day('2026-10-08', 3)] }, { iso_3166_1: 'US', release_dates: [day('2026-10-24', 3)] }], { origin_country: ['FR'] }));
ok('in cinemas everywhere, nothing at home yet: the US', JSON.stringify(cinemaOnly) === '{"c":"US","t":"2026-10-24"}', JSON.stringify(cinemaOnly));
ok('only a premiere, or nothing, is no release', releaseInfo(tm([{ iso_3166_1: 'US', release_dates: [day('2026-05-20', 1, 'Cannes')] }])) === null && releaseInfo(null) === null && releaseInfo({}) === null);
ok('a date that is not one is ignored', releaseInfo(tm([{ iso_3166_1: 'US', release_dates: [{ type: 3, release_date: 'soon' }, day('2026-10-03', 3)] }])).t === '2026-10-03');
ok('services from TMDB\'s notes', service('HBO Max') === 'Max' && service('Paramount+ with Showtime') === 'Paramount+' && service('Disney Plus') === 'Disney+' && service('Amazon Prime Video') === 'Prime Video' && service('Apple TV+') === 'Apple TV+');
ok('a note that names no service is plain digital', service('IMAX') === null && service('Premium VOD') === null && service('Apple TV') === null && service('4K UHD') === null && service('') === null);
ok('HBO, the channel, is not streaming (Max is)', service('HBO') === null && service('Max') === 'Max');
const at = Date.parse('2026-10-30T12:00:00Z');
ok('never asked: due', releaseDue(undefined, at));
ok('a film in cinemas is asked again the next day', releaseDue({ rel: { c: 'US', t: '2026-10-03' }, at: at - 864e5, v: VERSION }, at) && !releaseDue({ rel: { c: 'US', t: '2026-10-03' }, at: at - 3600e3, v: VERSION }, at));
ok('one at home for months is asked monthly', !releaseDue({ rel: { c: 'US', t: '2026-03-06', d: '2026-04-21' }, at: at - 10 * 864e5, v: VERSION }, at) && releaseDue({ rel: { c: 'US', t: '2026-03-06', d: '2026-04-21' }, at: at - 31 * 864e5, v: VERSION }, at));
ok('dates worked out by an older version are asked again', releaseDue({ rel: { c: 'US', t: '2026-03-06', d: '2026-04-21' }, at: at - 3600e3 }, at));
ok('an older film or a series is asked once a year', !releaseDue({ rel: null, day: '1994-09-23', at: at - 200 * 864e5, v: VERSION }, at, false) && releaseDue({ rel: null, day: '1994-09-23', at: at - 370 * 864e5, v: VERSION }, at, false));

console.log('Steam reviews');
const item = { success: 1, appid: 1174180, reviews: { summary_filtered: { review_count: 859596, percent_positive: 92, review_score: 8, review_score_label: 'Very Positive' } } };
ok('the store\'s own score and count', JSON.stringify(reviewSummary(item)) === '{"score":92,"n":859596}', JSON.stringify(reviewSummary(item)));
ok('no reviews, no score', reviewSummary({ success: 1, appid: 1, reviews: { summary_filtered: { review_count: 0, percent_positive: 0 } } }).score === null && reviewSummary({ success: 1, appid: 1 }).score === null && reviewSummary(null).score === null);

console.log('release days');
{
  const cert = (label, day = '1999-03-31', type = 3) => ({ certification: label, release_date: day + 'T00:00:00.000Z', type });
  const film = { release_dates: { results: [{ iso_3166_1: 'US', release_dates: [cert('NR', '1999-03-24', 1), cert('X', '1969-05-25'), cert('R', '1994-02-18'), cert('')] },
    { iso_3166_1: 'GB', release_dates: [cert('18', '1970-01-01'), cert('15', '1998-01-01')] }, { iso_3166_1: 'JP', release_dates: [cert('')] }] } };
  ok('age ratings: one per country, the latest of a film rated twice, none where none is given', JSON.stringify(certsOf(film)) === '{"US":"R","GB":"15"}', certsOf(film));
  ok('age ratings: a series\'', JSON.stringify(certsOf({ content_ratings: { results: [{ iso_3166_1: 'US', rating: 'TV-MA' }, { iso_3166_1: 'DE', rating: '16' }, { iso_3166_1: 'BR', rating: 'NR' }] } })) === '{"US":"TV-MA","DE":"16"}' && JSON.stringify(certsOf(null)) === '{}');
  ok('age ratings: the US ones, however written', usRating(' pg-13') === 'PG-13' && usRating('TV-Y7-FV') === 'TV-Y7' && usRating('GP') === 'PG' && !usRating('Not Rated') && !usRating('Approved') && !usRating(null));
  ok('age ratings: a number says its age, wherever it stands', [['GB', '12A'], ['AU', 'MA 15+'], ['IT', 'VM14'], ['PT', 'M/16'], ['IN', 'UA 13+'], ['JP', 'PG12'], ['SG', 'R21'], ['KR', '19']].map((x) => ageIn(...x)).join() === '12+,15+,14+,16+,13+,12+,18+,18+');
  ok('age ratings: 0 or 3 is for everyone', ageIn('DE', '0') === 'All ages' && ageIn('PT', 'M/3') === 'All ages' && ageIn('DE', '6') === '6+');
  ok('age ratings: a word means what it does in its country', ageIn('IN', 'A') === '18+' && ageIn('NO', 'A') === 'All ages' && ageIn('IN', 'ua') === '12+' && ageIn('GB', 'PG') === 'PG' && ageIn('AU', 'M') === '15+');
  ok('age ratings: no rating, and one not known', ageIn('GB', 'NR') === null && ageIn('GB', '') === null && ageIn('XX', 'Q') === undefined);
  const odd = [], from = (x) => { const a = ageRating(x, (o) => odd.push(o)); return a && `${a.age} ${a.from}`; };
  ok('age ratings: the US one first, by TMDB, Metacritic and Rotten Tomatoes', from({ certs: { GB: '15', US: 'R' }, mc: 'PG-13' }) === 'R US' && from({ certs: { GB: '15' }, mc: 'PG-13', rt: 'R' }) === 'PG-13 mc' && from({ certs: { GB: '15' }, mc: 'Not Rated', rt: 'TV-14' }) === 'TV-14 rt');
  ok('age ratings: NC-17 gives way to any other US one, or an anime\'s on MyAnimeList', from({ certs: { US: 'NC-17' }, mc: 'R' }) === 'R mc' && from({ certs: { US: 'NC-17' }, mc: 'NC-17' }) === 'NC-17 US' && from({ certs: { US: 'R' }, mc: 'NC-17' }) === 'R US' && from({ certs: { US: 'NC-17' }, mal: 'R - 17+ (violence & profanity)' }) === '17+ mal');
  ok('age ratings: else Britain\'s, then the middle of the others\', and France\'s only alone', from({ certs: { FR: 'TP', IN: 'A', GB: '15' } }) === '15+ GB' && from({ certs: { BR: 'L', DE: '12', AU: 'M', FR: 'TP' } }) === '12+ DE' && from({ certs: { BR: 'L', DE: '16' } }) === '16+ DE' && from({ certs: { FR: 'TP' } }) === 'All ages FR');
  ok('age ratings: MyAnimeList\'s for an anime no country has rated', from({ certs: { JP: 'G' }, mal: 'R - 17+' }) === 'All ages JP' && from({ certs: {}, mal: 'PG-13 - Teens 13 or older' }) === '13+ mal' && ['G - All Ages', 'PG - Children', 'R+ - Mild Nudity', 'Rx - Hentai', 'None', null].map(malAge).join() === 'All ages,PG,17+,18+,,');
  ok('age ratings: one that is not known is passed over, and said', from({ certs: { GB: 'QQ', DE: '16' } }) === '16+ DE' && odd.join() === 'GB QQ' && from({ certs: {} }) === null && from({}) === null, odd);
}
ok('a film\'s day is TMDB\'s release date, a series\' its first air date', primaryDay({ release_date: '1994-09-23' }, 'movies') === '1994-09-23' && primaryDay({ first_air_date: '2008-01-20', release_date: '1999-01-01' }, 'shows') === '2008-01-20');
ok('no date, or not a date, is no day', primaryDay({ release_date: '' }, 'movies') === null && primaryDay(null, 'movies') === null && primaryDay({ release_date: '2026' }, 'movies') === null);
ok('the first of a film\'s release dates', firstOfRel({ c: 'US', t: '2026-07-17', d: '2026-11-17', p: '2026-11-17' }) === '2026-07-17' && firstOfRel({ c: 'US', d: '2026-07-03', dn: 'ZEE5' }) === '2026-07-03' && firstOfRel(null) === null);
ok('Steam\'s release dates, both ways round', steamDate('Dec 5, 2019') === '2019-12-05' && steamDate('5 Dec, 2019') === '2019-12-05' && steamDate('Sept 30, 2024') === '2024-09-30' && steamDate('November 14, 2023') === '2023-11-14');
ok('a Steam date not set yet is no day', steamDate('Coming soon') === null && steamDate('Q1 2027') === null && steamDate('2027') === null && steamDate('To be announced') === null && steamDate('') === null);
ok('the day in an appdetails answer', steamDay(1174180, { 1174180: { success: true, data: { release_date: { coming_soon: false, date: 'Dec 5, 2019' }, movies: [] } } }) === '2019-12-05' && steamDay(1, { 1: { success: false } }) === null && steamDay(1, null) === null);
ok('a book\'s first publication on its Goodreads page', publishedOn('<p data-testid="publicationInfo">First published June 1, 1965</p>') === '1965-06-01' && publishedOn('<p data-testid="publicationInfo">Published March 3, 2020 by Tor Books</p>') === '2020-03-03' && publishedOn('<p data-testid="publicationInfo">Expected publication May 5, 2027</p>') === '2027-05-05');
ok('a Goodreads page without a day is no day', publishedOn('<p data-testid="publicationInfo">First published 1965</p>') === null && publishedOn('<html></html>') === null && publishedOn(null) === null);

console.log('TMDB posters');
const found = { movie_results: [{ id: 1, poster_path: '/qJ2tW6WMUDux911r6m7haRef0WH.jpg' }], tv_results: [{ id: 2, poster_path: '/ggFHVNu6YYI5L9pCfOacjizRGt.jpg' }] };
ok('a film gets the film result\'s poster', tmdbPoster(found, 'movies') === '/qJ2tW6WMUDux911r6m7haRef0WH.jpg');
ok('a series gets the series result\'s poster', tmdbPoster(found, 'shows') === '/ggFHVNu6YYI5L9pCfOacjizRGt.jpg');
ok('no result, or no poster, is no poster', tmdbPoster({ movie_results: [] }, 'movies') === null && tmdbPoster({ movie_results: [{ poster_path: null }] }, 'movies') === null && tmdbPoster(null, 'movies') === null);
ok('a path that is not an image name is refused', tmdbPoster({ movie_results: [{ poster_path: '/../x.jpg' }] }, 'movies') === null && tmdbPoster({ movie_results: [{ poster_path: 'https://evil.example/x.jpg' }] }, 'movies') === null);

console.log('home-video extras');
ok('a video with no article and no critics is an extra, not a film', isVideoExtra('video', { title: 'Star Wars: Episode V - Deleted Scenes' }));
ok('a video with a Wikipedia article is a film (DC animated)', !isVideoExtra('video', { wiki: 'Batman: The Dark Knight Returns (film)' }));
ok('a video critics reviewed is a film', !isVideoExtra('video', { mc: 70 }) && !isVideoExtra('video', { rt: 88 }) && !isVideoExtra('video', { rtN: 3 }));
ok('a film is a film, article or not', !isVideoExtra('movie', {}) && !isVideoExtra('tvMovie', {}));

console.log('anime');
const animeList = loadAnime({ kind: ['tt1', 'tt2'], japan: ['tt3', 'tt4'], east: ['tt4', 'tt5', 'tt6'] });
const drawn = (id, kind = 'movies') => ({ id, kind, genres: ['Action', 'Animation'] });
ok('what the list has is anime', isAnime(drawn('tt1'), animeList) && isAnime(drawn('tt3', 'shows'), animeList));
ok('a live-action film is not, whatever the list or its categories say', !isAnime({ id: 'tt2', kind: 'movies', genres: ['Action'] }, animeList) && !isAnime({ id: 'tt9', kind: 'movies', genres: ['Action'] }, animeList, true));
ok('a Chinese or Korean series is, a film is not', isAnime(drawn('tt5', 'shows'), animeList) && !isAnime(drawn('tt6'), animeList));
ok('one made with Japan is, film or series', isAnime(drawn('tt4'), animeList));
ok('where each is from: only what is not Chinese or Korean is taken to be Japanese', animeList.get('tt1') === 'japan' && animeList.get('tt4') === 'japan' && animeList.get('tt5') === 'series' && loadAnime({ kind: ['tt7'], east: ['tt7'] }).get('tt7') === 'east' && isAnime(drawn('tt7'), loadAnime({ kind: ['tt7'], east: ['tt7'] })));
ok('one the list lacks is not, even if its categories say so (Castlevania)', !isAnime(drawn('tt9'), animeList, true));
ok('no list yet: the categories decide', isAnime(drawn('tt9'), loadAnime({}), true) && !isAnime(drawn('tt1'), loadAnime({})));
const EXCEPT = [FIXED.japan, FIXED.elsewhere, FIXED.not];
const [added] = Object.keys(FIXED.japan), [abroad] = Object.keys(FIXED.elsewhere), [barred] = Object.keys(FIXED.not);
ok('the exceptions go before everything', isAnime({ id: added, kind: 'movies', genres: [] }, animeList) && isAnime(drawn(abroad), animeList) && !isAnime(drawn(barred), loadAnime({ kind: [barred] }), true));
ok('the exceptions are IMDb ids, each on one side, each saying what it is', EXCEPT.every((l) => Object.entries(l).every(([id, why]) => /^tt\d{7,}$/.test(id) && /\(\d{4}\)/.test(why))) && new Set(EXCEPT.flatMap(Object.keys)).size === EXCEPT.flatMap(Object.keys).length);
ok('a dub and its series: two IMDb ids, and no series is a dub itself', Object.entries(FIXED.dubs).every(([a, b]) => /^tt\d{7,}$/.test(a) && /^tt\d{7,}$/.test(b) && !FIXED.dubs[b]));
ok('Japan is named only for what is Japanese', fromJapan('tt1', animeList) && fromJapan(added, animeList) && !fromJapan('tt5', animeList) && !fromJapan(abroad, animeList) && !fromJapan('tt9', animeList));
ok('a special, or a short of 40 minutes, is a film', animeFilm('tvSpecial', NaN) && animeFilm('short', 41) && !animeFilm('short', 25) && !animeFilm('short', NaN) && !animeFilm('tvEpisode', 60));
const many = Array.from({ length: 30 }, (_, i) => ({ genres: [], tags: ['Anime', ...(i < 5 ? Array.from({ length: 14 }, (_, j) => 'T' + j) : [])] }));
tidy(many);
ok('Anime stays on a title with more tags than are kept', many[0].tags.length === 12 && many[0].tags.includes('Anime') && many[9].tags.join() === 'Anime', many[0].tags);
const mangaRows = Array.from({ length: 9 }, (_, i) => ({ genres: ['Manga & Comics'], tags: i < 3 ? ['Shounen', 'Zed', 'Magic'] : ['Shounen', 'Magic'] }));
tidy(mangaRows);
ok("a manga's themes stay in order", mangaRows[0].tags.join() === 'Shounen,Zed,Magic', mangaRows[0].tags);
const few = [{ tags: ['Anime', 'Rare'] }];
tidy(few);
ok('and however few titles have it', few[0].tags.join() === 'Anime', few[0].tags);

const later = [{ title: 'Tokyo Ghoul', img: 'a', votes: 9, tags: ['Anime'] }, { title: 'Tokyo Ghoul: Root A', votes: 5, tags: ['Anime'] }, { title: 'Black Butler', img: 'b', votes: 8, tags: ['Anime'] }, { title: 'Black Butler II', votes: 3, tags: ['Anime'] },
  { title: 'Bakemonogatari', img: 'c', votes: 7, tags: ['Anime'] }, { title: 'Nisemonogatari', votes: 2, tags: ['Anime'] }, { title: 'Shelter', votes: 1, tags: ['Anime'] }, { title: 'Black Butler Live', votes: 1, tags: [] }];
lendPosters(later);
ok("a later season with no poster shows its series', marked as lent", later.map((r) => (r.img || '-') + (r.lent || '')).join() === 'a,a1,b,b1,c,c1,-,-', later);

console.log('book volumes');
ok('the volume a title names', volume('Naruto, Vol. 11: Impassioned Efforts') === 11 && volume('Bleach, Volume 02') === 2 && volume('Chainsaw Man, Vol. 1 (Chainsaw Man, #1)') === 1 && volume('Solanin (Solanin, #1-2)') === 1);
const shelf = [{ title: 'Naruto, Vol. 11: Impassioned Efforts', author: 'Masashi Kishimoto' }, { title: 'Bleach, Volume 15', author: 'Tite Kubo' }, { title: 'Bleach, Vol. 1', author: 'Tite Kubo' }, { title: 'Saga, Volume 2', author: 'Brian K. Vaughan' }, { title: 'Saga', author: 'Someone Else' }];
const instead = (title, author) => laterVolumes({ title, author }, shelf).map((r) => r.title).join();
ok('a first volume takes the place of the later one a series was listed by', instead('Naruto, Vol. 1: Uzumaki Naruto', 'Masashi Kishimoto') === 'Naruto, Vol. 11: Impassioned Efforts' && instead('Saga Vol. 1', 'Brian K. Vaughan') === 'Saga, Volume 2');
ok('but not of an earlier entry, nor does a later volume take any place', instead('Bleach, Vol. 1: Strawberry', 'Tite Kubo') === '' && instead('Naruto, Vol. 2', 'Masashi Kishimoto') === '' && instead('One Piece, Vol. 1', 'Eiichiro Oda') === '');
ok('a book that names none', volume('The Way of Kings') === 0 && volume('Volga Blues') === 0 && volume('1984') === 0);

console.log('MyAnimeList and AniList');
const malRow = (id, title, info, score) => `<tr class="ranking-list"><td class="title"><a href="https://myanimelist.net/anime/${id}/X"><img alt="Anime"></a><div class="detail"><h3 class="fl-l"><a href="https://myanimelist.net/anime/${id}/X" id="#area">${title}</a></h3><div class="information di-ib mt4"> ${info}<br> 4,469,479 members </div></div></td><td class="score ac fs14"><div><span class="text on score-label score-8">${score}</span></div></td><td class="your-score"><span class="text score-label score-na">N/A</span></td></tr>`;
const malRows = parseMalList('<table>' + malRow(16498, 'Shingeki no Kyojin', 'TV (25 eps)<br> Apr 2013 - Sep 2013', '8.58') + malRow(5, 'Q&amp;A', 'Movie (1 eps)<br> -', 'N/A') + '</table>');
ok("a page of MyAnimeList's list", JSON.stringify(malRows) === JSON.stringify([{ id: 16498, t: 'Shingeki no Kyojin', f: 'TV', y: 2013, s: 8.58, n: 4469479 }, { id: 5, t: 'Q&A', f: 'Movie', y: null, s: null, n: 4469479 }]), malRows);
ok('an entry\'s own page', JSON.stringify(parseMalPage('<span itemprop="ratingValue" class="score-label score-7">7.21</span> <span class="dark_text">Members:</span>\n 12,034')) === '{"s":7.21,"n":12034}' && parseMalPage('<p>').s === null);
const E = (id, f, y, n, ...names) => ({ id, mal: id, f, y, s: 80, n, names, who: undefined });
const aot = [E(1, 'TV', 2013, 9e5, 'Attack on Titan'), E(2, 'TV', 2017, 95e4, 'Attack on Titan Season 2'), E(3, 'OVA', 2013, 1e6, 'Attack on Titan OVA')];
ok('a series goes by the season it began with, not a better known one or its extras', pickAnime({ kind: 'shows', title: 'Attack on Titan', year: 2013 }, aot).id === 1);
ok('IMDb dates a series by a special before it: the series all the same, linked or found', pickAnime({ kind: 'shows', title: 'Class', year: 2013 }, [E(11, 'TV', 2015, 9, 'Class')], [E(12, 'SPECIAL', 2013, 5, 'Class')]).id === 11 && pickAnime({ kind: 'shows', title: 'Class', year: 2013 }, [E(11, 'TV', 2015, 9, 'Class'), E(12, 'SPECIAL', 2013, 5, 'Class')]).id === 11);
ok('a film linked to its series only goes by the film found, or else by that series', pickAnime({ kind: 'movies', title: 'Moon: The Movie', year: 1995 }, [E(13, 'TV', 1995, 9, 'Moon')], [E(14, 'MOVIE', 1995, 5, 'Moon: The Movie')]).id === 14 && pickAnime({ kind: 'movies', title: 'Moon: The Movie', year: 1995 }, [E(13, 'TV', 1995, 9, 'Moon')]).id === 13);
ok('names as each site writes them', key("JoJo's Bizarre Adventure (TV)") === key('JoJo’s Bizarre Adventure') && key('Ranma ½ (2024)') === key('Ranma 1/2') && key('Shokugeki no Sôma') === key('Shokugeki no Souma') && key('Ôoku') === key('Ooku') && key('HUNTER×HUNTER') === key('Hunter x Hunter') && key('Nana') !== key('Nina') && key('進撃の巨人') === '進撃の巨人', [key("JoJo's Bizarre Adventure (TV)"), key('Ranma ½ (2024)')]);
ok('a film goes by the film', pickAnime({ kind: 'movies', title: 'Akira', year: 1988 }, [E(4, 'TV', 1988, 9e5, 'Akira'), E(5, 'MOVIE', 1988, 100, 'Akira')]).id === 5);
ok('found by name: its name and its year, or nothing', pickAnime({ kind: 'shows', title: 'Berserk', year: 2016 }, [], [E(6, 'TV', 1997, 9e5, 'Berserk'), E(7, 'TV', 2016, 100, 'Kenpuu Denki', 'Berserk')]).id === 7 && pickAnime({ kind: 'shows', title: 'Berserk', year: 2010 }, [], [E(6, 'TV', 1997, 9e5, 'Berserk')]) === null && pickAnime({ kind: 'shows', title: 'Berserk', year: 1997 }, [], [E(8, 'TV', 1997, 9, 'Something Else')]) === null);
ok('nor is a link to a series that followed it two years on', pickAnime({ kind: 'shows', title: 'Ball Brawlers', year: 2007 }, [E(15, 'TV', 2009, 9, 'New Ball')], [E(16, 'TV', 2007, 5, 'Ball Brawlers')]).id === 16);
ok('a link to a later season only is no use where the name finds the first', pickAnime({ kind: 'shows', title: 'Long One', year: 2000 }, [E(9, 'TV', 2008, 9e5, 'Long One 5')], [E(10, 'TV', 2000, 50, 'Long One')]).id === 10);
ok('authors: either order, long vowels, no namesakes', sameAuthor('Tite Kubo', ['Kubo Tite']) && sameAuthor('Tōru Fujisawa', ['Tooru Fujisawa']) && sameAuthor('Junji Ito', ['Junji Itou']) && sameAuthor('Atsushi Ohkubo', ['Atsushi Ookubo']) && sameAuthor('Clamp', ['CLAMP']) && sameAuthor('Suji Kim', ['Su-Ji Kim']) && sameAuthor('Kim Dong Hwa', ['Dong-Hwa Kim']) && sameAuthor("Shin'ichi Sakamoto", ['Shinichi Sakamoto']) && sameAuthor('S.I.U.', ['SIU']) && !sameAuthor('Shohei Ito', ['Junji Itou']) && !sameAuthor('', ['']));
const W = (id, n, y, who, ...names) => ({ ...E(id, 'MANGA', y, n, ...names), who });
ok('a manga: by its name and its author', pickManga({ title: 'Monster, Vol. 1', author: 'Naoki Urasawa', year: 1995 }, [W(1, 9e5, 2011, ['Someone Else'], 'Monster'), W(2, 100, 1994, ['Naoki Urasawa'], 'MONSTER')]).id === 2);
ok('or its name and year; never by its name alone, nor its author alone', pickManga({ title: 'Emma', author: 'A Translator', year: 2002 }, [W(3, 5, 2002, ['Kaoru Mori'], 'Emma')]).id === 3 && pickManga({ title: 'Emma', author: 'Jane Austen', year: 1815 }, [W(3, 5, 2002, ['Kaoru Mori'], 'Emma')]) === null && pickManga({ title: 'Pluto', author: 'Naoki Urasawa', year: 2004 }, [W(4, 5, 1994, ['Naoki Urasawa'], 'MONSTER')]) === null);
const clear = { title: 'Cardcaptor Sakura: Clear Card, Vol. 1', author: 'Clamp', year: 2016 }, first = W(5, 9e5, 1996, ['CLAMP'], 'Cardcaptor Sakura'), second = W(6, 5, 2016, ['CLAMP'], 'Cardcaptor Sakura: Clear Card-hen');
ok('a sequel by its own entry rather than the one before its colon', pickManga(clear, [first, second]).id === 6 && fitManga(clear, first) === 2 && fitManga(clear, second) === 3 && fitManga({ ...clear, title: 'Cardcaptor Sakura, Vol. 1' }, first) === 5);
ok('its own name rather than another it is known by', pickManga({ title: 'Strobe Edge, Vol. 1', author: 'Io Sakisaka', year: 2007 }, [{ ...W(7, 9e5, 2011, ['Io Sakisaka'], 'Ao Haru Ride', 'Strobe Edge'), own: ['Ao Haru Ride'] }, { ...W(8, 5, 2007, ['Io Sakisaka'], 'Strobe Edge'), own: ['Strobe Edge'] }]).id === 8);
ok('books that share an entry none of them is named after have none; the one that is keeps it', doubles([{ id: 'a', title: 'Smashed' }, { id: 'b', title: 'Shiver' }, { id: 'c', title: 'Tomie, Vol. 1' }, { id: 'd', title: 'Tomie Returns' }, { id: 'e', title: 'Solo' }], { a: { al: 1, name: 'Story Collection' }, b: { al: 1, name: 'Story Collection' }, c: { al: 2, name: 'Tomie' }, d: { al: 2, name: 'Tomie' }, e: { al: 3, name: 'Other' } }).join() === 'a,b,d');
ok('and one that comes in later has none either', doubles([{ id: 'a', title: 'Smashed' }, { id: 'b', title: 'Shiver' }], { a: { none: true, dup: 1 }, b: { al: 1, name: 'Story Collection' } }).join() === 'b');
const liked = popularAnime(100, { hand: { tt7: 2, tt8: 0 }, links: { tt1: [1, 2], tt2: [1], tt3: [9] }, list: { 1: { t: 'Arakawa', y: 2010, n: 50 }, 2: { t: 'Nurarihyon no Mago', y: 2010, n: 100 } } });
ok('the anime that enough people have on their lists: by any entry linked to them, the one set by hand, or their name and year', ['tt1', 'tt2', 'tt3', 'tt7', 'tt8'].map((id) => liked({ id, title: 'Nurarihyon no Mago', year: 2010 })).join() === 'true,false,false,true,false' && liked({ id: 'tt4', title: 'Nura', original: 'Nurarihyon no mago', year: 2011 }) && !liked({ id: 'tt5', title: 'Nurarihyon no Mago', year: 2015 }) && !liked({ id: 'tt6', title: 'Arakawa', year: 2010 }));
ok('an entry as AniList gives it', JSON.stringify(entry({ id: 1, idMal: 2, format: 'TV', title: { english: null, romaji: 'R', native: 'N' }, synonyms: ['S'], startDate: { year: 2001 }, averageScore: null, popularity: 7 })) === '{"id":1,"mal":2,"f":"TV","y":2001,"s":null,"n":7,"ro":"R","own":["R","N"],"names":["R","N","S"]}');
const said = (name, rank, more) => ({ name, rank, isAdult: false, isGeneralSpoiler: false, isMediaSpoiler: false, ...more });
const told = entry({ id: 1, title: { romaji: 'R' }, genres: ['Action'], tags: [said('Guns', 70), said('Shounen', 95), said('Maids', 59), said('Tragedy', 90, { isGeneralSpoiler: true }), said('Gods', 90, { isMediaSpoiler: true }), said('Nudity', 90, { isAdult: true })] });
ok("a manga's tags are those that fit it and give nothing away, best first", told.g.join() === 'Action' && told.t.join() === 'Shounen,Guns', told);
const asRow = (genres, tags) => ({ genres: ['Manga & Comics', ...genres], tags }), byShelves = asRow(['Graphic Novels', 'Horror'], ['Teen']);
ok("a manga's genres: AniList's, else those it had from there, else its shelves'", [[{ g: ['Drama'], t: ['Josei'] }, asRow(['Action'], ['Shounen'])], [null, asRow(['Action'], ['Shounen'])], [null, byShelves], [{ g: ['Hentai'], t: [] }, undefined]]
  .map(([about, had]) => { const k = mangaKinds(byShelves, about, had); return `${k.genres.slice(1)}/${k.tags}`; }).join(' ') === 'Drama/Josei Action/Shounen Horror/ Horror/');
ok('fans.json: ids on both sides', Object.entries(FANS.anime).every(([a, b]) => /^tt\d{7,}$/.test(a) && Number.isInteger(b)) && Object.entries(FANS.manga).every(([a, b]) => /^[a-z0-9-]+$/.test(a) && Number.isInteger(b)));
ok('scores not looked for yet stay as they were; ones that are gone go', fanScores(null, { mal: 8, malN: 5, malId: 1 }).mal === 8 && fanScores({ mal: null }, { mal: 8 }).mal === null);
ok('an entry MyAnimeList was not read for keeps the score it had, unless it is another entry now', fanScores({ mal: null, malId: 1, al: 80, unread: true }, { mal: 8, malN: 5, malId: 1 }).mal === 8 && fanScores({ mal: null, malId: 1, al: 80, unread: true }, { mal: 8, malN: 5, malId: 1 }).al === 80 && fanScores({ mal: null, malId: 2, unread: true }, { mal: 8, malId: 1 }).mal === null && fanScores({}, { mal: 8, malId: 1 }).mal === null);
const renamed = foldDubs([{ id: 'tt1', title: 'Shinchan', alt: 'Kureyon Shinchan' }, { id: 'tt2', title: 'Shin Chan' }, { id: 'tt4', title: 'Duel Monsters', alt: 'Duel!' }, { id: 'tt5', title: 'Duel!' }], { tt2: 'tt1', tt5: 'tt4' });
ok("the series goes by its dub's name, and by its own as the other one", renamed.map((r) => `${r.title}/${r.alt}`).join() === 'Shin Chan/Kureyon Shinchan,Duel!/Duel Monsters', renamed);
const dubbed = foldDubs([{ id: 'tt1', title: 'Z', mc: null, rt: 90, rtN: 9, rtPath: 'tv/z' }, { id: 'tt2', title: 'Z', mc: 70, mcN: 8, mcSlug: 'z', rt: 50, rtPath: 'tv/other', yt: 'abc' }, { id: 'tt3', title: 'Y' }], { tt2: 'tt1', tt3: 'tt9' });
ok('a dub goes into its series, which keeps its own scores and gets those it lacks', dubbed.map((r) => r.id).join() === 'tt1,tt3' && dubbed[0].was.join() === 'tt2' && dubbed[0].mc === 70 && dubbed[0].mcSlug === 'z' && dubbed[0].rt === 90 && dubbed[0].yt === 'abc', dubbed);
console.log('manga');
const says = (t) => { const m = mangaTitle(t); return `${m.name}|${m.vol}|${m.english ? 'en' : ''}`; };
ok('a title in another script, by how it is read', says('ハイキュー!! 1 [Haikyū!! 1]') === 'Haikyu!!|1|' && says('여신강림 2 (True Beauty, Vol. 2)') === 'True Beauty|2|' && says('Tokyo Ghoul, Tome 1') === 'Tokyo Ghoul|1|', says('ハイキュー!! 1 [Haikyū!! 1]'));
ok('volumes, however they are written', says('Black Butler IV') === 'Black Butler|4|en' && says('Gantz/1') === 'Gantz|1|en' && says('Orange 1') === 'Orange|1|en' && says('Lore Olympus: Volume Seven') === 'Lore Olympus|7|en' && says('Death Note, Vol. 1: Boredom (Death Note, #1)') === 'Death Note|1|en');
ok('a number that is part of the name', says('Mob Psycho 100') === 'Mob Psycho 100|0|en' && says('Ranma 1/2') === 'Ranma 1/2|0|en' && says('Kaiju No. 8') === 'Kaiju No. 8|0|en' && says('20th Century Boys, Band 1') === '20th Century Boys|1|' && says('Avatar: The Promise, Part 1').endsWith('Part 1|0|en'));
ok('a manga told from its novel by its name', ['The Angel Next Door Spoils Me Rotten 01 (Manga)', 'The Angel Next Door Spoils Me Rotten (manga) Vol. 1', 'The Angel Next Door Spoils Me Rotten (The Comic / Manhua) Vol. 1'].every((t) => says(t) === 'The Angel Next Door Spoils Me Rotten|1|en'));
ok('special editions are the series', ['Berserk Deluxe Edition, Vol. 1', 'Fullmetal Alchemist: Fullmetal Edition, Vol. 1', 'Goodnight Punpun Omnibus, Vol. 1', 'Orange: The Complete Collection, Volume 1'].map(seriesKey).join() === 'berserk,fullmetalalchemist,goodnightpunpun,orange' && seriesKey('Tokyo Ghoul:re, Vol. 1') !== seriesKey('Tokyo Ghoul, Vol. 1'));
ok('listed in English, or as it names itself', shelfTitle('鬼滅の刃 1 [Kimetsu no Yaiba 1] (Paperback)') === 'Demon Slayer: Kimetsu no Yaiba, Vol. 1' && shelfTitle('One Piece, Volume 1: Romance Dawn') === 'One Piece, Volume 1: Romance Dawn' && shelfTitle('Ranma ½, Vol. 1 (Ranma ½') === 'Ranma ½, Vol. 1' && shelfTitle('NARUTO -ナルト- 53') === 'NARUTO -ナルト- 53');
const M = ['Manga & Comics'], mangaShelf = () => [
  { id: 'bleach-15', title: 'Bleach, Volume 15', author: 'Tite Kubo', gr: '1', ratings: 25820, genres: M }, { id: 'bleach-1', title: 'Bleach, Vol. 1', author: 'Tite Kubo', gr: '2', ratings: 204792, genres: M, was: ['bleach-9'] },
  { id: 'hxh', title: 'Hunter x Hunter', author: 'Yoshihiro Togashi', gr: '3', ratings: 12, genres: M, year: 1998, blurb: 'A boy looks for his father.' }, { id: 'kny', title: '鬼滅の刃 1 [Kimetsu no Yaiba 1]', author: 'Koyoharu Gotouge', gr: '4', ratings: 154300, genres: M },
  { id: 'tomie', title: 'Tomie', author: 'Junji Ito', gr: '5', ratings: 46006, genres: M }, { id: 'dune', title: 'Dune', author: 'Frank Herbert', gr: '6', ratings: 1e6, genres: ['Science Fiction'] }];
const onLists = Object.fromEntries([['4', '鬼滅の刃 1 [Kimetsu no Yaiba 1]', 'Koyoharu Gotouge', 154377], ['11', 'Demon Slayer: Kimetsu no Yaiba, Vol. 1', 'Koyoharu Gotouge', 154380], ['12', 'Hunter x Hunter, Vol. 01', 'Yoshihiro Togashi', 71094],
  ['13', 'Uzumaki, Vol. 1', 'Junji Ito', 46087], ['14', 'Jujutsu Kaisen, Vol. 0: Blinding Darkness', 'Gege Akutami', 107437], ['15', '呪術廻戦 1 [Jujutsu Kaisen 1]', 'Gege Akutami', 180000], ['16', 'Batman: Year One', 'Frank Miller', 287385],
  ['17', 'Gravitation, Vol. 5', 'Maki Murakami', 1607], ['18', 'Rare One, Vol. 1', 'Nobody', 400], ['19', 'Grown Up, Vol. 1', 'Someone', 9000]].map(([gr, title, author, count]) => [gr, { gr, title, author, count, rating: 4.4, genre: M[0] }]));
const shelvesOf = { 16: ['Comics', 'Graphic Novels'], 19: ['Manga', 'Smut'] };
const pageOf = (b) => ({ id: b.gr, rating: 4.5, count: onLists[b.gr]?.count || 5000, author: b.author || 'Its Author', genres: shelvesOf[b.gr] || ['Manga', 'Fantasy'] });
const rowOf = (b, p) => ({ id: 'new-' + b.gr, title: b.title, author: b.author, gr: b.gr, ratings: p.count, year: 2005, genres: p.genres[0] === 'Manga' ? M : ['Graphic Novels'] });
const onHand = (b) => !b.also, foundManga = mangaFound(onLists).filter(onHand), readManga = mangaFound(onLists, (b) => (onLists[b.gr] ? pageOf(b) : null)).filter(onHand);
const toRead = mangaToRead(mangaShelf(), foundManga).map((b) => b.gr).join();
ok('read are first volumes rated 1,000 times, the most rated first, each series once', toRead === '16,15,11,12,13,19', toRead);
let ms = mangaShelf();
ok('nothing is listed before its page has been read', listManga(ms, foundManga, rowOf).length === 0 && ms.map((r) => r.id).join() === 'bleach-1,hxh,kny,tomie,dune', ms.map((r) => r.id));
ms = mangaShelf();
const fresh = listManga(ms, readManga, rowOf).map((r) => r.title).join(' | ');
ok('new series come in, but no comic, later volume or adults-only one', fresh === 'Uzumaki, Vol. 1 | Jujutsu Kaisen, Vol. 1', fresh);
const byId = Object.fromEntries(ms.map((r) => [r.id, r]));
ok('volumes go into the first, which remembers them', !byId['bleach-15'] && byId['bleach-1'].was.join() === 'bleach-9,bleach-15');
ok('a better edition takes over an entry, not its id, first year or blurb', byId.hxh.gr === '12' && byId.hxh.ratings === 71094 && byId.hxh.year === 1998 && /father/.test(byId.hxh.blurb));
ok('the same work by author and number of ratings: the English edition', byId.kny.gr === '11' && byId.kny.title === 'Demon Slayer: Kimetsu no Yaiba, Vol. 1');
ok('but not two works with much the same number', byId.tomie.gr === '5');
const before2 = JSON.stringify(ms);
ok('and once more changes nothing', listManga(ms, readManga, rowOf).length === 0 && JSON.stringify(ms) === before2);
ok('the Goodreads ids it gave up are kept, for imports and so that an edition once taken in stays so', byId['bleach-1'].wasGr.join() === '1' && byId.hxh.wasGr.join() === '3' && byId.kny.wasGr.join() === '4');
const drift = Object.fromEntries(Object.entries(onLists).map(([gr, b]) => [gr, gr === '4' ? { ...b, title: '鬼滅の刃 1 [Another Reading 1]', count: 160000 } : b]));
ok('even once their numbers of ratings part', listManga(ms, mangaFound(drift, (b) => (drift[b.gr] ? pageOf(b) : null)).filter(onHand), rowOf).length === 0 && ms.find((r) => r.id === 'kny').gr === '11');
const back = [{ id: 'bleach-1', title: 'Bleach, Vol. 1', author: 'Tite Kubo', gr: '2', ratings: 204792, genres: M, was: ['new-13'] }];
ok('an id another entry took in is never listed again', !listManga(back, readManga, rowOf).some((r) => r.id === 'new-13'));
const hides = Object.fromEntries([['31', 'My Next Life, Volume 1 (Light Novel)', 'A Writer', 2725], ['32', 'My Next Life, Vol. 1', 'An Artist', 1638], ['33', 'Freaking Romance', 'NOT A BOOK', 4908], ['34', 'Freaking Romance, Vol. 1', 'Snailords', 3264],
  ['35', 'Spice & Wolf, Vol. 1 (Spice & Wolf, #1)', 'Isuna Hasekura', 6476], ['36', 'Spice & Wolf, Vol. 1 (Spice & Wolf: Manga, #1)', 'Keito Koume', 2940]].map(([gr, title, author, count]) => [gr, { gr, title, author, count, rating: 4, genre: M[0] }]));
ok('a novel or a web comic does not stand in the way of the manga', mangaToRead([], mangaFound(hides).filter(onHand)).map((b) => b.gr).join() === '34,36,32', mangaToRead([], mangaFound(hides).filter(onHand)).map((b) => b.gr));
const novelPage = (b) => (b.gr === '41' ? { rating: 4, count: 9000, genres: ['Light Novel', 'Fantasy', 'Manga'] } : null);
ok('nor does one whose page turns out to be a novel', mangaToRead([], mangaFound({ 41: { gr: '41', title: 'Both, Vol. 1', author: 'A', count: 9000, genre: M[0] }, 42: { gr: '42', title: 'Both, Vol. 1', author: 'B', count: 2000, genre: M[0] } }, novelPage).filter(onHand)).map((b) => b.gr).join() === '42');
const bastard = mangaFound({ 51: { gr: '51', title: 'Bastard!!, Vol. 1', author: 'Kazushi Hagiwara', count: 237, genre: M[0] } });
ok('a series added by hand is read, whatever else has its name', mangaToRead([], bastard).some((b) => MANGA.also[b.gr] === 'Bastard, Vol. 1') && mangaToRead([], bastard).length === Object.keys(MANGA.also).length);
const twice = [['61', 'Stepping on Roses, Vol. 1', 9217], ['62', 'Hadashi no Bara', 9217], ['63', 'Tail of the Moon, Vol. 1', 5852], ['64', 'Tail of the Moon, Vol. 2', 5852], ['65', 'The Other Hanzo', 5790]]
  .map(([gr, title, ratings]) => ({ id: 'r' + gr, title, author: 'Rinko Ueda', gr, ratings, genres: M }));
listManga(twice, [], rowOf);
ok('a series under two names, one without its volume, is one entry', twice.map((r) => r.id).join() === 'r61,r63,r65' && twice[0].was.join() === 'r62', twice.map((r) => r.id));
ok('the novel a manga was made from is not listed as one', !mangaFound({ 16599: { gr: '16599', title: 'Vampire Hunter D', author: 'Hideyuki Kikuchi', count: 6796, genre: M[0] } }).some((b) => b.gr === '16599') && Object.keys(MANGA.novels).every((id) => /^\d+$/.test(id) && !MANGA.also[id]));
ok('names in Spanish, French or romanised, in English', ['El almanaque de mi padre', 'Rohan en el Louvre', 'Veil T01: Température orange', 'Tomo-chan wa Onna no ko, Vol. 1', 'The Liminal Zone (Junji Ito)'].map(shelfTitle).join(' | ') === 'A Journal of My Father | Rohan at the Louvre | Veil | Tomo-chan is a Girl!, Vol. 1 | The Liminal Zone', ['El almanaque de mi padre', 'Veil T01: Température orange', 'The Liminal Zone (Junji Ito)'].map(shelfTitle));
ok('authors, without doubled spaces and full-width letters', authorName('Stephen  King') === 'Stephen King' && authorName('ＧＡＩＮＡＸ') === 'GAINAX' && authorName('CLAMP') === 'CLAMP');
const firstOut = JSON.parse(fs.readFileSync(new URL('../scripts/refresh/first-published.json', import.meta.url), 'utf8'));
ok('years by hand: an id and a year each', Object.entries(firstOut).every(([id, y]) => /^[a-z0-9-]+$/.test(id) && Number.isInteger(y) && y > 1000 && y < 2100));
ok('manga.json: Goodreads ids, each a first volume or a whole book, none listed in Japanese', Object.entries(MANGA.also).every(([id, t]) => /^\d+$/.test(id) && mangaTitle(t).vol <= 1 && shelfTitle(t) === t) && new Set(Object.values(MANGA.also).map(seriesKey)).size === Object.keys(MANGA.also).length, Object.values(MANGA.also).filter((t) => shelfTitle(t) !== t));
ok('a name it gives is one it keeps', Object.values(MANGA.names).every((n) => mangaTitle(n).name === n), Object.values(MANGA.names).filter((n) => mangaTitle(n).name !== n));
// Popular manga looked up by name.
const top = { 1: { t: 'Here', f: 'Manga', n: 90000 }, 2: { t: 'Domestic na Kanojo', f: 'Manga', n: 130000 }, 3: { t: 'Prose', f: 'Light Novel', n: 90000 }, 4: { t: 'Little Known', f: 'Manga', n: 9000 }, 5: { t: 'Holyland', f: 'Manga', n: 100000 }, 582: { t: 'Kodomo no Jikan', f: 'Manga', n: 40000 }, 7: { n: 50000 } };
ok('looked up are the popular ones no book goes by, best known first: no novels, none left out by hand', wanted(top, new Set([1])).join() === '2,5', wanted(top, new Set([1])));
const onAniList = (id, y, en, ro, na, who, more = {}) => ({ id, y, n: 5, s: 70, f: 'MANGA', en, ro, names: [en, ro, na].filter(Boolean), who, ...more });
const kanojo = asOne([onAniList(9, 2020, 'Domestic Girlfriend: Extra', 'X', 'Y', ['Kei Sasuga']), onAniList(8, 2014, 'Domestic Girlfriend', 'Domestic na Kanojo', 'ドメスティックな彼女', ['Kei Sasuga'])]);
ok('two entries on AniList for one are one, by the first', kanojo.al === 8 && kanojo.en === 'Domestic Girlfriend' && kanojo.names.length === 6 && kanojo.who.join() === 'Kei Sasuga', kanojo);
ok('Goodreads is asked in English, then in Japanese', questions(kanojo).join(' | ') === 'Domestic Girlfriend, Vol. 1 | Domestic Girlfriend | Domestic na Kanojo 1 | Domestic Girlfriend (Manga) Vol. 1 | Domestic Girlfriend Kei Sasuga' && questions(asOne([onAniList(1, 2000, undefined, 'Holyland', '', [])])).join(' | ') === 'Holyland, Vol. 1 | Holyland | Holyland (Manga) Vol. 1');
const suggests = (gr, title, author, ratings, work = 'w' + gr) => ({ gr, title, author, ratings, work });
const editions = [suggests('901', 'ドメスティックな彼女 1 [Domestic na Kanojo 1] (Domestic Girlfriend, #1)', 'Kei Sasuga', 794, 'w'), suggests('2', 'ドメスティックな彼女 2 [Domestic na Kanojo 2]', 'Kei Sasuga', 900), suggests('3', 'Domestic Girlfriend', 'Someone Else', 9000), suggests('904', 'Domestic Girlfriend, Vol. 1', 'Kei Sasuga', 794, 'w')];
ok('only its first volumes, the English edition first, and last a book of its name by another', fitting(kanojo, editions).map((b) => b.gr).join() === '904,901,3', fitting(kanojo, editions));
ok('an author under a pen name, another spelling or half the name', likeAuthor('Jihun Jung', ['Ji-Hun Jeong']) && likeAuthor('Imigimuru', ['Muru Imigi']) && likeAuthor('Sinnoa', ['No-A Sin']) && likeAuthor('麻生 周一', ['麻生周一']) && !likeAuthor('Rachel Gibson', ['Zurachi Rurihara']) && !likeAuthor('Tetsuya Chiba', ['Hajime Isayama']));
const plainly = (en, ro, who, ...books) => fitting(asOne([onAniList(1, 2010, en, ro, '', who)]), books.map(([title, author], i) => suggests(String(i), title, author, 500))).map((b) => b.gr).join();
ok('by the name of its series on Goodreads, a print edition of a webtoon, a manga told from its novel', plainly('ACT-AGE', 'act-age', ['Tatsuya Matsuki'], ['アクタージュ, vol 1: 夜凪景 [Akutāju: Yonagi Kei] (Act-Age, #1)', 'Tatsuya Matsuki'], ['アクタージュ [Akutāju] (Act-Age, #2)', 'Tatsuya Matsuki']) === '0'
  && plainly('The God of High School', 'God of High School', ['Yong-Je Park'], ['The God of High School, Vol. 1: A WEBTOON Unscrolled Graphic Novel', 'Park Yong-je']) === '0' && plainly('Reincarnated as a Sword', 'Tensei Shitara Ken Deshita', ['Tomoo Maruyama'], ['Reincarnated as a Sword (Light Novel) Vol. 1', 'Yuu Tanaka'], ['Reincarnated as a Sword (Manga) Vol. 1', 'Tomowo Maruyama']) === '1');
ok('a one-shot is not the first volume of the series it grew into', !fitting(asOne([onAniList(1, 2015, undefined, 'Komi-san wa', '', ['Tomohito Oda'])], 'One-shot'), [suggests('1', 'Komi-san wa, Vol. 1', 'Tomohito Oda', 900)]).length && fitting(asOne([onAniList(1, 2015, undefined, 'Tokidoki', '', ['Naoshi Komi'])], 'One-shot'), [suggests('1', 'Tokidoki', 'Naoshi Komi', 900)]).length === 1);
ok('listed by its English name, without capitals', titleFor(kanojo, editions[0]) === 'Domestic Girlfriend, Vol. 1' && titleFor(kanojo, suggests('1', 'Domestic na Kanojo, Vol. 1')) === 'Domestic Girlfriend, Vol. 1'
  && titleFor(asOne([onAniList(1, 2011, 'ORANGE MARMALADE', 'Orange Marmalade', '', [])]), suggests('1', '오렌지 마말레이드 1 [Orange Marmalade 1]')) === 'Orange Marmalade, Vol. 1' && titleFor(asOne([onAniList(1, 2000, undefined, 'Holyland', 'ホーリーランド', [])]), suggests('1', 'ホーリーランド 1 [Holyland 1]')) === 'Holyland, Vol. 1');
const shelvesBy = { 904: ['Manga', 'Romance'], 5: ['Light Novel', 'Manga'], 6: ['Romance'], 7: ['Manga', 'Smut'] }, readBy = async (gr) => (shelvesBy[gr] ? { id: gr, rating: 4, count: 800, author: 'Kei Sasuga', genres: shelvesBy[gr] } : null);
const looked = (here, books, e = kanojo) => firstVolume(e, new Map(here), async () => books, readBy);
const hit = await looked([], editions), novelFirst = await looked([], [suggests('5', 'Domestic Girlfriend, Vol. 1', 'Kei Sasuga', 9000), suggests('6', 'Domestic Girlfriend, Vol. 1', 'Kei Sasuga', 5000), ...editions]);
ok('a first volume whose page says it is manga, with its other editions', hit.gr === '904' && hit.grs.join() === '901' && hit.ratings === 800 && hit.al === 8, hit);
ok('passing over a novel and another book of its name', novelFirst.gr === '904', novelFirst);
ok('nothing of one that a page shows to be for adults only', (await looked([], [suggests('7', 'Domestic Girlfriend, Vol. 1', 'Kei Sasuga', 9000), ...editions])).none === 'adults only');
const unread = await firstVolume(kanojo, new Map(), async () => editions, async () => { throw new Error('HTTP 202'); });
ok('one whose page Goodreads would not show waits for it', unread.gr === '904' && unread.ratings === 794 && !unread.page && listManga(mangaShelf(), mangaFound({}, () => null, likedManga({ 70941: unread }, {})).filter(onHand), rowOf).length === 0 && mangaToRead([], mangaFound({}, () => null, likedManga({ 70941: unread }, {})).filter(onHand)).map((b) => b.gr).join() === '904', unread);
ok('not what the shelf has already, too few have rated, or is for adults only', (await looked([['904', { id: 'dg' }]], editions)).as === 'dg' && (await looked([[seriesKey('Domestic Girlfriend'), { id: 'dg', malId: 3, author: 'Sasuga Kei' }]], editions)).none === 'listed' && (await looked([], [suggests('904', 'Domestic Girlfriend, Vol. 1', 'Kei Sasuga', 40)])).none === 'too few ratings' && (await looked([], editions, { ...kanojo, adult: true })).none === 'adults only' && (await looked([], [])).none === 'not found');
const { page: hitPage, ...hitKept } = hit, liked2 = likedManga({ 70941: hitKept, 5: { gr: '9', title: 'Few, Vol. 1', ratings: 40 }, 6: { none: 'not found' } }, { 70941: { s: 7.4, n: 130837 } });
ok('what was found has the scores of its entry', liked2.length === 1 && JSON.stringify(liked2[0].fans) === '{"mal":7.4,"malN":130837,"malId":70941,"al":70,"alN":5,"alId":8}', liked2);
const ownLists = { 901: { gr: '901', title: 'ドメスティックな彼女 1 [Domestic na Kanojo 1]', author: 'Kei Sasuga', count: 1100, rating: 4, genre: M[0] } }, readLiked = (b) => (b.gr === '904' ? { ...hitPage, count: 800 } : { id: b.gr, rating: 4, count: 1100, author: 'Kei Sasuga', genres: ['Manga'] });
const likedRow = (b, p) => ({ ...rowOf(b, p), ...(b.liked ? { wasGr: b.grs, ...b.fans } : {}) });
ms = mangaShelf();
const cameIn = listManga(ms, mangaFound(ownLists, readLiked, liked2).filter(onHand), likedRow);
ok('a popular one is listed from 100 ratings, once, by its English name, with its entry', cameIn.length === 1 && cameIn[0].title === 'Domestic Girlfriend, Vol. 1' && cameIn[0].malId === 70941 && cameIn[0].wasGr.join() === '901', cameIn);
const before3 = JSON.stringify(ms);
ok('and stays as it is in later runs, whatever the lists call it by then', listManga(ms, mangaFound(ownLists, readLiked, liked2).filter(onHand), likedRow).length === 0 && listManga(ms, mangaFound(ownLists, readLiked).filter(onHand), likedRow).length === 0 && JSON.stringify(ms) === before3, ms.at(-1));
ok('another series of its name does not keep it out, nor go into it', (await looked([[seriesKey('Domestic Girlfriend'), { id: 'dg', malId: 3, author: 'Someone Else' }]], editions)).gr === '904');
ms = [{ id: 'dg', title: 'Domestic Girlfriend, Vol. 1', author: 'Someone Else', gr: '71', ratings: 5000, genres: M, malId: 3 }];
ok('and the two stay two', listManga(ms, mangaFound({}, readLiked, liked2).filter(onHand), likedRow).length === 1 && listManga(ms, mangaFound({}, readLiked, liked2).filter(onHand), likedRow).length === 0 && ms.length === 2 && ms[0].gr === '71', ms);
ms = [{ id: 'a', title: 'Suzuka, Vol. 1', author: 'Kouji Seo', gr: '81', ratings: 900, genres: M, malId: 430 }, { id: 'b', title: 'Fuuka, Vol. 1', author: 'Kouji Seo', gr: '82', ratings: 901, genres: M, malId: 67019 }, { id: 'c', title: 'Suzuka Deutsch, Vol. 1', author: 'Kouji Seo', gr: '83', ratings: 900, genres: M }];
listManga(ms, [], rowOf);
ok('two of one author with as many ratings stay two where MyAnimeList has them as two', ms.map((r) => r.id).join() === 'a,b' && ms[0].was.join() === 'c', ms.map((r) => r.id));
ok('manga not looked up: a MyAnimeList id and a title', Object.entries(MANGA.not).every(([id, t]) => /^\d+$/.test(id) && t && typeof t === 'string'));
const listPage = `<tr itemscope itemtype="http://schema.org/Book"><a href="/book/show/77.X"></a><span itemprop='name' role='heading' aria-level='4'>Akira, Vol. 1</span><a class="authorName" href="#"><span itemprop="name">Katsuhiro Otomo</span></a> 4.40 avg rating &mdash; 41,762 ratings</tr>`;
const shelfPage = `<div class="elementList" style="x"><a class="bookTitle" href="/book/show/88-nana">Nana, Vol. 1 (Paperback)</a><a class="authorName" itemprop="url" href="#"><span itemprop="name">Ai Yazawa</span></a> (shelved 5 times as <em>manga</em>)<br/> avg rating 4.27 —\n 84,142 ratings</div>`;
ok("a list's books and a shelf's", JSON.stringify(parseList(listPage + shelfPage).map((b) => [b.gr, b.title, b.author, b.rating, b.count]).sort()) === JSON.stringify([['77', 'Akira, Vol. 1', 'Katsuhiro Otomo', 4.4, 41762], ['88', 'Nana, Vol. 1 (Paperback)', 'Ai Yazawa', 4.27, 84142]]), parseList(listPage + shelfPage));
ok('a book is as old as its first edition', bookYear('1952-10-15', 1979) === 1952 && bookYear(null, 1979) === 1979 && bookYear('2010-01-01', null) === 2010 && bookYear(null, null) === null && bookYear('2020-05-01', 1813) === 1813);

console.log('kept covers');
// Real files in covers/: a book's new cover that is not kept yet must not cost it the old one.
const kept = fs.readdirSync(new URL('../covers/', import.meta.url)).map((f) => f.replace(/\.webp$/, '')).filter((s) => /^\d+$/.test(s));
const [had, other] = kept;
const books = [
  { id: 'new-edition', cover: 999999999, cv: had },        // a new edition's cover, not fetched yet
  { id: 'arrived', cover: Number(other), cv: had },         // the new one is kept now
  { id: 'never', cover: 999999998 },                        // nothing kept, ever
];
setCoverFiles(books);
ok('a new cover not kept yet leaves the old one standing in', books[0].cv === had, books[0].cv);
ok('once the new cover is kept, it takes over', books[1].cv === other, books[1].cv);
ok('no cover kept, none named', books[2].cv === null, books[2].cv);

console.log('games without a page on Steam');
ok('the same name, whatever its capitals and marks', [['Ragnarock', 'Ragnarock'], ['Super Mega Baseball 4', 'Super Mega Baseball\u2122 4'], ['Final Fantasy Tactics: The Ivalice Chronicles', 'FINAL FANTASY TACTICS - The Ivalice Chronicles'], ['Fortified!', 'Fortified'], ['DAVE THE DIVER: In the Jungle', 'DAVE THE DIVER - In the Jungle Content Pack']].every(([a, b]) => likeness(a, b) === 'same'));
ok('a longer one only adds a line of its own', [['Audica', 'AUDICA: Rhythm Shooter'], ['Shadowhand', 'Shadowhand: RPG Card Game'], ['Tr\u00fcberbrook', 'Truberbrook / Tr\u00fcberbrook'], ['Kingdom Rush Vengeance', 'Kingdom Rush Vengeance - Tower Defense']].every(([a, b]) => likeness(a, b) === 'longer'));
ok('and the rest are other games', [['Fuser', 'FUSER Demo'], ['Fuser', 'Fuse Rush'], ['SimCity', 'SimCity\u2122 4 Deluxe Edition'], ['Duelyst', 'Duelyst II'], ['Alone in the Dark', 'Alone in the Dark (2008)'], ['Vertigo 2', 'Vertigo 2 Soundtrack'], ['\u4e09\u56fd', '\u6218']].every(([a, b]) => likeness(a, b) === null));
const pg = (id, like, year, type = 'game', more = {}) => ({ id, like, year, type, ...more });
ok('the one out about when Metacritic says', pickPage(2024, [pg(1, 'same', 2008), pg(2, 'same', 2024)]).id === 2 && pickPage(2016, [pg(1, 'same', 2022)]) === null && pickPage(2019, [pg(1, 'same', 2021)]).id === 1 && pickPage(null, [pg(1, 'same', 2021)]).id === 1);
ok('an add-on only by its own name, a demo or a soundtrack never', pickPage(2026, [pg(1, 'same', 2026, 'dlc')]).id === 1 && pickPage(2026, [pg(1, 'longer', 2026, 'dlc')]) === null && pickPage(2026, [pg(1, 'same', 2026, 'demo'), pg(2, 'same', 2026, 'music')]) === null && pickPage(2026, [pg(1, 'same', 2026, 'dlc'), pg(2, 'same', 2026)]).id === 2);
ok('a longer name in the same year, and only one of them', pickPage(2019, [pg(1, 'longer', 2019), pg(2, 'longer', 2021)]).id === 1 && pickPage(2019, [pg(1, 'longer', 2019), pg(2, 'longer', 2019)]) === null && pickPage(2019, [pg(1, 'longer', 2020)]) === null && pickPage(null, [pg(1, 'longer', 2020)]) === null);
ok('nothing not out yet, nor for adults only', pickPage(2026, [pg(1, 'same', 2026, 'game', { comingSoon: true })]) === null && pickPage(2026, [pg(1, 'same', 2026, 'game', { adult: true })]) === null);

console.log('games\' covers');
const shot = (path, width, height, typeName = 'mainImage') => ({ bucketType: 'catalog', bucketPath: path, width, height, typeName });
ok('Metacritic\'s upright cover before its wide one', coverOf([shot('/provider/6/12/a.jpg', 1024, 1024), shot('/provider/6/3/b.jpg', 1148, 1436, 'cardImage')]).pic === 'https://www.metacritic.com/a/img/catalog/provider/6/3/b.jpg' && coverOf([shot('/provider/6/12/a.jpg', 460, 215)]).tall === false);
ok('no picture, a tiny one or an odd address: none', coverOf([]) === null && coverOf(undefined) === null && coverOf([shot('/provider/6/3/a.jpg', 60, 90), shot('/provider/6/3/a b".jpg', 600, 900), { ...shot('/x.jpg', 600, 900), bucketType: 'other' }]) === null);
const steamArt = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/', page = { pic: 'mc.jpg', tall: true }, box = 'https://upload.wikimedia.org/wikipedia/en/1/1a/Game_cover.jpg', logo = 'https://upload.wikimedia.org/wikipedia/en/3/35/Hex_Shards_of_Fate_logo.png';
ok('on Steam: its upright cover, by address only where the id does not give it', gameArt({ appId: 1, art: { lib: steamArt + '1/library_600x900.jpg' }, page, had: 'old' }) === null && gameArt({ appId: 1, art: { lib: steamArt + '1/portrait.png' }, page }) === steamArt + '1/portrait.png' && gameArt({ appId: 1, art: { lib: steamArt + '1/' + 'a'.repeat(40) + '/library_600x900.jpg' }, page }).includes('/aaaa'));
ok('without one there, Metacritic\'s if it is upright, else Steam\'s wide one', gameArt({ appId: 1, art: { lib: null, header: steamArt + '1/header.jpg' }, page }) === 'mc.jpg' && gameArt({ appId: 1, art: { lib: null, header: steamArt + '1/' + 'b'.repeat(40) + '/header.jpg' }, page: { pic: 'mc.jpg', tall: false } }).includes('/bbbb') && gameArt({ appId: 1, art: null, had: 'old' }) === 'old' && gameArt({ appId: 1, art: { lib: null, header: null }, page: { pic: 'mc.jpg', tall: false } }) === 'mc.jpg' && gameArt({ appId: 1, art: { lib: null, header: null } }) === null);
ok('not on Steam: box art, then Metacritic\'s, then a logo', gameArt({ wiki: box, page }) === box && gameArt({ wiki: logo, page }) === 'mc.jpg' && gameArt({ wiki: logo }) === logo && gameArt({ wiki: null, page }) === 'mc.jpg' && gameArt({ had: box, page }) === box && gameArt({ had: 'https://upload.wikimedia.org/wikipedia/commons/0/04/Swan.jpg', page }) === 'mc.jpg' && gameArt({}) === null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
