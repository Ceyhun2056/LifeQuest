import { useEffect, useRef } from 'react'
import type { Avatar } from '../character/avatar'
import { characters } from '../character/characters'
import type { Progress } from './progressApi'
import './postcard.css'

type Props = { avatar: Avatar; progress: Progress; onClose: () => void }

export function LevelUpPostcard({ avatar, progress, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const character = characters[avatar]

  useEffect(() => {
    // Native dialog keeps keyboard focus inside and restores it on close.
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  return (
    <dialog ref={dialog} className="level-postcard panel" aria-labelledby="level-postcard-title" onClose={onClose}>
      <div className="level-postcard-art">
        <img className="level-postcard-scene" src={character.scene} alt="" />
        <img className="level-postcard-avatar" src={character.portrait} alt="" />
        <div className="level-postcard-sparks" aria-hidden="true"><span>✦</span><span>✦</span><span>✦</span></div>
      </div>
      <div className="level-postcard-body">
        <h2 id="level-postcard-title">Level up!</h2>
        <p>{character.name} reached Level {progress.level}.</p>
        <p className="level-postcard-xp">{progress.total_xp} total XP</p>
        <form method="dialog"><button className="button button-primary">Keep exploring</button></form>
      </div>
    </dialog>
  )
}
