# Installing Arbiter

Written so that a coding agent can follow it from top to bottom, and a person can too. Each step ends with a check.
Don't go on until it passes.

**If you are an agent, first:**

- Work in the folder you cloned. Everything personal belongs in `data/` and `.env`, which are gitignored. Don't put the
  user's details in tracked files.
- `AGENTS.md` is for changing the code. Parts of it, and of the docs in `.claude/`, describe the author's own computer,
  so don't run its commands here.
- **Ask user** marks a step that needs their login, their choice or their hands. Do the rest without asking.
- Never start the server with `--host 0.0.0.0`. Never set `ARBITER_OPEN=1` on a server that a tunnel, a proxy or another
  person can reach: it lets every visitor change and delete everything.
- Commands are for PowerShell, run from the repo folder. On macOS and Linux, create the environment with
  `python3 -m venv .venv` and write `.venv/bin/python` instead of `.\.venv\Scripts\python.exe`.
- If PowerShell says that running scripts is disabled, write `npm.cmd` instead of `npm`.

Steps 1 to 4 give a library you can rank. The rest are optional, in any order.

## 1. Check what's there

| need | check | if it's missing |
|---|---|---|
| Python 3.11 or newer | `python --version` | https://www.python.org/downloads/ |
| Node 18, or 20 and newer | `node --version` | https://nodejs.org/ |
| Git | `git --version` | https://git-scm.com/downloads |
| Tailscale (optional) | `tailscale version` | Not needed. Step 4 covers both cases |
| Plex (optional) | | Not needed until step 5 |

I run it on Windows. The app is plain Python and should run anywhere, but the scripts in `ops/windows/` are for Windows
only.

**Check:** the first three print a version that is new enough.

## 2. Install and start

```powershell
git clone https://github.com/yaqzan/arbiter
cd arbiter
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
.\.venv\Scripts\python.exe -m pytest tests -q
.\.venv\Scripts\python.exe -m arbiter serve
```

The last command keeps running: that is the server. Leave it open, or start it in the background. npm may warn about
install scripts or an audit. Neither stops the build.

**Check:** the tests end in `passed`, and `Invoke-RestMethod http://127.0.0.1:5002/api/health` answers `status: ok`,
`example: True`, `items: 28` and `authed: False`. http://127.0.0.1:5002 shows the sample library, marked read only.

Port 5002 taken? Put a line `ARBITER_PORT=<n>` in a file called `.env` in the repo folder, start the server again, and
use that number in every address below.

## 3. Start your own library

Stop the server. **Ask user** which one they want:

```powershell
.\.venv\Scripts\python.exe -m arbiter init               # empty, for importing or adding their own titles
.\.venv\Scripts\python.exe -m arbiter init --examples    # with the 28 sample titles, to try ranking right away
```

This creates `data/arbiter.db`. It never touches a library that is already there. To start over, stop the server, move
every `data/arbiter.db*` file somewhere safe, and run `init` again.

**Check:** `.\.venv\Scripts\python.exe -m arbiter stats` starts with the path of `arbiter.db`, with no
`not created yet` after it.

## 4. Be allowed to change it

Arbiter has no login. Requests from the user's Tailscale network can change things, and everyone else can only look. At
`127.0.0.1` everyone counts as a visitor, the user included. [docs/access.md](docs/access.md) says why.

**If this computer has Tailscale**, start the server again as before:

```powershell
.\.venv\Scripts\python.exe -m arbiter serve
```

It prints a second address, marked `changes are made here`, and a name for it ending in `.ts.net`. The user opens that
one, on this computer or on any of their other Tailscale devices.

**If it doesn't**, start the server with the check turned off:

```powershell
$env:ARBITER_OPEN = '1'
.\.venv\Scripts\python.exe -m arbiter serve
```

On macOS and Linux that is `ARBITER_OPEN=1 .venv/bin/python -m arbiter serve`. The user opens http://127.0.0.1:5002. Set
it again each time you start the server: it is ignored in `.env` on purpose. With it on, anyone who can reach the server
can change everything, so don't do step 8 while it is set.

**Check:** `/api/health`, at the address the user will open, says `authed: True` and `example: False`. The site shows a
**Rank** button and no "read only" mark.

With `init --examples` they can rank now. With an empty library, add titles with step 5, 6 or 7.

## 5. Optional: import from Plex

This needs Plex Media Server on this computer, and it reads everything that was watched on it, by every account. It
works on a copy of Plex's database, so Plex itself is never changed.

On Windows, Arbiter finds the account's token by itself when Plex Media Server is signed in. Anywhere else, **ask user**
to add a line `ARBITER_PLEX_TOKEN=<their token>` to `.env` themselves, using
[Plex's instructions](https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/). It is
as good as a password, so don't ask them to paste it in the chat.

```powershell
.\.venv\Scripts\python.exe -m arbiter import-plex --dry-run
```

**Check:** it prints `watched movies` and `watched episodes`, and ends with `DRY RUN` and a list of titles they
recognise. If it says the database was not found, set `ARBITER_PLEX_DB` in `.env` to the full path of
`com.plexapp.plugins.library.db`.

Show the user the numbers. If they agree, run it without `--dry-run`:

```powershell
.\.venv\Scripts\python.exe -m arbiter import-plex
```

**Check:** it ends with `created` and a number, and `.\.venv\Scripts\python.exe -m arbiter stats` shows titles in each
contest.

## 6. Optional: import a folder of notes

For someone who logs what they watch as one Markdown note per title, in Obsidian or anywhere else, with a star rating.
[docs/importing.md](docs/importing.md#obsidian-or-any-folder-of-notes) shows the fields a note needs. Matching notes to
titles needs the Plex token from step 5, though not a Plex server.

**Ask user** for the folder, then:

```powershell
.\.venv\Scripts\python.exe -m arbiter import-obsidian --path "<their folder>" --dry-run
```

**Check:** `notes read` is the number of notes in the folder, and `to import` is close to the number of films and shows
among them. Notes listed as `NOT imported` need an answer in `data/obsidian-overrides.json`:
[how to write one](docs/importing.md#when-a-note-cant-be-matched). Run it again until the user is happy with what's
left, then once without `--dry-run`.

## 7. Optional: add titles by hand

The user can do this on the **Add titles** page: search, then **I've seen it**. It needs the Plex token from step 5. If
they give you a list instead, find each title's id and add it:

```powershell
.\.venv\Scripts\python.exe -m arbiter search "the wire"
.\.venv\Scripts\python.exe -m arbiter add plex://show/<id> --type tv --tier 5 --watched
```

`--tier` is their own rating from 1 to 5. Leave it out if they didn't give one.

**Check:** `add` prints `created` with the title and its year. If the year is wrong, you picked a different title.

## 8. Optional: publish it, read only

It needs a domain on Cloudflare and `cloudflared`. **Ask user** first: this puts their rankings on the open internet,
and anyone can see every title, score and round. The pages hide the dates things were watched, but the site's API gives
them to anyone who asks. The user will only be able to make changes over Tailscale (step 4).

1. Close every server that was started with `ARBITER_OPEN=1`. In a new window, start it without:

   ```powershell
   Remove-Item Env:ARBITER_OPEN -ErrorAction SilentlyContinue
   .\.venv\Scripts\python.exe -m arbiter serve
   ```
2. Check the lock **before** the site is reachable. The tunnel connects from `127.0.0.1`, so this is what a stranger
   gets. It must print `403`. If it prints anything else, stop here:

   ```powershell
   curl.exe -s -o NUL -w "%{http_code}" -X POST http://127.0.0.1:5002/api/rank/refit
   ```
3. **Ask user** to run `cloudflared tunnel login`, which opens their browser. Then `cloudflared tunnel create arbiter`.
4. Copy `ops/cloudflared-config.example.yml` to `ops/cloudflared-config.yml`. Fill in the tunnel id, the path to its
   credentials file, and the name they want, such as `arbiter.example.com`.
5. `cloudflared tunnel --config ops/cloudflared-config.yml route dns <tunnel-id> arbiter.example.com`, then
   `cloudflared tunnel --config ops/cloudflared-config.yml run arbiter`, which keeps running.

**Check:** `https://arbiter.example.com/api/health` says `authed: false`, and the command from point 2 prints `403` for
`https://arbiter.example.com/api/rank/refit` too.

## 9. Optional: keep it running on Windows

A scheduled task that looks every five minutes and starts the server, and the tunnel from step 8 if there is one, when
they are down. The task starts the server without `ARBITER_OPEN`, so without Tailscale the site it runs is read only.

First tell it which Python to use, then stop the server and try the script by hand. It waits about 20 seconds:

```powershell
Remove-Item Env:ARBITER_OPEN -ErrorAction SilentlyContinue
"@{ Python = '$((Resolve-Path .\.venv\Scripts\python.exe).Path)' }" | Set-Content ops\windows\watchdog.local.psd1
powershell -ExecutionPolicy Bypass -File ops\windows\watchdog.ps1
Get-Content ops\windows\logs\watchdog.log -Tail 1
```

**Check:** the last line says `app=True`. If you use another port, add `; Port = <n>` after the Python path,
inside the braces.

Then register it. **Ask user** first, since it changes their computer outside this folder:

```powershell
powershell -ExecutionPolicy Bypass -File ops\windows\install-tasks.ps1
```

**Check:** it prints `Registered task: Arbiter Watchdog`. Run from a window opened as administrator, it also starts at
logon. Otherwise it starts within five minutes of it.

## Updating

```powershell
git pull
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
```

Restart the server. The library is brought up to date when it starts.

## Removing it

1. If you did step 9: `Unregister-ScheduledTask -TaskName 'Arbiter Watchdog' -Confirm:$false`
2. Stop the server, and `cloudflared` if it is running for Arbiter.
3. If you did step 8, `cloudflared tunnel delete arbiter`, and remove the name from the domain's DNS in Cloudflare.
4. Delete the folder. **Ask user** first: `data/` inside it holds their library and every round they ranked, and there
   is no other copy.

The only things left outside the folder are small sample files called `arbiter-example-*.db` in the temp folder.
