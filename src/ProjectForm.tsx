import { useState, type FormEvent } from 'react'
import { api } from './api.ts'
import Dialog from './Dialog.tsx'

export type Project = { id: string; name: string; prefix: string }

export default function ProjectForm({ folderPath, onClose, onCreated }: { folderPath: string; onClose: () => void; onCreated: (project: Project) => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving || !name.trim()) return
    setSaving(true)
    setError('')
    try {
      onCreated(await api<Project>('/api/projects', 'POST', { name }))
    } catch (failure) {
      setError((failure as Error).message)
      setSaving(false)
    }
  }

  return <Dialog labelledBy="project-title" onClose={onClose}>
      <h2 id="project-title">Add a project</h2>
      <p className="modal-description">This creates a new folder in {folderPath} with starter files.</p>
      <form className="task-form" onSubmit={submit} noValidate>
        <label>Project name<input value={name} onChange={(event) => { setName(event.target.value); setError('') }} autoFocus required aria-invalid={!!error} />{error && <span className="form-error" role="alert">{error}</span>}</label>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary-button" disabled={saving || !name.trim()}>{saving ? 'Creating…' : 'Create project'}</button>
        </div>
      </form>
  </Dialog>
}
