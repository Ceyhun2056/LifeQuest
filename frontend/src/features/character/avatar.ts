/** Account avatar identifiers shared by authentication and the character picker. */
export const avatars = ['trailkeeper', 'stargazer', 'rune-scholar', 'grove-scout'] as const
export type Avatar = typeof avatars[number]
