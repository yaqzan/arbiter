"""The Obsidian media log: parsing it, and resolving its titles against Plex.

The thing being defended here is that **a note only ever becomes a catalog row
when the film is actually pinned down**. A vault note carries a real star rating,
so a wrong match does not just add a wrong title — it files a human judgement
against it, and nothing downstream can tell that the judgement is about a
different film.
"""

from arbiter import catalog
from arbiter.sources import obsidian


def write_note(folder, name, **fields):
    lines = ['---'] + [f'{k.replace("_", " ")}: "{v}"' for k, v in fields.items()] + ['---']
    (folder / f'{name}.md').write_text('\n'.join(lines), encoding='utf-8')


def hit(title, year, kind='movie'):
    return {'title': title, 'year': year, 'type': kind,
            'guid': f'plex://movie/{title}-{year}', 'rating_key': str(year)}


# ── reading the vault ────────────────────────────────────────────────────────


# ── seasons collapse into one series ─────────────────────────────────────────


def test_films_are_never_collapsed_into_each_other(tmp_path):
    # Three films of one arc, not three seasons of one show.
    for numeral in ('I - Blue', 'II - White', 'III - Red'):
        write_note(tmp_path, f'Three Colours {numeral}',
                   Type='Anime Movie', Status='Finished', **{'Score /5': '⭐️⭐️⭐️⭐️'})
    entries, _ = obsidian.read_vault(tmp_path)
    assert len(entries) == 3


# ── resolving a title against Plex ───────────────────────────────────────────

def entry(title, **kwargs):
    base = {'title': title, 'note': title, 'query': title, 'match': title,
            'media_type': 'movie', 'tier': 4, 'asserted_year': None,
            'watch_year': None, 'guid': None}
    base.update(kwargs)
    return base


def test_two_films_of_that_name_resolve_to_NOTHING():
    """The whole point. `Solaris` names two films; Discover's top hit need not
    be the one you saw, and a plausible wrong answer here is worse than none."""
    found, why, candidates = catalog.resolve_obsidian_entry(
        entry('Solaris'), search=lambda q, limit: [hit('Solaris', 2002), hit('Solaris', 1972)])
    assert found is None and why == 'ambiguous'
    assert len(candidates) == 2          # both handed back for a human


# ── what an import is allowed to change ──────────────────────────────────────

def test_a_star_rating_fills_a_blank_tier_but_never_replaces_a_filed_one(temp_db):
    """`_REFRESHABLE` keeps `tier` out of an import's reach; the one exception is
    a tier that is NULL, which is a gap rather than a judgement. This is what
    lets a vault full of ratings seed a catalog that had almost no tiers filed."""
    blank, _ = catalog.upsert({'title': 'Rashomon', 'year': 1950, 'media_type': 'movie',
                               'tmdb_id': '1064213'})
    filed, _ = catalog.upsert({'title': 'Rear Window', 'year': 1954, 'media_type': 'movie',
                               'tmdb_id': '77', 'tier': 2})

    catalog.upsert({'title': 'Rashomon', 'year': 1950, 'media_type': 'movie',
                    'tmdb_id': '1064213', 'tier': 5}, source='obsidian')
    catalog.upsert({'title': 'Rear Window', 'year': 1954, 'media_type': 'movie',
                    'tmdb_id': '77', 'tier': 5}, source='obsidian')

    assert temp_db.one('SELECT tier FROM items WHERE id = ?', (blank,))['tier'] == 5
    assert temp_db.one('SELECT tier FROM items WHERE id = ?', (filed,))['tier'] == 2


def test_the_logs_watch_date_beats_a_later_plex_one_and_stays(temp_db):
    """Owner, 2026-12-22: the log wins. Plex stamps the moment a title was ticked
    watched, and those stamps had replaced the logged day on 129 titles."""
    film = {'title': 'Rashomon', 'year': 1950, 'media_type': 'movie', 'tmdb_id': '1064213'}
    ticked = {'watch_count': 1, 'last_watched_at': 2_000}
    logged = {'watch_count': 1, 'last_watched_at': 1_000, 'season': 'Summer 2018', 'logged': True}

    def shown():
        row = temp_db.one('SELECT last_watched_at, watched_season FROM items')
        return row['last_watched_at'], row['watched_season']

    catalog.upsert(film, source='plex-watch', watch=ticked)
    catalog.upsert(film, source='obsidian', watch=logged)
    assert shown() == (1_000, 'Summer 2018')
    catalog.upsert(film, source='plex-watch', watch={**ticked, 'last_watched_at': 3_000})
    assert shown() == (1_000, 'Summer 2018')
