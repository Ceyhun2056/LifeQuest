import type { Avatar } from './avatar'
import trailkeeper from '../../assets/characters/original-sprite-trailkeeper.svg'
import stargazer from '../../assets/characters/stargazer.svg'
import runeScholar from '../../assets/characters/rune-scholar.svg'
import groveScout from '../../assets/characters/grove-scout.svg'
import trail from '../../assets/scenes/original-pixel-artwork-willow-trail.svg'
import stargazerTrail from '../../assets/scenes/willow-stargazer.svg'
import runeScholarTrail from '../../assets/scenes/willow-rune-scholar.svg'
import groveScoutTrail from '../../assets/scenes/willow-grove-scout.svg'

type CharacterArtwork = { name: string; description: string; portrait: string; scene: string }

// Keep the alternate avatar scenes paired with their original sprites.
export const characters: Record<Avatar, CharacterArtwork> = {
  trailkeeper: { name: 'Trailkeeper', description: 'Teal cloak and an orange cap', portrait: trailkeeper, scene: trail },
  stargazer: { name: 'Stargazer', description: 'Violet cloak and a golden lantern', portrait: stargazer, scene: stargazerTrail },
  'rune-scholar': { name: 'Rune Scholar', description: 'Cream coat and a scroll satchel', portrait: runeScholar, scene: runeScholarTrail },
  'grove-scout': { name: 'Grove Scout', description: 'Green hood and a leaf brooch', portrait: groveScout, scene: groveScoutTrail },
} as const

