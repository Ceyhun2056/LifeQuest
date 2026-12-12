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
export const trailMapCapacity = mapPoints.length

export function TrailMap({ quests, next }: { quests: Quest[]; next?: Quest }) {
  const finished = quests.length > 0 && quests.every((quest) => quest.completed_at)

  return (
    <figure className="panel line-map">
      <div className="line-map-art">
        <img src={willowTrailMap} alt="" width={682} height={453} />
        <svg className="line-map-segments" viewBox="0 0 682 453" aria-hidden="true">
          {segments.slice(0, quests.length - 1).map((segment, index) =>
            quests[index].completed_at && quests[index + 1].completed_at &&
            <path key={segment} d={segment} fill="none" stroke="#ffdb75" strokeWidth={5} />)}
        </svg>
        <span className="line-map-title">Willow Trail</span>
        <ol aria-hidden="true">
          {quests.map((quest, index) => {
            const state = getStepState(quest, next)
            const finalStep = finished && index === quests.length - 1
            return (
              <li className={`line-marker ${state}${finalStep ? ' line-finish' : ''}`} key={quest.id}
                style={{ left: `${mapPoints[index][0] / 682 * 100}%`, top: `${mapPoints[index][1] / 453 * 100}%` }}>
                {state === 'current' && <img className="line-current-flag" src={pennant} alt="" />}
                {index + 1}{quest.milestone && <span className="line-milestone-star">★</span>}
              </li>
            )
          })}
        </ol>
      </div>
      <ul className="line-legend">
        {Object.entries(stepLabels).map(([state, label]) => <li key={state} className={state}>{label}</li>)}
        {quests.some((quest) => quest.milestone) && <li className="line-map-milestone">Milestone</li>}
      </ul>
    </figure>
  )
}
