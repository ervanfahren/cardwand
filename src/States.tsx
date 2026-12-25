import { useEffect, useState } from 'react'
import { api, type DataFolder } from './api.ts'
import { usePoll } from './usePoll.ts'

const lines = <><span className="placeholder-line short" /><span className="placeholder-line" /><span className="placeholder-line medium" /></>

export function ListSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return <div className="skeleton-list" role="status" aria-label={label}>{Array.from({ length: rows }, (_, row) => <div className="skeleton-card" key={row}>{lines}</div>)}</div>
}

export function BoardSkeleton() {
  return <div className="board" role="status" aria-label="Loading tasks">{[2, 1, 2, 1, 1].map((cards, column) => <div className="skeleton-list" key={column}>
    <div className="skeleton-heading"><span className="placeholder-line short" /></div>
    {Array.from({ length: cards }, (_, card) => <div className="skeleton-card" key={card}>{lines}</div>)}
  </div>)}</div>
}

export function HomeEmpty({ onAdd, onChosen }: { onAdd: () => void; onChosen: () => void }) {
  const [folder, setFolder] = useState<DataFolder | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [error, setError] = useState('')
  const load = async () => setFolder(await api<DataFolder>('/api/folder'))
  useEffect(() => { load().catch(() => {}) }, [])
  usePoll(load)

  async function choose() {
    setChoosing(true)
    setError('')
    try {
      const next = await api<DataFolder>('/api/folder', 'POST', {})
      setFolder(next)
      if (next.exists) onChosen()
    } catch (failure) {
      setError((failure as Error).message.replace(/\.$/, ''))
    } finally {
      setChoosing(false)
    }
  }

  if (!folder) return <ListSkeleton label="Loading projects" />
  if (folder.exists) return <div className="empty-state">
    <h2>Add your first project</h2>
    <p>Each project gets its own board, guide, and memory.</p>
    <button className="primary-button" onClick={onAdd}>Add project</button>
  </div>
  return <div className="empty-state">
    <h2>Can’t find your data folder</h2>
    <p role="alert">The app looked for <code>{folder.path}</code>. {folder.locked
      ? 'This location is set by PAPAN_DIR. Put the folder back and this page updates by itself. If you’re starting fresh, add a project to create the folder.'
      : 'If you moved it, choose it in its new place. If you’re starting fresh, add a project to create the folder.'}</p>
    {!folder.locked && <button className="primary-button" disabled={choosing} onClick={() => void choose()}>{choosing ? 'Waiting for the folder window…' : 'Choose folder'}</button>}
    {error && <p className="form-error" role="alert">{error}.</p>}
    <button className={folder.locked ? 'primary-button' : 'secondary-button'} disabled={choosing} onClick={onAdd}>Create folder and add project</button>
  </div>
}
