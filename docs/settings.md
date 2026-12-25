# Settings

Every setting is optional. Copy [`.env.example`](../.env.example) to `.env` in the repo folder and fill in what applies
to you, then restart the server. Environment variables with the same names win over the file.

| setting | default | what it does |
|---|---|---|
| `ARBITER_HOST`, `ARBITER_PORT` | `127.0.0.1`, `5002` | Where the server listens. |
| `ARBITER_TRUST_TAILNET` | `1` | `1` lets your Tailscale network make changes. `0` makes the site read only for everyone. |
| `ARBITER_TAILSCALE_IP` | found automatically | This computer's Tailscale address, if the `tailscale` command can't be run. Then open the site at that address: changes made at the computer's name are refused. |
| `ARBITER_OPEN` | off | `1` lets every caller make changes. Ignored in `.env`. Read [access.md](access.md) before you use it. |
| `ARBITER_PUBLIC_ORIGIN` | none | Your public address. It is only shown when the server starts. |
| `ARBITER_DATA_DIR` | `data/` | The folder for your library, cache and backups. |
| `ARBITER_DB` | `arbiter.db` in that folder | The library file itself. |
| `ARBITER_PLEX_DB` | Plex's usual place | Plex Media Server's database. See [importing.md](importing.md). |
| `ARBITER_PLEX_TOKEN` | found automatically on Windows | Your Plex token. |
| `ARBITER_OBSIDIAN_VAULT` | none | The folder with your media notes. |
| `ARBITER_OBSIDIAN_OVERRIDES` | `obsidian-overrides.json` in the data folder | Your answers for notes that can't be matched. |
| `ARBITER_RADARR_URL`, `ARBITER_RADARR_KEY` | none | Radarr, for the "on disk" badge. |
| `ARBITER_SONARR_URL`, `ARBITER_SONARR_KEY` | none | Sonarr, for the same badge. |
| `ARBITER_ARR_SECRETS` | none | A JSON file that holds both keys, in place of the two `_KEY` settings. `.env.example` shows its shape. |

Radarr and Sonarr only add a badge to titles you have on disk. They can run on another computer: use an address this one
can reach. If they're down or not set, nothing else changes.
