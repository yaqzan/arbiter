"""Who gets to change anything.

There is exactly one answer: a request that arrived from a tailnet peer. No
passphrase, no session, no token. The TCP peer address is the whole of it. Two
checks then keep other websites' pages out of my browser: a request to a name that
isn't Arbiter's is a visitor (`own_host`), and a write sent by another site's page is
refused (`own_origin`).

The public site still shows my library, leaderboards and round history, read
only. Rating, tiers, adding, importing and every other write need a peer
address, and there is no second way to get one. The same model as Spice.

`X-Forwarded-For` is never consulted and must never be. This app is reachable
through a public Cloudflare tunnel at the same moment it is reachable on the
tailnet, so a header claiming a 100.x address would hand every stranger on the
internet a peer's privileges.
"""

from __future__ import annotations

import ipaddress

from . import config

# Tailscale hands every node an address in this range (RFC 6598 shared address
# space). It is the tailnet's own block, and nothing routes into it from the
# public internet.
TAILNET = ipaddress.ip_network('100.64.0.0/10')


def from_tailnet(remote_addr: str) -> bool:
    """Did this request arrive from a tailnet peer?

    Judged on the TCP peer address only. Requests through the public tunnel
    reach the app over loopback (cloudflared runs on this machine), so they
    present as 127.0.0.1 and are strangers, exactly like anyone else out there.
    """
    if not config.TRUST_TAILNET or not remote_addr:
        return False
    try:
        return ipaddress.ip_address(remote_addr) in TAILNET
    except ValueError:
        return False


def is_open() -> bool:
    """The development hatch, off unless `ARBITER_OPEN=1`.

    With the peer address as the only credential, a laptop running the Vite dev
    server against a loopback API could never make a write, so the owner side of
    the app could not be built or tried out. It is an environment variable rather
    than a stored setting so a click can't leave it on, it defaults off, and
    `serve()` prints a warning whenever it is on.
    """
    return config.OPEN_ACCESS


def _machine_hosts() -> set:
    """The names and addresses of this machine, which the app serves on its own port."""
    machine = config.tailnet_name()
    return {h for h in ('127.0.0.1', 'localhost', config.tailscale_ip(), machine,
                        machine.partition('.')[0]) if h}


def _node_hosts() -> set:
    """The names of the node in ops/tailscale, on the default ports."""
    node = config.TAILNET_NODE
    domain = config.tailnet_name().partition('.')[2]
    return {node, f'{node}.{domain}'} if domain else {node}


def own_host(host) -> bool:
    """Was this request addressed to Arbiter by one of its own names?

    A hostile site can point its own domain at this machine's tailnet address. A
    browser on the tailnet then treats Arbiter as part of that site and lets its page
    read the answers. The peer address can't show it; the name asked for can.
    """
    name = str(host or '').partition(':')[0].lower().rstrip('.')
    # The addresses first: looking up the machine's name can start a program.
    return (name in ('127.0.0.1', 'localhost', config.TAILNET_NODE, config.tailscale_ip())
            or name in _machine_hosts() | _node_hosts())


def own_origin(origin, port) -> bool:
    """Was this write sent by Arbiter's own pages, or by something that isn't a browser?

    The peer address says which device a request came from, not which web page on it.
    Without this, any site open in a browser on the tailnet could post changes here.
    Browsers put `Origin` on every write and a page can't alter it; scripts send none.

    Compared with a fixed list, never with the `Host` header: a hostile site can point
    its own name at this machine, and then the two match.
    """
    if origin is None:
        return True
    suffix = '' if str(port) == '80' else f':{port}'   # browsers leave the default port out
    allowed = {f'http://{host}{suffix}' for host in _machine_hosts()}
    allowed |= {f'{scheme}://{name}' for scheme in ('http', 'https') for name in _node_hosts()}
    if is_open():
        # The Vite dev server proxies /api here and passes the page's Origin on.
        allowed |= {'http://127.0.0.1:5180', 'http://localhost:5180'}
    return origin in allowed


def authorised(remote_addr: str, host) -> bool:
    """The single gate the API asks. Everything else is a stranger."""
    return is_open() or (from_tailnet(remote_addr) and own_host(host))
