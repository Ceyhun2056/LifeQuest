import scroll from '../../assets/achievements/achievement-scroll.svg'
import sign from '../../assets/achievements/achievement-sign.svg'
import crest from '../../assets/achievements/achievement-crest.svg'
import badge from '../../assets/icons/pixel-icon-badge.svg'
import campfire from '../../assets/journal/campfire.svg'
import pennant from '../../assets/achievements/achievement-pennant.svg'
import compass from '../../assets/achievements/achievement-compass.svg'

const badgeArt = new Map([
  ['first-quest', scroll],
  ['trailblazer', sign],
  ['questmaster', crest],
  ['campfire-keeper', campfire],
  ['trails-end', pennant],
  ['hard-road', crest],
  ['back-on-the-trail', compass],
])

export function achievementArt(id: string) {
  return badgeArt.get(id) ?? badge
}
