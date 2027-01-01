# Who can change things

A request that comes from your Tailscale network can change things. Every other request can only look.

| anyone can see | only your Tailscale network can |
|---|---|
| the wall, the list of titles and the round history | rank, set tiers, move, archive, fix or undo a round |
| each title's score and its comparisons | see your notes on a title and the "on disk" badge |
| | search for titles, add them, run an import |

The pages don't show visitors when you watched something, but the API still sends those dates to anyone who asks for
them.

## How it decides

- **It checks the network address the connection came from.** Tailscale gives each device an address in `100.64.0.0/10`,
  and nothing on the public internet can connect from there. Headers such as `X-Forwarded-For` are ignored, because
  anyone can write them.
- **`127.0.0.1` counts as a visitor.** A tunnel or proxy running on the same computer connects from `127.0.0.1`, so
  everybody who arrives through your public address looks like that. It also means that opening
  `http://127.0.0.1:5002` on the computer itself gives you the read-only site.
- **It listens on two addresses only**: `127.0.0.1`, and the computer's Tailscale address when there is one. Other
  devices on your home network can't connect at all.
- **Your public address is always read only**, even from a phone that has Tailscale on, because that traffic goes
  through the tunnel. Make changes at the Tailscale address.
- **Another website can't use your browser to make changes.** Browsers say which site a change came from. The server
  refuses it unless that site is Arbiter itself: `127.0.0.1`, the Tailscale address or name on the server's port, or
  the `arbiter` name from `ops/tailscale`. Scripts and command-line tools don't send this, so they still work.
- **Another website can't use your browser to read your side either.** A site can point its own name at your computer's
  Tailscale address. A request for a name that isn't Arbiter's own (the same list) gets the read-only site, so a custom
  domain or hosts entry you point at it is read only too.
- **The server enforces it.** The site hides the New, Rank and Add pages and the edit buttons from visitors, and the
  server refuses the requests behind them. A new API route is private until it is added to the public list in
  [`arbiter/api.py`](../arbiter/api.py).

Everyone on your Tailscale network can make changes, including people you've shared the computer with. So can any
program or Docker container on the computer itself, through its Tailscale address. Set `ARBITER_TRUST_TAILNET=0` in
`.env` to make the site read only for all of them, you included.

## With Tailscale

Start the server normally. It prints the address to use, which works from this computer and from your other devices:

```text
Arbiter on http://127.0.0.1:5002   (read only unless you are on the tailnet)
Arbiter on http://100.x.y.z:5002   <- changes are made here
  tailnet: http://<machine>.<tailnet>.ts.net:5002
```

If Tailscale isn't connected yet, the server keeps trying every ten seconds and the address appears by itself.

For a shorter address, [`ops/tailscale/docker-compose.yml`](../ops/tailscale/docker-compose.yml) puts the site at
`http://arbiter` with a small Tailscale node in Docker. The steps are at the top of that file. Everything that comes
through that node can make changes, so never turn on Tailscale Funnel for it. To use a name other than `arbiter`,
change it in that file and in `TAILNET_NODE` in [`arbiter/config.py`](../arbiter/config.py), or changes made there
are refused.

## Without Tailscale

Nobody can change anything through the site, you included, until you start the server with `ARBITER_OPEN=1`:

```powershell
$env:ARBITER_OPEN = '1'
.\.venv\Scripts\python.exe -m arbiter serve
```

```bash
ARBITER_OPEN=1 .venv/bin/python -m arbiter serve
```

This turns the address check off. Whoever can reach the server can change everything, and that includes other programs
on the computer. Web pages from other sites are still refused. So:

- **Never set it on a server with a public tunnel or a reverse proxy.** Visitors arrive from `127.0.0.1`, the same as
  you, and could change and delete your rankings.
- Never combine it with `--host 0.0.0.0` or another address your network can reach.
- Set it for the one window you start the server in. It is ignored in `.env` on purpose, so that it can't be left on by
  accident.

While it's on, `serve` prints a warning, and `/api/health` says `authed: true` with `via_tailnet: false`.
