"""Database-backed tests: contest isolation, recording, undo, purge.

**The isolation suite is the one that catches the silent leak.** Nothing else
would: every contest sits on the same 800-1200 scale seeded off the same 1-5
ladder, so a query that forgets its `media_type` filter returns entirely
plausible numbers — no crash, no NULL, nothing wrong to the eye.
"""

import pytest

from arbiter import db, ranking, scorer


def test_a_round_in_one_contest_does_not_move_another(make_item):
    """The silent-leak test. If this fails, every score in the app is suspect."""
    anime = [make_item('anime') for _ in range(4)]
    movies = [make_item('movie', tier=3) for _ in range(4)]

    before = {r['id']: r['elo_score'] for r in
              db.query("SELECT id, elo_score FROM items WHERE media_type = 'movie'")}

    ranking.record_ranking('anime', [[anime[0]], [anime[1]], [anime[2]], [anime[3]]])
    ranking.refit_all('movie')

    after = {r['id']: r['elo_score'] for r in
             db.query("SELECT id, elo_score FROM items WHERE media_type = 'movie'")}
    assert after == before
    for movie in movies:
        assert after[movie] == pytest.approx(scorer.seed_elo(3))


def test_undo_drops_the_whole_round_and_is_type_scoped(make_item):
    """The last round on Anime must not undo a Movies round recorded after it."""
    anime = [make_item('anime') for _ in range(4)]
    movies = [make_item('movie') for _ in range(4)]
    anime_set = ranking.record_ranking('anime', [[i] for i in anime])['set_id']
    movie_set = ranking.record_ranking('movie', [[i] for i in movies])['set_id']

    assert ranking.undo_last('anime') == anime_set
    assert db.one('SELECT COUNT(*) c FROM matches WHERE set_id = ?',
                  (anime_set,))['c'] == 0
    assert db.one('SELECT COUNT(*) c FROM matches WHERE set_id = ?',
                  (movie_set,))['c'] == 6     # C(4,2), untouched
    assert ranking.stats('movie')['rounds'] == 1


def test_purge_keeps_the_other_pairs_in_the_same_round(make_item):
    """A complete round-robin minus one member is still a complete round-robin.

    "B beat C" is a judgement the user made and it is untouched by the mistake
    about A — so the survivors keep their round count and their ordering.
    """
    items = [make_item('movie') for _ in range(6)]
    ranking.record_ranking('movie', [[i] for i in items])
    assert db.one('SELECT COUNT(*) c FROM matches')['c'] == 15

    summary = ranking.purge_item(items[0], apply=True)
    assert summary['rows_deleted'] == 5
    assert summary['rows_kept_in_those_sets'] == 10
    assert db.one('SELECT COUNT(*) c FROM matches')['c'] == 10

    survivors = {int(r['id']): r['elo_rounds'] for r in
                 db.query('SELECT id, elo_rounds FROM items')}
    assert survivors[items[0]] == 0
    assert all(survivors[i] == 1 for i in items[1:])


def test_purge_is_dry_run_by_default(make_item):
    items = [make_item('movie') for _ in range(4)]
    ranking.record_ranking('movie', [[i] for i in items])
    summary = ranking.purge_item(items[0])
    assert summary['applied'] is False
    assert summary['backup_path'] is None
    assert db.one('SELECT COUNT(*) c FROM matches')['c'] == 6


def test_purge_writes_a_backup_before_deleting(make_item):
    items = [make_item('movie') for _ in range(4)]
    ranking.record_ranking('movie', [[i] for i in items])
    summary = ranking.purge_item(items[0], apply=True)
    assert summary['backup_path']
    import json
    from pathlib import Path
    saved = json.loads(Path(summary['backup_path']).read_text(encoding='utf-8'))
    assert len(saved['matches']) == 3


# ── the audit pool ───────────────────────────────────────────────────────────


def test_a_placement_counts_only_what_was_judged_and_only_once(make_item):
    """Rule (ranking-scoring-design.md, "Placing one new title").

    The ladder's own order came from the scores, so only the new title's two
    neighbours are evidence, only the new title gains a round, and a double submit
    must not store the same answer twice.
    """
    above, new, below, other = (make_item('movie', tier=t) for t in (5, None, 3, 2))
    ranking.place_item(new, above_id=above, below_id=below, tier=4)

    rows = {(r['winner_id'], r['loser_id']) for r in db.query('SELECT * FROM matches')}
    assert rows == {(above, new), (new, below)}
    items = {r['id']: r for r in db.query('SELECT * FROM items')}
    assert {i: items[i]['elo_rounds'] for i in (above, new, below, other)} == {
        above: 0, new: 1, below: 0, other: 0}
    assert items[new]['tier'] == 4

    with pytest.raises(ValueError):
        ranking.place_item(new, above_id=above, below_id=below)
    assert db.one('SELECT COUNT(*) c FROM rank_sets')['c'] == 1


def test_undoing_a_named_round_never_deletes_another(make_item):
    """Data loss found in review, 2026-12-22: a double click on Undo after a
    placement deleted the unrelated round recorded before it."""
    old, new = [make_item('movie', tier=3) for _ in range(2)], make_item('movie')
    kept = ranking.record_ranking('movie', [[i] for i in old])['set_id']
    placed = ranking.place_item(new, above_id=old[0])['set_id']

    assert ranking.undo_last('movie', expected=placed) == placed
    with pytest.raises(ValueError):
        ranking.undo_last('movie', expected=placed)
    assert [r['id'] for r in db.query('SELECT id FROM rank_sets')] == [kept]
