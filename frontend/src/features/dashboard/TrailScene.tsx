import goldenHour from '../../assets/scenes/willow-trail-golden-hour.webp'
import moonlitTrail from '../../assets/scenes/willow-trail-moonlit.svg'
import type { Avatar } from '../character/avatar'
import { characters } from '../character/characters'
import { useAccountPreferences } from '../settings/AccountPreferences'
import './trailScene.css'

export function TrailScene({ avatar }: { avatar: Avatar }) {
  const { preferences: { theme } } = useAccountPreferences()
  const character = characters[avatar]
  const moonlit = theme === 'moonlit'
  const golden = theme === 'golden-hour' && avatar === 'trailkeeper'
  const scene = moonlit ? moonlitTrail : golden ? goldenHour : character.scene

  return (
    <figure className="trail-scene" data-scene={theme}>
      <img className={theme === 'golden-hour' && !golden ? 'trail-warm-tint' : undefined} src={scene}
        alt={moonlit ? `${character.name} on Moonlit Trail` : `${character.name} and a companion on Willow Trail`} />
      {moonlit && <img className="trail-idle" src={character.portrait} alt="" />}
      <span className="trail-sparks" aria-hidden="true"><i /><i /><i /></span>
      <figcaption>{moonlit ? 'Moonlit Trail' : 'Willow Trail'}</figcaption>
    </figure>
  )
}
