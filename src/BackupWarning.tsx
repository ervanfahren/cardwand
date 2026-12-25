import { useEffect, useState } from 'react'
import { api } from './api.ts'
import { usePoll } from './usePoll.ts'

type Backup = { error: string; skipped: { path: string; reason: 'repository' | 'unreadable' }[] }

const reasons = { repository: 'has its own Git repository', unreadable: 'can’t be read' }
const fixes = { repository: 'move nested Git repositories out of the data folder', unreadable: 'fix the file permissions' }

export function BackupWarning() {
  const [backup, setBackup] = useState<Backup | null>(null)
  const load = async () => setBackup(await api<Backup>('/api/backup'))
  useEffect(() => { load().catch(() => {}) }, [])
  usePoll(load, 5000)

  if (!backup || (!backup.error && !backup.skipped.length)) return null
  const { error, skipped } = backup
  return <div className="status-banner" role="alert">
    {error ? <span><strong>Auto-backup failed.</strong> Recent changes aren’t saved to history. {error}</span> : <span>
      <strong>Not everything is backed up.</strong> {skipped.slice(0, 3).map(({ path, reason }) => `${path} ${reasons[reason]}`).join('; ')}
      {skipped.length > 3 && `; and ${skipped.length - 3} more`}. To back up everything, {[...new Set(skipped.map(({ reason }) => fixes[reason]))].join(' and ')}.
    </span>}
  </div>
}
