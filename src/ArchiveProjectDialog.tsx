import { useState } from 'react'
import { api } from './api.ts'
import Dialog from './Dialog.tsx'
import type { Project } from './ProjectForm.tsx'

export default function ArchiveProjectDialog({ project, folderPath, onClose, onArchived }: { project: Project; folderPath: string; onClose: () => void; onArchived: (remaining: Project[]) => void }) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function archive() {
    setSaving(true)
    setError('')
    try {
      onArchived(await api<Project[]>('/api/projects', 'PATCH', { id: project.id }))
    } catch (failure) {
      setError(`Couldn’t archive: ${(failure as Error).message}. Try again.`)
      setSaving(false)
    }
  }

  return <Dialog labelledBy="archive-project-title" onClose={onClose}>
      <h2 id="archive-project-title">Archive “{project.name}”?</h2>
      <p className="modal-description">It will disappear from the sidebar and Home. Its files and tasks stay in {folderPath}/{project.id}. To bring it back, set <code>status: active</code> in that folder’s project.md.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="secondary-button" onClick={onClose} autoFocus>Cancel</button>
        <button type="button" className="danger-button" disabled={saving} onClick={() => void archive()}>{saving ? 'Archiving…' : 'Archive project'}</button>
      </div>
  </Dialog>
}
