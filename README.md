# Arbiter

Arbiter ranks everything you've watched. It shows you six titles at a time, you put them in order, and it works out a
score for every title from your answers. Films, TV, anime, anime films and documentaries are ranked separately.

- **Order six at a time.** Click them best to worst. Ties are allowed.
- **See the whole collection on one page.** Five shelves, one for each tier from 1 to 5, with every title numbered by
  its score.
- **Catch the ones you rated wrong.** When a title keeps landing outside its tier, Arbiter points it out and you decide.
- **Bring in what you've already watched.** It can read your Plex watch history and star ratings from Obsidian notes,
  and you can search for anything else.
- **Publish it if you like.** Everyone can look, and only your own devices can change anything.

You need Python 3.11 or newer and Node 18 or newer. It runs on your own computer and costs nothing. Searching for titles
and importing need a Plex account. The sample library doesn't.

Mine is at https://arbiter.yaqzan.dev, read only.

## Install

**Have an agent do it.** Give this to Claude Code, or any coding agent that can run commands on your computer:

```text
Install Arbiter from https://github.com/yaqzan/arbiter on this computer. Clone it, then follow
INSTALL.md from the top. Run the check at the end of each step, and stop to ask me where it says to.
```

**Or do it yourself.** In PowerShell:

```powershell
git clone https://github.com/yaqzan/arbiter
cd arbiter
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
.\.venv\Scripts\python.exe -m arbiter serve
```

Open http://127.0.0.1:5002 and you'll see a sample library of 28 well-known titles with a few rounds already ranked. It
is read only. [INSTALL.md](INSTALL.md) covers starting your own library, being allowed to change it, Plex, Obsidian and
hosting, plus the commands for macOS and Linux.

## Using it

| page | what it's for |
|---|---|
| **The wall** | Home. One shelf per tier, best first. Titles that look misfiled are listed at the top. Click a title for its history, or to change its tier or archive it. |
| **Rank** | Six titles to order, starting with the ones ranked least, until every title has had four rounds. |
| **New** | Titles that arrived since you set up, one at a time: pick where each belongs among up to five you already know. |
| **Past rounds** | Every round you've ranked. Fix a wrong click here and the scores follow. |
| **All titles** | A plain list to search, sort and set tiers in, archived titles included. |
| **Add titles** | Search for a title, or import from Plex. |

On the Rank page, click a title to place it next, `Shift`+click to tie, or drag it to an exact spot. `Backspace` takes
one back, `S` skips the six, and `Z` undoes the last round. The round is saved when the last title is placed.

The tier is your own rating from 1 to 5, and it gives a title its starting score. You can leave it blank: the title then
starts in the middle and the rounds decide.

There are a few commands too. With `.\.venv\Scripts\python.exe` in place of `python`:

```powershell
python -m arbiter stats                   # progress in each contest
python -m arbiter top anime --limit 20    # a leaderboard in the terminal
python -m arbiter purge-history <id>      # what wiping one title's rounds would delete; --apply does it
```

## Who can change things

**Requests from your [Tailscale](https://tailscale.com) network can change things. Everyone else can only look.**
Tailscale is a free private network between your own devices. There is no password and no login page.

- **With Tailscale**, open the address that `serve` prints, on any of your devices. At `127.0.0.1` the site is read
  only, even for you.
- **Without Tailscale**, set `ARBITER_OPEN=1` when you start the server. Everyone who can reach it can then change
  everything, so it is only for a server that nobody else can reach.
- **Never use `ARBITER_OPEN=1` on a server with a public tunnel.** Visitors from the internet would be able to change
  and delete your rankings.

[docs/access.md](docs/access.md) explains how the check works and what visitors can see.

## Your data

| where | what's in it |
|---|---|
| `data/` | your library (`arbiter.db`), cached title details, backups, and your answers for the Obsidian import |
| `.env` | your settings, including your Plex token if you set one |
| `ops/cloudflared-config.yml` | your tunnel, if you have one |

All of it is gitignored, and pulling updates never touches it. To back up the library, stop the server and copy every
file in `data/` that starts with `arbiter.db`: your latest rounds can be in the `-wal` file next to it. Imports only
fill in what's missing. A tier, a ranking or a note you set yourself is never overwritten.

## How it works

Star ratings drift: give three films an 8 over three years and you stop knowing which one you liked most. Putting a few
titles in order is easier to answer honestly, and it says more. One ordering of six carries about seven times as much
information as picking a winner from two.

After every round Arbiter goes back over all your rounds and finds the scores that fit them best (a Bradley-Terry
model). It also tracks how sure it is of each score, so a title is only called misfiled when there's enough evidence.
Even so, about one in six of those is a false alarm, which is why nothing moves on its own.

Settings are optional and go in `.env`: see [docs/settings.md](docs/settings.md).

```text
arbiter/      the server and the scoring (Python, Flask, SQLite)
frontend/     the site (React, TypeScript, Vite)
examples/     the sample library, and an example of the Obsidian answers file
docs/         who can change things, importing, settings
ops/          tunnel and Tailscale examples, the Windows watchdog
tests/        python -m pytest tests -q
```

I build this with coding agents. [AGENTS.md](AGENTS.md) is where they start, and the docs in `.claude/` are the
project's memory.

## License

MIT. See [LICENSE](LICENSE).
