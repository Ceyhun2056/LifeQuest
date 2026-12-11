import trailkeeper from '../assets/original-sprite-trailkeeper.svg'
import stargazer from '../assets/stargazer.svg'
import runeScholar from '../assets/rune-scholar.svg'
import groveScout from '../assets/grove-scout.svg'
import trail from '../assets/original-pixel-artwork-willow-trail.svg'
import stargazerTrail from '../assets/willow-stargazer.svg'
import runeScholarTrail from '../assets/willow-rune-scholar.svg'
import groveScoutTrail from '../assets/willow-grove-scout.svg'

export const characters = {
  trailkeeper: { name: 'Trailkeeper', description: 'Teal cloak and an orange cap', portrait: trailkeeper, scene: trail },
  stargazer: { name: 'Stargazer', description: 'Violet cloak and a golden lantern', portrait: stargazer, scene: stargazerTrail },
  'rune-scholar': { name: 'Rune Scholar', description: 'Cream coat and a scroll satchel', portrait: runeScholar, scene: runeScholarTrail },
  'grove-scout': { name: 'Grove Scout', description: 'Green hood and a leaf brooch', portrait: groveScout, scene: groveScoutTrail },
} as const

export type Avatar = keyof typeof characters
