import { useEffect, useRef, useState } from 'react'
import { api } from './api.ts'
import { ListSkeleton } from './States.tsx'
import { usePoll } from './usePoll.ts'

type ArchivedCard = { number: number; title: string; problem: string }

export default function ArchiveView({ project, prefix, onRestored }: { project: string; prefix: string; onRestored: (cards: unknown[]) => void }) {
  const [cards, setCards] = useState<ArchivedCard[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(0)
  // Posisi tombol yang perlu difokuskan lagi setelah memulihkan kartu.
  const refocus = useRef<number | null>(null)

  useEffect(() => {
    if (busy || refocus.current === null) return
    const buttons = document.querySelectorAll<HTMLElement>('.archive-list button')
    ;(buttons[Math.min(refocus.current, buttons.length - 1)] ?? document.querySelector<HTMLElement>('.project-tabs .active-tab'))?.focus()
    refocus.current = null
  }, [busy])

  function load() {
    setError('')
    api<ArchivedCard[]>(`/api/cards?project=${project}&archived=1`).then(setCards).catch((failure: Error) => setError(`Couldn’t load the archive: ${failure.message}.`))
  }
  useEffect(load, [project])

  usePoll(async () => {
    if (busy) return
    setCards(await api<ArchivedCard[]>(`/api/cards?project=${project}&archived=1`))
    setError((current) => current.startsWith('Couldn’t load') ? '' : current)
  })

  async function restore(number: number) {
    // Tombol yang diklik hilang atau sempat nonaktif; ingat posisinya untuk mengembalikan fokus.
    refocus.current = cards?.filter((card) => !card.problem).findIndex((card) => card.number === number) ?? 0
    setBusy(number)
    setError('')
    try {
      onRestored(await api<unknown[]>(`/api/cards?project=${project}`, 'PATCH', { number, archived: false }))
      setCards((current) => current?.filter((card) => card.number !== number) ?? null)
    } catch (failure) {
      setError(`Couldn’t restore: ${(failure as Error).message}. Try again.`)
    } finally {
      setBusy(0)
    }
  }

  return <section className="simple-page">
    <p className="project-description">Tasks you’ve archived. You can restore them to the board.</p>
    {error && <p className="board-message form-error" role="alert">{error} {!cards && <button className="secondary-button" onClick={load}>Try again</button>}</p>}
    {!cards && !error && <ListSkeleton label="Loading archive" />}
    {cards?.length === 0 && <div className="archive-empty"><strong>Nothing archived</strong><span>Archived tasks will show up here.</span></div>}
    {!!cards?.length && <ul className="archive-list">{cards.map((card) => <li key={card.number}>
      <span className="task-id">{prefix}-{String(card.number).padStart(2, '0')}</span>
      <span className="task-title">{card.title}{card.problem && <span className="form-error archive-problem">Problem in this file: {card.problem}. Fix the file to restore it.</span>}</span>
      {!card.problem && <button className="secondary-button" disabled={busy !== 0} aria-label={`Restore ${card.title}`} onClick={() => void restore(card.number)}>{busy === card.number ? 'Restoring…' : 'Restore'}</button>}
    </li>)}</ul>}
  </section>
}
