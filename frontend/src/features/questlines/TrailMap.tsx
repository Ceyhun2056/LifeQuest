import type { CSSProperties } from 'react'
import type { Quest } from '../quests/questApi'
import { getStepState, stepLabels } from './stepStatus'
import willowTrailMap from './willow-trail-map.svg'
import pennant from '../../assets/achievements/achievement-pennant.svg'

// Each segment follows the center of the same route drawn in willow-trail-map.svg.
const mapPoints = [[66, 365], [179, 303], [306, 231], [431, 177], [598, 65]]
const segments = [
  'M66 365H120V303H179',
  'M179 303H232.5V268.7H306V231',
  'M306 231V211H387.5V177H431',
  'M431 177H480.5V130.5H558V65H598',
]
function markerPosition(index: number) {
  const [x, y] = mapPoints[index]
  return { left: `${x / 682 * 100}%`, top: `${y / 453 * 100}%` }
}

function TrailMapSection({ quests, next, firstStep, finished, title }: {
  quests: Quest[]
  next?: Quest
  firstStep: number
  finished: boolean
  title: string
}) {
  const finishedSegments = segments.slice(0, quests.length - 1)
    .filter((_, index) => quests[index].completed_at && quests[index + 1].completed_at)
  const nextIndex = next ? quests.findIndex(({ id }) => id === next.id) : -1
  const previousIndex = nextIndex > 0 && quests[nextIndex - 1].completed_at ? nextIndex - 1 : nextIndex
  const flagPosition = nextIndex >= 0 ? {
    ...markerPosition(nextIndex),
    '--flag-from-left': markerPosition(previousIndex).left,
    '--flag-from-top': markerPosition(previousIndex).top,
    '--flag-delay': `${finishedSegments.length * 135}ms`,
  } as CSSProperties : undefined

  return (
    <div className="line-map-art">
      <img src={willowTrailMap} alt="" width={682} height={453} />
      <svg className="line-map-segments" viewBox="0 0 682 453" aria-hidden="true">
        {finishedSegments.map((segment, index) => (
          <path className="line-map-completed-segment" key={segment} d={segment} pathLength={1}
            style={{ animationDelay: `${index * 135}ms` }} fill="none" stroke="#ffdb75" strokeWidth={5} />
        ))}
      </svg>
      <span className="line-map-title">{title}</span>
      <ol aria-hidden="true">
        {quests.map((quest, index) => {
          const state = getStepState(quest, next)
          const finalStep = finished && index === quests.length - 1
          return (
            <li className={`line-marker ${state}${finalStep ? ' line-finish' : ''}`} key={quest.id}
              style={markerPosition(index)}>
              {firstStep + index}{quest.milestone && <span className="line-milestone-star">★</span>}
            </li>
          )
        })}
      </ol>
      {flagPosition && <img className="line-current-flag" style={flagPosition} src={pennant} alt="" />}
    </div>
  )
}

export function TrailMap({ quests, next }: { quests: Quest[]; next?: Quest }) {
  // Each illustrated trail fits five markers. Continue on another panel at the same scale.
  const sectionCount = Math.ceil(quests.length / mapPoints.length)
  const finished = quests.length > 0 && quests.every((quest) => quest.completed_at)

  return (
    <figure className="panel line-map" aria-label="Questline map">
      {Array.from({ length: sectionCount }, (_, section) => {
        const firstIndex = section * mapPoints.length
        return (
          <TrailMapSection key={firstIndex} quests={quests.slice(firstIndex, firstIndex + mapPoints.length)}
            next={next} firstStep={firstIndex + 1} finished={finished && section === sectionCount - 1}
            title={sectionCount === 1 ? 'Willow Trail' : `Willow Trail · ${section + 1}/${sectionCount}`} />
        )
      })}
      <ul className="line-legend">
        {Object.entries(stepLabels).map(([state, label]) => <li key={state} className={state}>{label}</li>)}
        {quests.some((quest) => quest.milestone) && <li className="line-map-milestone">Milestone</li>}
      </ul>
    </figure>
  )
}
