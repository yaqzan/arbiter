# Ops: the live service

Renamed from Curator on 2026-09-23; the cutover is finished. Two leftovers are
deliberate: the cloudflared tunnel is still named `curator`, and
`curator.yaqzan.dev` 301s to `arbiter.yaqzan.dev` (Cloudflare redirect rule).

- Registered in `C:\Development\server.ps1` as `arbiter` = `arbiter-api` +
  `arbiter-tunnel`. The api entry runs `python -u -m arbiter serve` from this folder;
  its process matcher keys on `-m arbiter` **plus `serve`**, so import/stats/top
  runs aren't mistaken for a stale server.
- Own locally-managed cloudflared tunnel (`run curator`), config at
  `ops/cloudflared-config.yml` (gitignored; the public copy is
  `cloudflared-config.example.yml`), `arbiter.yaqzan.dev` -> `http://127.0.0.1:5002`.
  Own tunnel because `trading-api` is dashboard-managed and cannot be extended from
  config. Global rule: `--config` + tunnel UUID, `--overwrite-dns` to fix a bad
  record; ~30s of edge 502s after a connector restart is normal.
- App and tunnel are restarted by this machine's shared "Sites Watchdog" task
  (`C:\Development\Spore\ops\sites_watchdog.ps1`, every 5 min; its row names the `curator` tunnel).
  `ops/windows/watchdog.ps1` is for anyone running Arbiter alone: don't register it here.
- Storage: `data/arbiter.db` (SQLite, WAL). Backup = SQLite's backup API, or copy the
  file with `-wal`/`-shm` while the server runs. Pre-import backups go in
  `data/backups/`, cache in `data/cache/`, purge backups in `data/purges/`.
- **Access (see [`access.md`](access.md)).** `serve` binds 127.0.0.1:5002 (where
  the tunnel lands, read only) and the Tailscale IP on the same port (writes). I
  edit at `http://<machine>.<tailnet>.ts.net:5002`; `serve` prints the real one.
  server.ps1 needs no `--host`: the launch line stays as it is. Never add
  `ARBITER_OPEN` to it. If Tailscale is not up when the service starts (a
  reboot), `api._serve_tailnet` keeps trying every 10 s, so the way in appears by
  itself.
- **Friendly name: `http://arbiter`** (also `https://arbiter.<tailnet>.ts.net`). A
  Tailscale node in Docker plus a Caddy relay, `ops/tailscale/docker-compose.yml`, same
  idea as Vesper's. The relay is needed because Tailscale's own proxy dials outside the
  tailnet and hangs on the app's address. `ARBITER_UPSTREAM` (gitignored
  `ops/tailscale/.env`) must be the app's **tailnet** address, never loopback: that is
  where the public tunnel lands, so I would be read only. Never turn on Funnel for it.
  Docker down: use the `<machine>:5002` address. First sign-in: the steps at the top of the
  compose file.
  Not a `.dev` name on Caddy: that needs a DNS-01 certificate, and Smart App Control
  blocks the Caddy build that can get one.
- After a change: `npm --prefix frontend run build` for the SPA (served from
  disk, so it is live at once; to try a build first use `npx vite build --outDir`),
  restart `arbiter-api` for Python, before the build when a page needs a new route. Check `/api/health`: `authed` is false on
  `http://127.0.0.1:5002` and the public hostname, true on the tailnet address, and a
  PATCH through the public hostname must 403.
- Settings in the gitignored root `.env` (public origin, Obsidian vault path).
  Plex token from the registry. Radarr/Sonarr run on another machine and are not
  configured here, so the badge is off.

## Catching up the library

Nothing imports on a schedule; new watches only arrive when these run. Plex first, so
its anime-film / documentary filing is in place before the vault adds tiers. Neither
changes a filed tier. Back up first.

```powershell
py -3.11 -m arbiter import-plex
py -3.11 -m arbiter import-obsidian
```
