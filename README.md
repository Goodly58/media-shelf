<div align="center">

<img src="assets/icon.svg" width="72" height="72" alt="">

# Shelf

**Games, books, films, series, anime and manga in one place, ranked by the people who score them.**

IMDb · Metacritic · Rotten Tomatoes · Steam · Goodreads · MyAnimeList

<a href="https://goodly58.github.io/media-shelf/"><img src="https://img.shields.io/badge/Open%20Shelf-8b95ff?style=for-the-badge" alt="Open Shelf"></a>
&nbsp;
<a href="https://github.com/Goodly58/media-shelf/actions/workflows/deploy.yml"><img src="https://github.com/Goodly58/media-shelf/actions/workflows/deploy.yml/badge.svg" alt="Deploy status"></a>

<br>

<a href="https://goodly58.github.io/media-shelf/"><img src=".github/readme/home.webp" width="100%" alt="Shelf's home page: a wall of posters and covers behind the search box"></a>

</div>

## A look around

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/films.webp" width="100%" alt="The Films shelf, sorted by top rated">
      <br><b>Ranked shelves</b>
      <br>Every film and series with 10,000+ IMDb votes, books with 10,000+ Goodreads ratings, anime and manga with 1,000+ (100+ for those popular on MyAnimeList), and PC games by Metacritic and Steam.
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/details.webp" width="100%" alt="The Dark Knight's details: IMDb, Metacritic and Rotten Tomatoes scores, and its awards">
      <br><b>Every score, with its count</b>
      <br>IMDb, Metacritic critics and users, Rotten Tomatoes critics and audience, and the awards a title won.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/episodes.webp" width="100%" alt="Game of Thrones: the cast with photos, and every episode's IMDb rating by season">
      <br><b>Cast and episodes</b>
      <br>Who plays whom, with photos, and every episode's rating, season by season.
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/trailers.webp" width="100%" alt="The trailer feed playing Disco Elysium: The Final Cut">
      <br><b>Trailer feed</b>
      <br>Full-screen trailers for films, series, anime and games, filtered like the shelves.
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="34%" valign="top">
      <img src=".github/readme/phone.webp" width="100%" alt="Breaking Bad's episode ratings on a phone">
    </td>
    <td valign="top">

### Also on board

- **Filters that count.** Genres, themes, countries, years, length, age ratings, awards, a minimum rating and a minimum number of votes, each showing how many titles it leaves. A second tap leaves one out instead.
- **Anime and manga, by their own fans.** Each has a shelf of its own, ranked by MyAnimeList, with AniList's scores beside it.
- **Follow a person.** Tap anyone in the cast, or a director, for everything else they are in.
- **From cinema to sofa.** A film in cinemas shows when it comes to digital, streaming and Blu-ray, and Filters lists what is in cinemas now.
- **Your shelf, no account.** Save, hide or mark titles watched, or bring in your Letterboxd, IMDb or Goodreads history. It all stays in your browser.
- **What next.** Drop in a watchlist or a to-read export and get it ranked by score and the time you have.
- **Quick everywhere.** Pages arrive already drawn, book covers come from the site itself, and pages you have visited open offline.

</td>
  </tr>
</table>

## Where the scores come from

Every number is read from its source by `scripts/refresh/`. Nothing is typed in, and a score the pipeline cannot read stays empty.

| Source | Gives |
| --- | --- |
| **IMDb** | Ratings and votes, genres, runtimes, directors, the cast and their parts, every episode's rating |
| **Metacritic** | The critics' Metascore and the users' score, each with its count |
| **Rotten Tomatoes** | The Tomatometer and the Popcornmeter |
| **Steam** | Review scores and counts, tags, release dates, covers and trailers of games |
| **Goodreads** | Book ratings, shelves, first publication dates, new books from its genre lists |
| **MyAnimeList · AniList** | Scores of anime and manga, how many have them on their lists, and the genres and themes of manga (AniList) |
| **Wikidata · Wikipedia** | Links between sites, awards, subgenres and themes, posters and summaries |
| **TMDB · KinoCheck · YouTube** | Trailers, cast photos, release dates, age ratings, posters Wikipedia lacks |
| **TVmaze · Open Library** | Series posters, book covers |

## How it stays fresh

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/refresh-dark.webp">
  <img src=".github/readme/refresh-light.webp" width="100%" alt="Every Monday the refresh re-reads IMDb, Metacritic, Rotten Tomatoes, Steam, Goodreads and TMDB, builds and checks the site and publishes it to GitHub Pages. If a source breaks, the owner gets an email and the rest still update.">
</picture>

Every Monday a GitHub Action re-reads the sources, commits the new data and redeploys; trailers are checked every day. When a source breaks, the rest still update and the run fails on purpose, so GitHub emails the owner.

<details>
<summary><b>How each source is read</b></summary>

<br>

| Source | How |
| --- | --- |
| IMDb | The official datasets: titles, ratings, crew, principals (the billed cast, with parts) and episodes |
| Metacritic | The backend metacritic.com itself uses, matched by Wikidata link or name, then checked against the IMDb id on each title's own page; users' scores with their counts from each title's stats. Its covers stand in for games that are not on Steam |
| Rotten Tomatoes | Each title's own page, at the address Wikidata records (or RT's own address where Wikidata has none), kept only if its cast, crew or release date are the title's |
| Steam | Each game's page by name and year from the store's search, then the store's review summary from its browse API, 50 games a request, and each game's release date and videos (HLS streams, played by the trailer feed) |
| Goodreads | Genre lists for new books, and its title lookup for manga popular on MyAnimeList, then each book's own page (rating, shelves, first publication date) by its Goodreads id or ISBN |
| MyAnimeList | Its lists of anime and manga by popularity, 50 a page, and the page of a lesser-known entry; linked by Wikidata's ids, or by name with the year or the author. A series goes by its first season |
| AniList | The API its own pages read, asked only for the titles listed here |
| Wikipedia | Each article's categories, for the subgenres, themes and countries of films and series |
| Wikidata | Links between sites, and award winners: Oscars, Palme d'Or, Golden Lion, Golden Bear, BAFTA, Golden Globes, Emmys, Pulitzer, Booker, International Booker, National Book Award, Hugo, Nebula, Women's Prize, Newbery, The Game Awards, BAFTA Games, D.I.C.E., GDC and Golden Joystick |
| TMDB | Trailers (with `TMDB_API_KEY` set as a repository secret), cast photos matched by name to IMDb's cast, posters where Wikipedia has none, recent films' release dates in cinemas, on digital, on streaming services and on disc (the US's, or the film's own country's), checked daily, every film's release day and series' premiere, and age ratings (the US one, else another country's) |
| KinoCheck, YouTube | More trailers, up to two backups per title; every video in use is checked with YouTube's oEmbed each month |
| Open Library | Book covers, fetched once, shrunk to WebP and kept in `covers/`, so they load from GitHub's CDN |

Genres and themes come from one curated list, `scripts/refresh/taxonomy.mjs`, matched against Wikipedia categories for films and series ("2010s satirical films"), Steam's tags for games, Goodreads' shelves for books and AniList's genres and tags for manga.

The slow sources are re-checked a slice at a time, oldest first, so the whole catalogue is re-verified every few weeks. `scripts/refresh/health.mjs` flags a site failing most of its requests, a source answering far less often than usual, and a crawl or catalogue that shrank sharply; each run's table is in its summary.

</details>

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Source code is [MIT licensed](LICENSE). Cover art, posters, photos and scores belong to their owners; see [NOTICE.md](NOTICE.md).
