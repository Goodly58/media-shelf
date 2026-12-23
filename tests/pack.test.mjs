/* The shelves' data as the browser gets it: packed by scripts/pack.js, read back by assets/app.js. */
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const { pack, shelfFiles, signature } = createRequire(import.meta.url)('../scripts/pack.js');
const inert = () => {};
const ctx = {
  document: { addEventListener: inert, querySelector: () => null, documentElement: { getAttribute: inert, setAttribute: inert }, body: { getAttribute: () => null } },
  localStorage: { getItem: () => null, setItem: inert }, navigator: {}, location: { protocol: 'file:' }, setTimeout, clearTimeout,
};
ctx.window = ctx;
vm.runInNewContext(fs.readFileSync(new URL('../assets/app.js', import.meta.url), 'utf8'), ctx);
const { unpack } = ctx.Shelf;

let passed = 0, failed = 0;
const ok = (name, cond, got) => { if (cond) passed++; else { failed++; console.log('FAIL ' + name + (got === undefined ? '' : ' : ' + JSON.stringify(got))); } };
const plain = (x) => JSON.parse(JSON.stringify(x));
const over = (rows, fields) => plain([...unpack(plain(pack(rows, fields)))]);
const back = (rows, fields) => JSON.stringify(over(rows, fields)) === JSON.stringify(rows);

console.log('packed lists');
ok('ids: IMDb ids short and long, and names', back([{ id: 'tt0000417' }, { id: 'tt0111161' }, { id: 'tt10872600' }, { id: 'the-witcher-3' }, { id: 'tt00111161' }, { id: '1984' }], ['id']));
ok('an IMDb id travels as a number', pack([{ id: 'tt0111161' }], ['id']).c.id[0] === 111161);
ok('missing is missing, and a zero is a zero', back([{ id: 'a', rt: 0 }, { id: 'b' }, { id: 'c', rt: 97 }], ['id', 'rt']) && !('rt' in over([{ id: 'a', rt: 0 }, { id: 'b' }], ['id', 'rt'])[1]));
ok('a field nobody has is left out', !('mini' in pack([{ id: 'a' }], ['id', 'mini']).c));
ok('genres and themes, in each title\'s own order', back([{ id: 'a', genres: ['Drama', 'War'] }, { id: 'b', genres: ['War', 'Drama', 'Comedy'] }, { id: 'c' }, { id: 'd', genres: [] }], ['id', 'genres']));
ok('votes going down, as steps', back([{ id: 'a', votes: 900 }, { id: 'b', votes: 900 }, { id: 'c', votes: 12 }], ['id', 'votes']) && JSON.stringify(pack([{ votes: 9 }, { votes: 7 }], ['votes'], 's').c.votes) === '[9,2]');
ok('votes in no order, as they are', back([{ id: 'a', votes: 5 }, { id: 'b', votes: 900 }, { id: 'c' }], ['id', 'votes']));
ok('a day in the title\'s own year, and one outside it', back([{ id: 'a', year: 1994, day: '1994-10-14' }, { id: 'b', year: 2019, day: '2020-01-03' }, { id: 'c', year: 2001, day: '2001-01-09' }, { id: 'd', day: '1999-12-31' }, { id: 'e', year: -750 }], ['id', 'year', 'day']));
const wiki = (n) => 'https://upload.wikimedia.org/wikipedia/en/' + (n % 10) + '/' + (n % 10) + 'a/Poster_' + n + '.jpg';
const art = [...Array(60)].map((_, i) => ({ id: 'x' + i, img: i % 3 ? wiki(i) : i % 2 ? 'https://image.tmdb.org/t/p/w342/p' + i + '.jpg' : 'https://example.org/odd ' + i + '.png' }));
ok('pictures, with the part they share written once', back(art, ['id', 'img']) && pack(art, ['img'], 's').p.some((p) => /wikipedia\/en\/$/.test(p)));
ok('lists within fields (awards, episode grids)', back([{ id: 'a', aw: [['oscar', '1995', 'Best Picture']], epg: [5, 13] }, { id: 'b' }], ['id', 'aw', 'epg']));

console.log('a shelf\'s files');
const films = [
  { id: 'tt0111161', title: 'A', year: 1994, votes: 9, yt: 'aaaaaaaaaaa', wiki: 'A (film)', rtPath: 'm/a', mcSlug: 'a', blurb: 'One.', free: true },
  { id: 'tt0068646', title: 'B', year: 2026, votes: 5, rel: { c: 'US', t: '2026-10-16' } },
];
const { files, titles } = shelfFiles('movies', films, { tt0111161: [['Tim', 'Andy', '/t.jpg'], ['Bob', null, null]] });
const list = unpack(plain(files['list/movies']), plain(files['list/movies-now']));
ok('the list says which titles have a trailer or an article, and leaves out what only details show', list[0].v === 1 && list[0].w === 1 && !list[1].v && !['yt', 'wiki', 'rtPath', 'mcSlug', 'blurb', 'free'].some((f) => f in list[0]));
ok('release dates come in the daily file, not the list', list[1].rel.t === '2026-10-16' && !files['list/movies'].c.rel);
ok('a daily change leaves the list as it was', JSON.stringify(files['list/movies']) === JSON.stringify(shelfFiles('movies', [films[0], { ...films[1], rel: { c: 'US', t: '2026-10-16', d: '2026-11-24' } }]).files['list/movies']));
ok('a title\'s own file has the rest', JSON.stringify(titles.tt0111161) === '{"rtPath":"m/a","mcSlug":"a","wiki":"A (film)","blurb":"One.","cast":[["Tim","Andy","/t.jpg"],["Bob",null,null]]}' && JSON.stringify(titles.tt0068646) === '{}');
ok('cast by name, for search', JSON.stringify(plain(unpack(plain(files['list/movies-cast'])))[0]) === '{"cast":["Tim","Bob"]}');
ok('a file for another list is left out rather than put on the wrong titles', !unpack(plain(files['list/movies']), { ...plain(files['list/movies-now']), s: 'other' })[1].rel);
ok('a list is known by its titles and their order', signature(films) !== signature(films.slice().reverse()) && signature(films) === signature(films.map((f) => ({ ...f, votes: 1 }))));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
