"""Pure-math tests for the scorer. No database, no fixtures.

These pin the properties the batch fit was adopted *for* — order independence,
transitive propagation, a trustworthy sigma — plus the one shortcut that must
never be taken (C(n,2) independent duels).
"""

import numpy as np
import pytest

from arbiter import scorer


@pytest.mark.parametrize('size, expected', [(4, 1.5), (6, 2.0), (9, 2.7)])
def test_all_pairs_shortcut_would_overstate_the_evidence(size, expected):
    """The trap: reading a ranking round's stored pairs as independent duels.

    A round is *stored* as every pair, but it is ONE human judgement. Feeding
    those C(n,2) rows to the fit as independent duels is a different, wrong
    likelihood. Point estimates survive it; `sigma` does not, and the calibration
    gate runs on sigma — every title would read as settled on roughly half the
    evidence actually required.

    Measured in **information** (precision gained over the prior), not raw sigma:
    sigma compresses the gap badly because after a single round the Gaussian
    prior still dominates the posterior width, which is exactly what makes this
    failure mode invisible by eye. Inflation comes out at 1.5x / 2.0x / 2.7x for
    sets of 4 / 6 / 9 — matching the 1.6x / 2.1x / 2.9x measured on the original
    corpus this scorer came from.
    """
    ordering = [[i] for i in range(1, size + 1)]
    ids = range(1, size + 1)
    prior_info = 1.0 / (scorer.PRIOR_SD * scorer.ELO_PER_LOGIT) ** 2

    sets, ties = scorer.decompose_ranking(ordering)
    proper = scorer.fit_scores(ids, [3] * size, pairs=ties, sets=sets)

    all_pairs = [(a[0], b[0], False)
                 for i, a in enumerate(ordering) for b in ordering[i + 1:]]
    shortcut = scorer.fit_scores(ids, [3] * size, pairs=all_pairs)

    def gained(fit):
        return np.mean([1.0 / fit.sigmas[i] ** 2 - prior_info for i in ids])

    inflation = gained(shortcut) / gained(proper)
    assert inflation == pytest.approx(expected, abs=0.15), (
        f'n={size}: shortcut claims {inflation:.2f}x the information')
