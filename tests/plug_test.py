"""Plug and play: a fresh clone runs on the example library, writes wait for `init`,
and nothing personal or machine-specific is a default."""


import pytest

from arbiter import config, db


@pytest.fixture
def no_library(tmp_path, monkeypatch):
    """No data/arbiter.db: the state of a fresh clone."""
    monkeypatch.setattr(config, 'DATA_DIR', tmp_path)
    monkeypatch.setattr(config, 'CACHE_DIR', tmp_path / 'cache')
    monkeypatch.setattr(config, 'POSTER_CACHE', tmp_path / 'cache' / 'posters')
    monkeypatch.setattr(config, 'DB_PATH', tmp_path / 'arbiter.db')
    db.close()
    monkeypatch.setattr(db, '_example_path', None)
    yield tmp_path
    db.close()


def test_init_creates_an_empty_library_and_never_overwrites(no_library):
    from arbiter import cli
    assert cli.main(['init']) == 0
    assert (no_library / 'arbiter.db').exists()
    assert not db.using_example()
    assert db.one('SELECT COUNT(*) c FROM items')['c'] == 0
    assert cli.main(['init']) == 1
