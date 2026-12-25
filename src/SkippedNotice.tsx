import { useEffect, useState } from 'react'
import { api } from './api.ts'
import { usePoll } from './usePoll.ts'

type Skipped = { path: string; reason: 'folder-name' | 'no-project-file' | 'link' | 'card-name' }

const reasons = {
  'folder-name': 'folder names can only use lowercase letters, numbers, and hyphens',
  'no-project-file': 'has no project.md',
  link: 'is a link, not a real folder',
  'card-name': 'card files are named like T-008.md',
}

export function SkippedNotice({ folderPath }: { folderPath: string }) {
  const [skipped, setSkipped] = useState<Skipped[]>([])
  const load = async () => setSkipped(await api<Skipped[]>('/api/skipped'))
  useEffect(() => { load().catch(() => {}) }, [])
  usePoll(load, 5000)

  if (!skipped.length) return null
  return <div className="status-banner skipped-notice" role="status">
    <strong>{skipped.length === 1 ? '1 item isn’t shown' : `${skipped.length} items aren’t shown`}</strong>
    <ul tabIndex={0} aria-label="Skipped folders and files">{skipped.map(({ path, reason }) => <li key={path}><code>{path}</code>: {reasons[reason]}</li>)}</ul>
    <span>Fix them in {folderPath}, or start a name with _ to hide it on purpose.</span>
  </div>
}
