import { displayWorkAngle } from '../engine/angles.ts'
import type { WeldPlan } from '../engine/types.ts'
import { AlignMark } from './AlignMark.tsx'

export function Banner({
  plan,
  sectorIndex,
  mode,
  view,
  onView,
}: {
  plan: WeldPlan
  sectorIndex: number
  mode: 'setup' | 'angle'
  view: 'behind' | 'front' | 'both'
  onView: (view: 'behind' | 'front' | 'both') => void
}) {
  const sector = plan.sectors[sectorIndex] ?? plan.sectors[0]
  const behind = sector.recommended
  const front = sector.alternative
  const mis = Math.round(behind.misalignmentDeg)
  const alt = Math.round(front.misalignmentDeg)
  const work = displayWorkAngle(sector.angles)
  const travel = sector.angles.travelAngleDeg
  const tech = sector.angles.technique

  if (mode === 'angle') {
    return (
      <section className="banner" aria-label="Torch angle">
        <p className="headline">
          <span className="num">{work}°</span> work
        </p>
        <p className="sub">
          <span className="num">
            {travel}° {tech}
          </span>
          . {sector.angles.workNote}.
        </p>
        <p className="quiet">
          {plan.advice.headline} Wrist is {mis}° off the weave
          {alt > mis ? `, ${alt}° if you stand in front` : ''}.
        </p>
      </section>
    )
  }

  return (
    <section className="banner" aria-label="Recommended stance">
      <h1 className="headline">{plan.advice.headline}</h1>
      <p className="sub">{plan.advice.sub}</p>
      <div className="metrics">
        <button
          type="button"
          className="metric good"
          aria-pressed={view === 'behind'}
          onClick={() => onView('behind')}
        >
          <AlignMark degrees={mis} tone="good" />
          <span className="num">{mis}°</span>
          <span className="metric-label">wrist off weave</span>
        </button>
        <button
          type="button"
          className="metric bad"
          aria-pressed={view === 'front'}
          onClick={() => onView('front')}
        >
          <AlignMark degrees={alt} tone="bad" />
          <span className="num">{alt}°</span>
          <span className="metric-label">standing in front</span>
        </button>
        <div className="angles" aria-label="Torch angles">
          <span>
            Work <b className="num">{work}°</b>
          </span>
          <span>
            Travel{' '}
            <b className="num">
              {travel}° {tech}
            </b>
          </span>
          <button type="button" className="textish" aria-pressed={view === 'both'} onClick={() => onView('both')}>
            {view === 'both' ? 'Showing both' : 'Show both'}
          </button>
        </div>
      </div>
    </section>
  )
}
