import { useEffect, useRef, useState } from 'react'
import { api } from './api.ts'
import { ListSkeleton } from './States.tsx'
import { usePoll } from './usePoll.ts'

const documents = [
  ['guide', 'Project guide', 'How agents should work in this project'],
  ['memory', 'Project memory', 'Decisions and useful things learned here'],
  ['shared-guide', 'Shared guide', 'Rules for every project'],
  ['shared-memory', 'Shared memory', 'Preferences and lessons for every project'],
] as const

type Draft = { text: string; base: string | null }

// Draf disimpan di luar komponen supaya tidak hilang saat pindah tab atau project.
const drafts = new Map<string, Draft>()
window.addEventListener('beforeunload', (event) => { if (drafts.size) event.preventDefault() })

export default function GuideMemory({ project }: { project: string }) {
  const [doc, setDoc] = useState<string>('guide')
  return <section className="simple-page reading-page">
    <p className="project-description">Shared context for you and your agents.</p>
    <div className="doc-picker" role="group" aria-label="Document">
      {documents.map(([id, name]) => <button key={id} className="filter-chip" aria-pressed={doc === id} onClick={() => setDoc(id)}>{name}</button>)}
    </div>
    <p className="project-description">{documents.find(([id]) => id === doc)![2]}</p>
    <Editor key={doc} url={`/api/docs?doc=${doc}&project=${project}`} draftKey={doc.startsWith('shared') ? doc : `${project}/${doc}`} />
  </section>
}

function Editor({ url, draftKey }: { url: string; draftKey: string }) {
  const [draft, setDraft] = useState<Draft | null>(drafts.get(draftKey) ?? null)
  const [error, setError] = useState('')
  const [latest, setLatest] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const wasSaving = useRef(false)

  // Setelah menyimpan, tombol simpan nonaktif; kembalikan fokus ke isian.
  useEffect(() => {
    if (wasSaving.current && !saving) field.current?.focus()
    wasSaving.current = saving
  }, [saving])

  function load() {
    setError('')
    setLatest(null)
    api<{ content: string | null }>(url).then(({ content }) => {
      drafts.delete(draftKey)
      setDraft({ text: content?.replace(/\r\n/g, '\n') ?? '', base: content })
    }).catch((failure: Error) => setError(`Couldn’t load the file: ${failure.message}.`))
  }
  useEffect(() => { if (!drafts.has(draftKey)) load() }, [url])

  // Muat perubahan dari luar, kecuali ada ketikan yang belum disimpan.
  usePoll(async () => {
    if (saving) return
    const { content } = await api<{ content: string | null }>(url)
    if (!drafts.has(draftKey)) setDraft((current) => current && current.base !== content ? { text: content?.replace(/\r\n/g, '\n') ?? '', base: content } : current)
  })

  if (!draft) return error
    ? <p className="board-message form-error" role="alert">{error} <button className="secondary-button" onClick={load}>Try again</button></p>
    : <ListSkeleton label="Loading document" rows={1} />

  const changed = draft.text !== (draft.base?.replace(/\r\n/g, '\n') ?? '')

  async function save() {
    if (!draft) return
    setSaving(true)
    setError('')
    try {
      const { content } = await api<{ content: string }>(url, 'PUT', { content: draft.text, expected: draft.base })
      drafts.delete(draftKey)
      setDraft({ text: content.replace(/\r\n/g, '\n'), base: content })
      setLatest(null)
      setSaved(true)
    } catch (failure) {
      const problem = failure as Error & { latest?: { content: string | null } }
      if (problem.latest) setLatest(problem.latest.content ?? '')
      setError(`Couldn’t save: ${problem.message} Your text is still here.`)
    } finally {
      setSaving(false)
    }
  }

  return <div className="doc-editor">
    {!draft.base?.trim() && !draft.text && <p className="board-message" role="status">Nothing written yet. <button className="secondary-button" onClick={() => field.current?.focus()}>Start writing</button></p>}
    <textarea ref={field} aria-label="Markdown content" rows={20} value={draft.text} disabled={saving} onChange={(event) => {
      const next = { text: event.target.value, base: draft.base }
      drafts.set(draftKey, next)
      setDraft(next)
      setSaved(false)
    }} />
    {error && <p className="form-error" role="alert">{error}</p>}
    {latest !== null && <section className="conflict-panel"><strong>Latest saved version</strong><pre>{latest}</pre><p>Copy what you need, then discard your changes to load this version.</p></section>}
    <div className="modal-actions">
      {saved && !changed && <span role="status" className="project-description">Saved</span>}
      <button className="secondary-button" disabled={saving} onClick={load}>{changed ? 'Discard changes' : 'Reload file'}</button>
      <button className="primary-button" disabled={saving || !changed} onClick={() => void save()}>{saving ? 'Saving…' : error && latest === null && changed ? 'Try again' : 'Save changes'}</button>
    </div>
  </div>
}
