import type { Quest } from '../quests/questApi'
import { getStepState, stepLabels } from './stepStatus'
import willowTrailMap from './willow-trail-map.svg'

// Percent coordinates place the quest markers on the path at any display size.
const mapPoints = [[9.8, 80.7], [26.3, 67.2], [45, 51.1], [63.2, 39.2], [87.6, 14.6]]
export const trailMapCapacity = mapPoints.length
export function TrailMap({ quests, next }: { quests: Quest[]; next?: Quest }) {
  return (
    <figure className="panel line-map">
      <div className="line-map-art">
        <img src={willowTrailMap} alt="" width={682} height={453} />
        <span className="line-map-title">Willow Trail</span>
        <ol aria-hidden="true">
          {quests.map((quest, index) => (
            <li className={`line-marker ${getStepState(quest, next)}`} key={quest.id}
              style={{ left: `${mapPoints[index][0]}%`, top: `${mapPoints[index][1]}%` }}>
              {index + 1}
            </li>
          ))}
        </ol>
      </div>
      <ul className="line-legend">
        {Object.entries(stepLabels).map(([state, label]) => <li key={state} className={state}>{label}</li>)}
      </ul>
    </figure>
  )
}
