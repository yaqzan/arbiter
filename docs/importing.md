# Importing what you've watched

Any mix of these works, in any order, as often as you like. Imports fill in what's missing and never overwrite a tier, a
round or a note you set yourself. Run `python -m arbiter init` first: imports need a library of your own.

Commands here say `python`. Use the one in `.venv`, as in [INSTALL.md](../INSTALL.md).

## Your Plex token

Titles, posters and ids come from Plex's own catalog, so searching and importing need a Plex token, the key Plex gives
your account. There's no other service to sign up for.

- **On Windows**, if Plex Media Server is installed and signed in, Arbiter finds the token by itself.
- **Anywhere else**, put it in `.env` as `ARBITER_PLEX_TOKEN=...`.
  [Plex explains how to find it](https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/).

Treat the token like a password. Without one you still get everything else, and notes marked `manual` (below) import
too.

## Plex

```powershell
python -m arbiter import-plex --dry-run    # what it would add
python -m arbiter import-plex
```

It copies Plex Media Server's database file and reads the watch history from the copy, so your Plex is never changed.
That history survives a deleted library. Episodes count towards their show.

- Arbiter looks for the database where Plex keeps it by default on Windows, macOS and Linux. If yours is somewhere else,
  set `ARBITER_PLEX_DB` to the full path of `com.plexapp.plugins.library.db`.
- It has to run on the computer that has that file, or on a copy of it. Copy the `-wal` and `-shm` files next to it
  too, because recent history is in those.
- It takes in everything watched on that server, by every account.
- Anime is recognised as animation from Japan. If a title lands in the wrong contest, move it from its page. That
  deletes the rounds it had in the old one.

The Add titles page has the same import, with a button to see what it would add first.

## Obsidian, or any folder of notes

If you log what you watch as one Markdown note per title, the star ratings become your starting tiers. The file name is
the title, and the note starts like this:

```yaml
---
Type: "Film"
Status: "Finished"
Score /5: "⭐⭐⭐⭐"
Finished: 2025-03-29
---
```

| field | what it does |
|---|---|
| `Type` | `Film`, `TV`, `Anime`, `Anime Movie` or `Documentary`. Notes with anything else are skipped. |
| `Status` | Only `Finished` is imported. |
| `Score /5` | The number of ⭐ becomes the tier. Optional. |
| `Finished` | The date you watched it. It wins over Plex's date, and helps to tell a remake from the original. Optional. |

```powershell
python -m arbiter import-obsidian --path "D:\Notes\Media" --dry-run
python -m arbiter import-obsidian --path "D:\Notes\Media"
```

Set `ARBITER_OBSIDIAN_VAULT` in `.env` to leave off `--path`. Only notes directly in that folder are read, and Arbiter
never writes to them. Save them as UTF-8 without a byte order mark: a note that has one is skipped without a message.

Notes for separate seasons (`Show S01`, `Show S02`) become one show, with the average of their ratings as its tier.

### When a note can't be matched

A note is imported only when exactly one title in Plex's catalog matches its name. Putting the year in the file name,
such as `Solaris (1972)`, settles most of the rest. For the others, the dry run lists what Plex offered, and you write
the answer in `data/obsidian-overrides.json` under the note's file name:

```json
{
  "Solaris": {"year": 1972},
  "The Seventh Seal": {"query": "Det sjunde inseglet", "title": "The Seventh Seal", "year": 1957},
  "Planet Earth": {"type": "documentary"},
  "Some Short Film": {"manual": true, "year": 2019},
  "A Book I Logged": {"skip": "not something I watched"}
}
```

| key | what it does |
|---|---|
| `title` | the title Plex uses, when your note says something else |
| `query` | what to search for, when Plex only finds it under another name |
| `year` | the release year |
| `guid` | the exact Plex id (`plex://movie/...`), with no search at all |
| `type` | another contest: `film`, `tv`, `anime`, `anime movie` or `documentary` |
| `manual` | `true` adds the title from the note alone, with no poster. It needs no Plex token. Get the year right, or a later import adds it twice. |
| `skip` | leaves the note out. The value is your reason. |

## Adding titles by hand

On the **Add titles** page, search and pick the right one. It doesn't have to be in your Plex library. From the command
line, `search` prints an id for each result and `add` takes it:

```powershell
python -m arbiter search "the wire"
python -m arbiter add plex://show/<id> --type tv --tier 5 --watched
```

`--type` is `movie`, `tv`, `anime`, `anime_movie` or `documentary`. Without `--watched` the title is added for later.
