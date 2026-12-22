# Ranking & Scoring Design — don't silently revert

Load-bearing decisions behind Arbiter's contest/scoring model. Port of a ranking
engine from another (private) project, measured against a real corpus there.

## Every media type is a separate contest, every scoring read filters on it

`items.media_type` is the contest; `matches.media_type` carries it too, and
`ranking.load_observations` filters on it. "Is this anime better than that crime
drama?" is not a question this app asks.

**Silent failure mode:** every contest sits on the same 800-1200 scale seeded off
the same 1-5 tier ladder, so a query that forgets its filter returns plausible
numbers — no crash, no NULL. `tests/ranking_test.py::test_a_round_in_one_contest_does_not_move_another`
is the only thing that catches it.

`ranking.record_ranking` **rejects** a round mixing types rather than recording
it. Re-filing a title drops its comparison history (belonged to the old contest).

## The scorer is a batch fit, not online ELO

Every score is refit from the entire history after every submission. Simulation
put online ELO, Glicko-style adaptive-K and Bradley-Terry within 0.01 Spearman of
each other — the batch fit is for structural properties, not accuracy:

1. Order independence (online ELO's answer depends on arrival order).
2. Transitive propagation (A beats B, B beats C -> C drops immediately).
3. A real posterior SD, which the calibration gate runs on.

## A round is stored as every pair, never scored as independent duels

`record_ranking` writes C(n,2) rows sharing one `set_id`, `is_tie` on same-tier
pairs. `load_observations` rebuilds the weak ordering (`scorer.tiers_from_pairs`)
and decomposes it into Plackett-Luce terms (`scorer.decompose_ranking`) before the
fit sees it.

Scoring the stored pairs as C(n,2) independent duels inflates one judgement by
**1.5x at n=4, 2.0x at n=6, 2.7x at n=9** (measured here; 1.6/2.1/2.9 on the
original corpus). Point estimates survive it; `elo_sigma` does not — every title
would read as settled on half the evidence actually required.
`test_all_pairs_shortcut_would_overstate_the_evidence` pins it, measuring
**information**, not raw sigma (after one round the prior still dominates
posterior width, which is what makes this invisible).

Storing pairs rather than a tier column keeps them the single source of truth, so
a History-tab correction flows straight back into scoring.

## Ordering six, not picking a winner from two

Total Fisher information at equal scores: duel 0.500, top-1 of 6 0.833, **full
ranking of 6 3.550** (7.1x), ranking of 9 6.171. Ordering 6 reached in ~110 rounds
what top-1 needed ~700 for.

Ties are load-bearing: forcing a choice between two titles read as equal feeds a
coin flip into the model as signal.

Grouping applies to the clicks you make, NOT the previously placed title:
`click A -> [A]`, `group B -> [A][B]`, `group C -> [A][B C]`. An earlier version
joined a grouped click to whatever was placed last, making "these next two are
tied" impossible without first mis-tying one.

## Two ways to place, and both must keep working

Click places at the **end** of the order (fast path). Drag places at a **chosen**
position, including back into an order already under way. A drag onto the middle
of a rail row ties with it; onto its top/bottom edge ranks above/below; a placed
chip dragged back to the pool comes out again. `RankPage.applyDrop` does the tier
arithmetic, `dnd.ts` the pointer mechanics.

**Draw the drop indicator ON the row; never insert a placeholder into the list.**
A gap opening under the pointer shifts the row out from under it, so the resolved
target oscillates and the line flickers. `.rail-row.drop-above/.drop-below/.drop-tie`
are pseudo-elements over stable layout; `resolveDrop` reads geometry from
`getBoundingClientRect`.

**A drag closes any open run of tie-clicks.** `groupOpen` means "the tier at the
END of the order is still taking members"; after an arbitrary-position drop that
is no longer the tier the user last touched.

Drag is mouse and pen only, deliberately — claiming touch from the browser's
scroller needs `touch-action: none`, which kills scrolling on the elements that
fill a phone screen; tap-to-place already covers touch. HTML5
`dragstart`/`dragover` isn't used: it can't express "onto = tie, between = rank",
which needs the live pointer against a row's own rectangle.

Touch has no Shift key, so the rail also has a "Tie next with X" button. It names
the title it will tie with, which is why it may join the last placed one when
Shift-click must not.

## Placing one new title

The New arrivals page (`/new`) slots one title into a ladder of up to five landmarks
(`scorer.select_anchors`). `ranking.place_item` stores only the title against its
immediate neighbours, or one tie, under a `rank_sets` row with `placed_id` set.
`load_observations` hands those rows to the fit as plain pairs and counts the round
for the placed title only.

**Never store it as a full round of six.** The ladder's own order came from the
scores, so it would feed the fit its own output as evidence. Rows for the further
rungs repeat the same judgement: the whole ladder as duels carries 1.11-1.14 of
information where the exact figure is about 0.57 (measured on five real rungs).
Neighbours only carries about 0.41, so it errs towards less certain.

A title that already has comparisons is refused, which is also what stops a double
submit. The tier is saved in the same transaction; a filed tier stays unless you
change it, and then the title stays among that tier rather than landing in the spot
(0 of 62 tried did), so the page says so and offers the spot's tier. An arrival is a
watched, never-compared title added more than a day after the library's first one.

## The Wall is the leaderboard and the review queue

Shelves are filed tiers; the number on a poster is its place in the whole contest by
score, so a 4 that outscores a 5 shows it. Never-compared titles are unnumbered
spines. Until a third of a contest has been compared nothing is numbered and
everything stays a poster, or the first placement would make a tier 3 title "1". Only confidently contested
titles are flagged; the close calls sit behind a link because they are mostly noise.
"Keep" lasts for the visit: a stored dismissal would hide a real finding forever.

## Submission is an event consequence, never a render effect

`RankPage.place()` and the drop handler both call `commit()` directly, guarded by
a synchronous `submitLock` ref released only after the *next* set has landed.
`commit` re-checks the lock rather than trusting the top-of-handler check, because
it runs inside a state updater and StrictMode re-runs those in dev.

An earlier version auto-submitted from a `useEffect` watching "all placed" —
because fetching the next set awaits the network, there was a window where the
finished ranking was still in state and the next set hadn't arrived, so the effect
fired again and **every round was recorded twice**.

## PRIOR_SD = 0.45 — don't tighten it

A prior asserting "the filed tiers are already right" makes it nearly impossible
for evidence to prove one wrong. Detection of a title filed one tier too high,
over 4 rounds: 19% at 0.30, **51% at 0.45**, 53% at 0.60. `contested` is a review
queue a human looks at, so recall beats precision.

## Three progress signals — don't collapse them

- **`covered`** — at least `AUDIT_ROUNDS_TARGET` (4) rounds. Coverage, not a claim
  about precision. `compared`, `audit_done` and `rounds_to_go` are the same signal in
  smaller steps; `audit_done` drives the bar on Rank.
- **`contested` / `contested_confident`** — score has left the filed tier. The
  audit's actual finding and the stopping signal.
- **`settled`** — a full sigma clear of the nearest boundary. **Never drive a
  progress bar with this** — rounds needed by distance from a boundary
  (50 ELO -> 1.6, 40 -> 13, 20 -> 109, 10 -> 491) means it never fills for every
  title, implying permanent failure when the work is done.

## Pair selection deliberately crosses tier boundaries

`scorer.select_set` anchors on a high-uncertainty/wanted title and pulls a
`boundary_bias` (0.65) share from the adjacent tier, fenced at +/-1 tier. Sorting
by nearest score alone made **86.8% of all matches intra-tier** in the original —
re-confirming the tier already claimed while it went unscrutinised.

The fix is a bias, not a rule: rounding the quota made duels 100% cross-tier,
which stops within-tier ordering being measured at all — the fractional part is
taken as a probability.

`audit_pool` **must pass `priority`** — don't drop it. On a thin corpus sigma
can't discriminate (0 rounds vs 3 rounds differ by ~1 ELO of posterior width), so
ranking by sigma alone let already-audited titles take ~43% of slots meant to be a
12% trickle.

Priority falls by `ROUND_DISCOUNT` (0.1) per round had, so the least-ranked titles
come first. Simulated on the real library: after 40 rounds of films 84% had been
ranked at least once, against 61% with all under-covered titles equal, at the same
accuracy (Spearman 0.750 and 0.739, within noise). Steps of 0.2 and 0.25 left more
titles short of four rounds at the end. Contested titles that have had their rounds
come after those still short (0.25): ahead of them (0.75), covering the films took 219
rounds instead of 182 and served one title 40 times, for no better scores.

## The funnel: Rank serves every contest until all are covered

`/rank?type=all` (the header's Rank button). `ranking.next_contest` picks the contest
furthest from its coverage target, the page stays there for 5 rounds, then moves on.
"Next contest" goes through them in order instead: least covered bounced between two.
Every set is built around a title still short of its rounds (`select_set`'s
`anchor_from`); without that, 9-16 rounds per full run had none in them.
The six always come from one contest and are recorded under `set.type`, never the
tab. A single contest is still `/rank?type=<key>`.

**It ends at coverage, not at zero contested.** A contested title needs a tier
decision; waiting for none left served one film 159 times and never finished.
`rounds_to_go` is the ideal count times `ROUND_OVERHEAD` (1.3, simulated).

**Undo names its round.** The funnel can only undo rounds saved this sitting, because
"the latest" would depend on which contest is on screen. On a single contest it is
that contest's own last round.

**A failed load clears the table.** The six on it may already be saved, and leaving
them there let the same round be recorded twice.

## An import fills blanks; it never overwrites a judgement

`catalog._REFRESHABLE` lists what a re-import may rewrite. Absent on purpose:
`tier`, `media_type`, `notes`, `archived`. Watch counts only move up. Exception: an
import may set a tier that is NULL (an untiered row is a gap, not a judgement) —
how an Obsidian star rating reaches a Plex-imported-blank title, without touching
a tier filed by hand. Matching is GUID -> external id -> title+year, so a
search-added title later imported doesn't become two rows with split history.
