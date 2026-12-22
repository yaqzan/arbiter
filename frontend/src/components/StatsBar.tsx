import type { ContestStats } from '../types'
import { plural } from '../format'

/**
 * Three distinct progress signals. Don't collapse them.
 *
 * - **covered** is COVERAGE ("has it been looked at properly"), the only bar.
 * - **contested** is the audit's actual FINDING, and the confident count is the
 *   stopping signal.
 * - **settled** is a number and deliberately NOT a bar: it is not reachable for
 *   every title, so a settled bar crawls toward a low ceiling and never fills. A
 *   title sitting on a tier line genuinely IS borderline.
 */
export default function StatsBar({ name, stats }: { name: string; stats: ContestStats }) {
  return (
    <dl className="stats-bar" aria-label={name}>
      <div className="stat-covered">
        <dt>{name} ranked at least {stats.audit_rounds_target} times</dt>
        <dd>{stats.covered} of {stats.total}</dd>
        <span className="gauge"><span style={{ width: `${stats.covered_pct}%` }} /></span>
      </div>
      <div><dt>Rounds</dt><dd>{stats.rounds}</dd></div>
      <div><dt>Look misfiled</dt><dd>{stats.contested_confident}</dd></div>
      <div title="The score sits clear of the nearest tier line. Some titles never will.">
        <dt>Clear of a tier line</dt><dd>{plural(stats.settled, 'title')}</dd>
      </div>
    </dl>
  )
}
