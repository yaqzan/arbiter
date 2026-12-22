export const TIER_LABELS: Record<number, string> = {
  1: 'Bad', 2: 'Weak', 3: 'Good', 4: 'Great', 5: 'All-time',
}

/**
 * The filed 1-5 tier. It seeds the fit's PRIOR, so changing one moves that
 * title's starting point and therefore what every opponent's result implies,
 * which is why the server refits the whole contest on a tier change rather than
 * nudging one row.
 *
 * Leaving it unset is fine and common: an untiered title seeds neutral at 1000
 * and the ranking rounds alone decide where it lands.
 */
export default function TierPicker({ value, onChange }: {
  value: number | null
  /** Leave it out and the picker only shows the tier (a visitor's view). */
  onChange?: (tier: number | null) => void
}) {
  if (!onChange) {
    return (
      <span className="tier-static">
        {value ? <><strong>{value}</strong> {TIER_LABELS[value]}</> : 'No tier yet'}
      </span>
    )
  }
  return (
    <div className="tier-picker" role="group" aria-label="Tier">
      {[1, 2, 3, 4, 5].map((tier) => (
        <button
          key={tier}
          type="button"
          aria-pressed={value === tier}
          aria-label={`${tier}, ${TIER_LABELS[tier]}`}
          title={TIER_LABELS[tier]}
          onClick={() => onChange(value === tier ? null : tier)}
        >
          {tier}
        </button>
      ))}
    </div>
  )
}
