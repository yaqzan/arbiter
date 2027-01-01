"""The network is the only credential: anyone can read, only a tailnet peer writes.

A stranger here is anything that isn't 100.64.0.0/10, and that includes loopback,
because the public Cloudflare tunnel arrives on loopback.
"""

import os
import re
from pathlib import Path

import pytest

from arbiter import api, config

STRANGER = '127.0.0.1'
PEER = '100.101.102.103'
MUTATING = {'POST', 'PUT', 'PATCH', 'DELETE'}


@pytest.fixture
def app(make_item, monkeypatch):
    monkeypatch.setattr(config, 'TRUST_TAILNET', True)
    monkeypatch.setattr(config, 'OPEN_ACCESS', False)
    first = make_item('movie', 'Heat', tier=5)
    make_item('movie', 'Ronin', tier=4)
    make_item('movie', 'Thief', tier=4)
    from arbiter import db
    db.execute("UPDATE items SET notes = 'my private note' WHERE id = ?", (first,))
    application = api.create_app()
    application.config['first_id'] = first
    return application


def client_from(app, address):
    client = app.test_client()
    client.environ_base['REMOTE_ADDR'] = address
    return client


def concrete(rule, item_id):
    """A real URL for a Flask rule: every `<int:x>` becomes an existing id."""
    return re.sub(r'<[^>]+>', str(item_id), rule)


def mutation_routes(app):
    out = []
    for rule in app.url_map.iter_rules():
        if not rule.rule.startswith('/api/'):
            continue
        for method in sorted(rule.methods & MUTATING):
            out.append((method, rule.rule))
    return out


def test_every_mutation_is_refused_to_a_stranger(app):
    routes = mutation_routes(app)
    # Guard against the enumeration silently finding nothing.
    assert len(routes) >= 9, routes
    client = client_from(app, STRANGER)
    for method, rule in routes:
        url = concrete(rule, app.config['first_id'])
        response = client.open(url, method=method, json={'type': 'movie'})
        assert response.status_code == 403, (method, url, response.status_code)


def test_a_stranger_never_sees_my_notes(app):
    first = app.config['first_id']
    stranger = client_from(app, STRANGER)
    assert 'notes' not in stranger.get(f'/api/items/{first}').get_json()
    listed = stranger.get('/api/items?type=movie').get_json()['items']
    assert listed and all('notes' not in i for i in listed)
    board = stranger.get('/api/rank/leaderboard?type=movie').get_json()['items']
    assert all('notes' not in i for i in board)
    mine = client_from(app, PEER).get(f'/api/items/{first}').get_json()
    assert mine['notes'] == 'my private note'


@pytest.mark.parametrize('header', ['X-Forwarded-For', 'X-Real-IP',
                                    'CF-Connecting-IP', 'Forwarded'])
def test_a_forged_header_from_loopback_is_still_a_stranger(app, header):
    value = f'for={PEER}' if header == 'Forwarded' else PEER
    client = client_from(app, STRANGER)
    first = app.config['first_id']
    response = client.patch(f'/api/items/{first}', json={'tier': 1},
                            headers={header: value})
    assert response.status_code == 403
    health = client.get('/api/health', headers={header: value}).get_json()
    assert health['authed'] is False


def test_another_website_cannot_write_from_a_tailnet_browser(app, monkeypatch):
    """Security, 2026-12-25: the peer address alone let any page open on a tailnet device
    post changes, and a wildcard CORS header let it read the replies."""
    monkeypatch.setattr(config, 'tailscale_ip', lambda: '100.80.0.1')
    monkeypatch.setattr(config, 'tailnet_name', lambda: 'box.tail0.ts.net')
    url = f'/api/items/{app.config["first_id"]}'

    def patch(origin, **headers):
        return client_from(app, PEER).patch(
            url, json={'tier': 3}, base_url='http://100.80.0.1:5002',
            headers={**({'Origin': origin} if origin else {}), **headers})

    for origin in ('https://evil.example', 'null', 'http://100.80.0.1:9999',
                   'http://arbiter.evil.example', 'http://localhost:5180'):
        response = patch(origin)
        assert response.status_code == 403, origin
        assert 'Access-Control-Allow-Origin' not in response.headers
    # A hostile name pointed at this machine: Host and Origin agree, and it's still foreign.
    assert patch('http://evil.example:5002', Host='evil.example:5002').status_code == 403
    for origin in (None, 'http://100.80.0.1:5002', 'http://127.0.0.1:5002', 'http://box:5002',
                   'http://box.tail0.ts.net:5002', 'http://arbiter',
                   'https://arbiter.tail0.ts.net'):
        assert patch(origin).status_code == 200, origin
    # The dev server only counts while ARBITER_OPEN is on.
    monkeypatch.setattr(config, 'OPEN_ACCESS', True)
    assert patch('http://localhost:5180').status_code == 200


def test_a_foreign_name_pointed_at_this_machine_is_a_visitor(app, monkeypatch):
    """Security, 2027-01-01: a hostile site could point its own name at this machine's tailnet
    address, and a tailnet browser then let its page read my notes and the private routes."""
    monkeypatch.setattr(config, 'tailscale_ip', lambda: '100.80.0.1')
    monkeypatch.setattr(config, 'tailnet_name', lambda: 'box.tail0.ts.net')
    peer = client_from(app, PEER)

    def seen(host):
        item = peer.get(f'/api/items/{app.config["first_id"]}', headers={'Host': host})
        private = peer.get('/api/rank/set?type=movie', headers={'Host': host})
        return 'notes' in item.get_json(), private.status_code

    for host in ('evil.example', 'evil.example:5002', 'arbiter.evil.example',
                 'box.evil.example:5002', 'localhost.evil.example'):
        assert seen(host) == (False, 403), host
    for host in ('100.80.0.1:5002', '127.0.0.1:5002', 'localhost:5002', 'box:5002',
                 'BOX.tail0.ts.net:5002', 'arbiter', 'arbiter.tail0.ts.net'):
        assert seen(host) == (True, 200), host


def test_a_web_path_never_reaches_the_disk_outside_the_built_app(app, monkeypatch, tmp_path):
    """Security, 2026-12-22: `/C:/...` or `/\\\\host\\share` replaced the base folder, so a visitor
    could test for any file and make Windows offer its password hash to a share they own."""
    public = client_from(app, '127.0.0.1')
    dist = tmp_path / 'dist'
    dist.mkdir()
    (dist / 'index.html').write_text('app page')
    (dist / 'app.js').write_text('asset')
    outside = tmp_path / 'outside.txt'
    outside.write_text('x')
    monkeypatch.setattr(config, 'FRONTEND_DIST', dist)
    checked = []
    real = os.path.isfile
    monkeypatch.setattr(os.path, 'isfile', lambda p: checked.append(str(p)) or real(p))
    monkeypatch.setattr(Path, 'is_file', lambda self: checked.append(str(self)) or real(self))
    for path in (outside.as_posix(), '%5C%5Chost.invalid%5Cshare%5Cx', '..%5Coutside.txt'):
        assert public.get('/' + path).data == b'app page', path
    assert [p for p in checked if 'outside' in p or 'host.invalid' in p] == []
    assert public.get('/app.js').data == b'asset'
