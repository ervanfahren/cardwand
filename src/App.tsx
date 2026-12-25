import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { api, type DataFolder } from './api.ts'
import ArchiveProjectDialog from './ArchiveProjectDialog.tsx'
import ArchiveView from './ArchiveView.tsx'
import { BackupWarning } from './BackupWarning.tsx'
import antigravityLogo from './assets/agents/antigravity.png'
import claudeLogo from './assets/agents/claude.svg'
import codexLogo from './assets/agents/codex.png'
import grokLogo from './assets/agents/grok.svg'
import Dialog from './Dialog.tsx'
import { usePopoverMenu } from './usePopoverMenu.ts'
import GuideMemory from './GuideMemory.tsx'
import HelpPanel from './HelpPanel.tsx'
import { ProjectGlyph } from './ProjectGlyph.tsx'
import { promptIn } from './prompt.ts'
import { LinkedText, LinkList, RevealContext } from './Links.tsx'
import ProjectForm, { type Project } from './ProjectForm.tsx'
import { SkippedNotice } from './SkippedNotice.tsx'
import { BoardSkeleton, HomeEmpty, ListSkeleton } from './States.tsx'
import { cardPriority } from './priority.ts'
import { usePoll } from './usePoll.ts'

type Status = 'Backlog' | 'Ready' | 'In progress' | 'Needs review' | 'Done'
type View = 'Board' | 'Guide & memory' | 'Archive' | 'Home'

type Task = {
  id: string
  title: string
  description: string
  definitionOfDone: string
  resultNotes: string
  created: string
  updated: string
  status: Status
  priority: 'High' | 'Normal'
  filePriority: string
  agent: string
  labels: string[]
  number: number
  problem: boolean
}

const statuses: Status[] = ['Backlog', 'Ready', 'In progress', 'Needs review', 'Done']

type Card = Omit<Task, 'id' | 'status' | 'priority' | 'filePriority' | 'problem'> & { status: string; priority: string; problem: string }

const statusKey = (status: string) => status.toLowerCase().replaceAll(' ', '-')
// Shown on screen only; card files keep `ready`.
const statusLabel = (status: Status) => status === 'Ready' ? 'To do' : status

const needsAttention = (task: Task) => task.status === 'Needs review' || task.status === 'In progress' || (task.status === 'Ready' && task.priority === 'High')

function toTask(card: Card, prefix: string): Task {
  return {
    id: `${prefix}-${String(card.number).padStart(2, '0')}`,
    title: card.title,
    description: card.problem ? `Problem in this file: ${card.problem}` : card.description,
    definitionOfDone: card.definitionOfDone,
    resultNotes: card.resultNotes,
    created: card.created,
    updated: card.updated,
    status: statuses.find((status) => statusKey(status) === card.status) ?? 'Backlog',
    priority: card.priority === 'high' ? 'High' : 'Normal',
    filePriority: card.priority,
    agent: card.agent,
    labels: card.problem ? ['Problem', ...card.labels] : card.labels,
    number: card.number,
    problem: Boolean(card.problem),
  }
}

const summaries: { label: string; dot: string; foot: string; match: (task: Task) => boolean }[] = [
  { label: 'Needs review', dot: 'review-dot', foot: 'Ready for you to check', match: (task) => task.status === 'Needs review' },
  { label: 'In progress', dot: 'doing-dot', foot: 'Currently being worked on', match: (task) => task.status === 'In progress' },
  { label: 'To do · high priority', dot: 'ready-dot', foot: 'Next up', match: (task) => task.status === 'Ready' && task.priority === 'High' },
]

function Icon({ name, size = 16 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const }
  const paths: Record<string, ReactNode> = {
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.3" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.3" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.3" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.3" /></>,
    board: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10h6" /></>,
    archive: <><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v11h14V8m-9 4h4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.5" /><path d="m16 16 4.5 4.5" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  }
  return <svg {...common}>{paths[name] ?? paths.grid}</svg>
}

// Menu titik tiga di kepala kolom Done (DESIGN.md, PAP-74). `popover` berada di lapisan teratas, jadi tidak terpotong papan.
function DoneColumnMenu({ onArchive }: { onArchive: () => void }) {
  const { open, button, menu, menuProps } = usePopoverMenu((box) => ({ width: 200, height: 54, left: box.right - 200 }))

  return <>
    <button ref={button} type="button" className="column-action" aria-label="Done column options" aria-haspopup="menu" aria-expanded={open} aria-controls="done-column-menu" popoverTarget="done-column-menu"><Icon name="more" size={16} /></button>
    <div {...menuProps} id="done-column-menu" className="column-menu" aria-label="Done column options">
      <button type="button" role="menuitem" onClick={() => {
        menu.current?.hidePopover()
        // Dialog mengingat elemen yang sedang fokus sebagai pemicunya.
        button.current?.focus({ preventScroll: true })
        onArchive()
      }}>Archive all Done</button>
    </div>
  </>
}

// Kartu ringkasan Home (PAP-79): satu project langsung dibuka, lebih dari satu memilih dari menu.
function SummaryCard({ label, dot, foot, matching, onOpen }: { label: string; dot: string; foot: string; matching: { id: string; name: string; count: number }[]; onOpen: (id: string) => void }) {
  const { open, button, menu, menuProps } = usePopoverMenu((box) => ({ width: Math.max(240, box.width), height: matching.length * 44 + 10, left: box.left }))
  // Menu yang sedang terbuka dipertahankan walau refresh otomatis menyisakan satu project.
  const choose = matching.length > 1 || open
  const menuId = `summary-menu-${dot}`
  const content = <>
    <span className="summary-label"><span className={`summary-dot ${dot}`} /> {label}</span>
    <strong>{matching.reduce((total, entry) => total + entry.count, 0)}</strong>
    <span className="summary-foot">{foot} {matching.length > 0 && <Icon name="chevron" size={13} />}</span>
  </>

  if (!matching.length && !open) return <div className="summary-card summary-card-empty">{content}</div>

  return <>
    <button ref={button} type="button" className="summary-card" popoverTarget={choose ? menuId : undefined} aria-haspopup={choose ? 'menu' : undefined} aria-expanded={choose ? open : undefined} aria-controls={choose ? menuId : undefined} onClick={choose ? undefined : () => onOpen(matching[0].id)}>{content}</button>
    {choose && <div {...menuProps} id={menuId} className="column-menu project-menu" aria-label={`${label}: choose a project`}>
      {matching.map((entry) => <button key={entry.id} type="button" role="menuitem" aria-label={`${entry.name}, ${entry.count} ${entry.count === 1 ? 'task' : 'tasks'}`} onClick={() => { menu.current?.hidePopover(); onOpen(entry.id) }}><span className="project-menu-name">{entry.name}</span><span className="project-menu-count">{entry.count}</span></button>)}
    </div>}
  </>
}

// Logo asli produk, diambil dari aplikasi Codex, Antigravity, Claude Code, dan Orca (Grok).
const agentLogos: Record<string, string> = { codex: codexLogo, 'claude-code': claudeLogo, claude: claudeLogo, antigravity: antigravityLogo, grok: grokLogo }

// Isian yang berbeda dari saat form dibuka.
function hasUnsavedText(form: HTMLFormElement | null) {
  return [...(form?.elements ?? [])].some((field) => {
    if (field instanceof HTMLSelectElement) return !field.selectedOptions[0]?.defaultSelected
    if (field instanceof HTMLInputElement && field.type === 'radio') return field.checked !== field.defaultChecked
    // Browser menyeragamkan akhir baris di textarea; samakan sebelum membandingkan.
    return (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && field.value !== field.defaultValue.replace(/\r\n?/g, '\n')
  })
}

function AgentAvatar({ agent }: { agent: string }) {
  const key = agent.trim().toLowerCase().replace(/\s+/g, '-')
  if (Object.hasOwn(agentLogos, key)) return <img className="avatar avatar-logo" src={agentLogos[key]} alt="" width={24} height={24} />
  // Selain agent yang dikenal: pemilik ("Me") atau nama orang, tampil sebagai huruf pertama.
  return <span className="avatar avatar-owner" aria-hidden="true">{[...agent.trim()][0]?.toUpperCase()}</span>
}

// Read-only: saving a card never sends these sections.
// Date only, even if someone typed a time into the file. Anything else is shown as written.
const dateOnly = (value: string) => value.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? value

function CardDates({ created, updated }: { created: string; updated: string }) {
  const dates = [['Created', created], ['Last updated', updated]].filter(([, value]) => value)
  if (!dates.length) return null
  return <p className="card-dates">{dates.map(([label, value]) => <span key={label}>{label} {dateOnly(value)}</span>)}</p>
}

function CardSection({ id, title, text }: { id: string; title: string; text: string }) {
  return <section className="card-section">
    <h3 id={id}>{title}</h3>
    {text ? <div className="card-section-text" role="region" aria-labelledby={id} tabIndex={0}><LinkedText text={text} /></div> : <p className="field-hint">Nothing written yet.</p>}
  </section>
}

// Muncul hanya bila deskripsi memuat baris "=== PROMPT ===" (PAP-76).
function CopyPrompt({ text }: { text: string }) {
  const [message, setMessage] = useState('')
  const prompt = promptIn(text)
  useEffect(() => setMessage(''), [prompt])
  if (!prompt) return null
  return <div className="copy-prompt">
    <button type="button" className="secondary-button" onClick={() => {
      void (async () => {
        try { await navigator.clipboard.writeText(prompt); setMessage('Copied. Paste it into your agent.') }
        catch { setMessage('Couldn’t copy. Select the text below the PROMPT line and copy it.') }
      })()
    }}>Copy prompt</button>
    <span role="status">{message}</span>
  </div>
}

// State sendiri supaya daftar tautan ikut berubah saat mengetik; diisi ulang bersama form.
function DescriptionField({ initial }: { initial: string }) {
  const [text, setText] = useState(initial)
  return <div className="description-field">
    <label>Description<textarea name="description" rows={10} defaultValue={initial} placeholder="Add context or a definition of done..." onChange={(event) => setText(event.target.value)} /></label>
    <CopyPrompt text={text} />
    <LinkList text={text} />
  </div>
}

function App() {
  const [view, setView] = useState<View>('Board')
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState(() => localStorage.getItem('project') ?? 'papan-project')
  const [addingProject, setAddingProject] = useState(false)
  const [archivingProject, setArchivingProject] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [titleError, setTitleError] = useState('')
  const [latestConflict, setLatestConflict] = useState<Card | null>(null)
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState<'close' | 'archive' | 'latest' | null>(null)
  const [confirmArchiveDone, setConfirmArchiveDone] = useState(false)
  const taskForm = useRef<HTMLFormElement>(null)
  const formBody = useRef<HTMLDivElement>(null)
  const [linkError, setLinkError] = useState('')
  // Naik saat form harus diisi ulang dari versi terbaru.
  const [formVersion, setFormVersion] = useState(0)
  const [newTaskStatus, setNewTaskStatus] = useState<Status>('Backlog')
  const [query, setQuery] = useState('')
  const [attentionOnly, setAttentionOnly] = useState(false)
  const [dragged, setDragged] = useState<Task | null>(null)
  const [dropAt, setDropAt] = useState<{ status: Status; before: number | null } | null>(null)
  const [moveError, setMoveError] = useState('')
  const [toast, setToast] = useState('')
  const [folderPath, setFolderPath] = useState('~/Projects/_papan')
  const attentionCount = tasks.filter(needsAttention).length
  const search = query.trim().toLowerCase()
  const shownTasks = tasks.filter((task) => (!attentionOnly || needsAttention(task)) && `${task.id} ${task.title} ${task.description} ${task.agent}`.toLowerCase().includes(search))

  const [overview, setOverview] = useState<Record<string, Card[]>>({})
  const [offline, setOffline] = useState(false)
  // Sudah pernah berhasil membaca daftar project beserta kartunya.
  const [loaded, setLoaded] = useState(false)
  // Naik setiap ada perubahan dari layar ini, supaya hasil baca yang sudah basi diabaikan.
  const writes = useRef(0)
  const seen = useRef('')
  const project = projects.find((item) => item.id === projectId)
  const projectName = project?.name ?? 'Papan Project'
  // Awalan nomor kartu datang dari server; ref, supaya pembacaan yang selesai belakangan memakai nilai terbaru.
  const prefixes = useRef<Record<string, string>>({})
  projects.forEach((item) => { prefixes.current[item.id] = item.prefix })
  const prefixOf = (id: string) => prefixes.current[id] ?? id.slice(0, 3).toUpperCase()
  const prefix = prefixOf(projectId)
  const cardsUrl = `/api/cards?project=${projectId}`
  const asTasks = (cards: Card[]) => cards.map((card) => toTask(card, prefixOf(projectId)))

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  async function refresh() {
    const before = writes.current
    try {
      const list = await api<Project[]>('/api/projects')
      const lists = await Promise.all(list.map((item) => api<Card[]>(`/api/cards?project=${item.id}`)))
      setOffline(false)
      if (before !== writes.current) return
      const snapshot = JSON.stringify([projectId, list, lists])
      if (snapshot === seen.current) return
      seen.current = snapshot
      setLoaded(true)
      list.forEach((item) => { prefixes.current[item.id] = item.prefix })
      setProjects(list)
      // Project tersimpan bisa sudah tidak ada di disk.
      if (!list.length) setView('Home')
      else if (!list.some((item) => item.id === projectId)) setProjectId(list[0].id)
      setOverview(Object.fromEntries(list.map((item, index) => [item.id, lists[index]])))
      const current = list.findIndex((item) => item.id === projectId)
      if (current >= 0) {
        setTasks(asTasks(lists[current]))
        setLoadError('')
      }
    } catch (error) {
      const failure = error as Error & { status?: number }
      setOffline(!failure.status)
      // Agar pembacaan berikutnya diterapkan walau isinya sama.
      seen.current = ''
      if (failure.status) setLoadError(failure.message)
    }
  }
  function retry() {
    seen.current = ''
    void refresh()
  }
  const loadFolderPath = () => { api<DataFolder>('/api/folder').then((folder) => setFolderPath(folder.path)).catch(() => {}) }
  usePoll(refresh)
  useEffect(() => { void refresh(); loadFolderPath() }, [])

  const everyProject = projects.map((item) => ({
    item,
    tasks: item.id === projectId && !loading ? tasks : (overview[item.id] ?? []).map((card) => toTask(card, item.prefix)),
  }))
  const todayTasks = summaries.flatMap(({ match }) => everyProject.flatMap(({ item, tasks }) => tasks.filter(match).map((task) => ({ item, task }))))

  useEffect(() => {
    let stale = false
    seen.current = ''
    localStorage.setItem('project', projectId)
    setLoading(true)
    setTasks([])
    setLoadError('')
    setMoveError('')
    api<Card[]>(cardsUrl)
      .then((cards) => { if (!stale) setTasks(asTasks(cards)) })
      .catch((error: Error) => { if (!stale) setLoadError(error.message) })
      .finally(() => { if (!stale) setLoading(false) })
    return () => { stale = true }
  }, [projectId])

  function openProject(id: string) {
    writes.current++
    setProjectId(id)
    setView('Board')
  }

  async function archiveAllDone() {
    const done = tasks.filter((task) => task.status === 'Done' && !task.problem)
    setSaving(true)
    setSaveError('')
    try {
      for (const task of done) {
        writes.current++
        // Papan diperbarui tiap kartu, supaya tetap benar bila berhenti di tengah jalan.
        setTasks(asTasks(await api<Card[]>(cardsUrl, 'PATCH', { number: task.number, archived: true })))
      }
      setConfirmArchiveDone(false)
      setToast(`Archived ${done.length} done task${done.length === 1 ? '' : 's'}.`)
    } catch (error) {
      setSaveError(`Couldn’t archive all done tasks: ${(error as Error).message}. Try again.`)
    } finally {
      setSaving(false)
    }
  }

  async function archiveTask(task: Task) {
    writes.current++
    setSaving(true)
    setSaveError('')
    try {
      const remaining = await api<Card[]>(cardsUrl, 'PATCH', { number: task.number, archived: true })
      writes.current++
      setTasks(asTasks(remaining))
      setActiveTask(null)
    } catch (error) {
      setSaveError(`Couldn’t archive: ${(error as Error).message}. Try again.`)
    } finally {
      setSaving(false)
    }
  }

  // Panel konflik ada di atas; gulir ke sana walau sedang mengetik di bawah.
  useEffect(() => { if (latestConflict) formBody.current?.scrollTo({ top: 0 }) }, [latestConflict])

  async function reveal(path: string) {
    setLinkError('')
    try { await api('/api/reveal', 'POST', { path }) }
    catch (error) { setLinkError(`Couldn’t show ${path} in Finder: ${(error as Error).message}`) }
  }

  function clearErrors() {
    setLinkError('')
    setSaveError('')
    setTitleError('')
    setLatestConflict(null)
    setConfirmDiscard(null)
  }

  function closeTask() {
    setConfirmDiscard(null)
    setActiveTask(null)
    setIsAdding(false)
  }

  function requestClose() {
    if (hasUnsavedText(taskForm.current)) setConfirmDiscard('close')
    else closeTask()
  }

  function requestArchive(task: Task) {
    if (hasUnsavedText(taskForm.current)) setConfirmDiscard('archive')
    else void archiveTask(task)
  }

  function loadLatest(card: Card) {
    clearErrors()
    setActiveTask(toTask(card, prefix))
    setFormVersion((version) => version + 1)
  }

  async function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    if (!title) {
      setTitleError('Enter a title, then try again.')
      event.currentTarget.querySelector<HTMLInputElement>('[name="title"]')?.focus()
      return
    }

    // Setelah konflik, "Save my version" menimpa versi yang sedang ditampilkan di panel.
    // Bila file berubah lagi sesudahnya, server menolak lagi.
    const base = latestConflict ?? (activeTask && { ...activeTask, status: statusKey(activeTask.status), priority: activeTask.filePriority })

    writes.current++
    setSaving(true)
    setSaveError('')
    try {
      const card = await api<Card>(cardsUrl, activeTask ? 'PUT' : 'POST', {
          ...(activeTask ? { number: activeTask.number } : {}),
          ...(base ? { expected: { title: base.title, description: base.description, status: base.status, priority: base.priority, agent: base.agent, labels: base.labels } } : {}),
          title,
          description: String(form.get('description') ?? ''),
          status: statusKey(String(form.get('status'))),
          priority: cardPriority(String(form.get('priority')), activeTask?.filePriority),
          agent: String(form.get('agent') ?? ''),
          labels: String(form.get('labels') ?? '').split(',').map((label) => label.trim()).filter(Boolean),
      })
      writes.current++
      setTasks((current) => activeTask ? current.map((task) => task.number === card.number ? toTask(card, prefix) : task) : [...current, toTask(card, prefix)])
      setToast(activeTask ? 'Task updated.' : 'Task created.')
      setIsAdding(false)
      setActiveTask(null)
    } catch (error) {
      const failure = error as Error & { status?: number; latest?: Card }
      if (failure.status === 409 && failure.latest) setLatestConflict(failure.latest)
      setSaveError(`Couldn’t save: ${failure.message.replace(/\.$/, '')}. Your text is still here.`)
    } finally {
      setSaving(false)
    }
  }

  async function moveTask(task: Task, status: Status, before: number | null) {
    writes.current++
    setMoveError('')
    try {
      const moved = await api<Card[]>(cardsUrl, 'PATCH', { number: task.number, status: statusKey(status), before, expected: statusKey(task.status) })
      writes.current++
      setTasks(asTasks(moved))
      setToast(`Moved ${task.id} to ${statusLabel(status)}.`)
    } catch (error) {
      setMoveError(`Couldn’t move ${task.id}: ${(error as Error).message}. Try again.`)
      api<Card[]>(cardsUrl).then((cards) => setTasks(asTasks(cards))).catch(() => {})
    }
  }

  function endDrag() {
    setDragged(null)
    setDropAt(null)
  }

  // Keyboard: Option + arrow keys move the focused card.
  async function moveWithKeys(event: KeyboardEvent<HTMLButtonElement>, task: Task) {
    if (!event.altKey || task.problem || !event.key.startsWith('Arrow')) return
    event.preventDefault()
    const column = shownTasks.filter((item) => item.status === task.status)
    const index = column.findIndex((item) => item.number === task.number)
    const side = statuses[statuses.indexOf(task.status) + (event.key === 'ArrowLeft' ? -1 : 1)]
    if (event.key === 'ArrowUp' && index > 0) await moveTask(task, task.status, column[index - 1].number)
    else if (event.key === 'ArrowDown' && index < column.length - 1) await moveTask(task, task.status, column[index + 2]?.number ?? null)
    else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && side) await moveTask(task, side, null)
    else return
    setTimeout(() => document.getElementById(task.id)?.focus())
  }

  const boardLoading = !loadError && (loading || !loaded)
  const boardEmpty = !boardLoading && !loadError && tasks.length === 0
  const taskModal = activeTask || isAdding
  const modalTask = activeTask
  // Read-only sections follow the latest file, so notes an agent adds show up while the card is open.
  const latestTask = tasks.find((task) => task.id === modalTask?.id) ?? modalTask

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="workspace-title">
          <span className="workspace-mark" aria-hidden="true">c</span>
          <span className="workspace-name">Cardwand</span>
        </div>

        <button className={`nav-item ${view === 'Home' ? 'selected' : ''}`} aria-label="Home" aria-current={view === 'Home' ? 'page' : undefined} onClick={() => setView('Home')}><Icon name="grid" /> <span className="nav-label">Home</span></button>

        <div className="sidebar-section">
          <div className="section-heading">Projects</div>
          {projects.map((item) => <button key={item.id} className={`project-nav ${view !== 'Home' && item.id === projectId ? 'active' : ''}`} aria-label={item.name} aria-current={view !== 'Home' && item.id === projectId ? 'true' : undefined} onClick={() => openProject(item.id)}>
            <ProjectGlyph name={item.name} /><span className="project-label">{item.name}</span>
          </button>)}
          <button className="add-project" onClick={() => setAddingProject(true)}><Icon name="plus" /> Add project</button>
        </div>
      </aside>

      <main className="main-area">
        <div className={toast ? 'toast' : 'sr-only'} role="status" aria-live="polite">{toast}</div>
        <div className="page-content">
          {offline && <div className="status-banner" role="alert"><span>Lost connection to the local server. Retrying… If this stays, open the app again.</span><button className="secondary-button" onClick={retry}>Try again</button></div>}
          {!offline && <BackupWarning />}
          {!offline && <SkippedNotice folderPath={folderPath} />}
          {view !== 'Home' && <>
            <div className="project-heading">
              <h1>{projectName}</h1>
              <div className="heading-actions">
                {view === 'Board' && !boardLoading && !boardEmpty && <button className="primary-button" onClick={() => { clearErrors(); setIsAdding(true) }}><Icon name="plus" size={16} /> Add task</button>}
                <button id="help-button" className="secondary-button help-button" aria-label="Help" title="Help" aria-haspopup="dialog" onClick={() => setHelpOpen(true)}>?</button>
              </div>
            </div>
            <nav className="project-tabs" aria-label="Project views">
              {([['Board', 'board'], ['Guide & memory', 'book'], ['Archive', 'archive']] as const).map(([name, icon]) => <button key={name} className={`tab ${view === name ? 'active-tab' : ''}`} aria-current={view === name ? 'page' : undefined} onClick={() => setView(name)}><Icon name={icon} size={15} /> {name}</button>)}
              {project && <button className="tab" aria-label="Project options" aria-haspopup="dialog" onClick={() => setArchivingProject(true)}><Icon name="more" size={18} /></button>}
            </nav>
          </>}

          {view === 'Board' && boardLoading && !offline && <BoardSkeleton />}
          {view === 'Board' && loadError && !offline && <p className="board-message form-error" role="alert">Couldn’t load tasks: {loadError.replace(/\.$/, '')}. <button className="secondary-button" onClick={retry}>Try again</button></p>}
          {view === 'Board' && boardEmpty && <div className="empty-state">
            <h2>No tasks yet</h2>
            <p>Add the first task for this project.</p>
            <button className="primary-button" onClick={() => { setNewTaskStatus('Backlog'); clearErrors(); setIsAdding(true) }}><Icon name="plus" size={16} /> Add task</button>
          </div>}
          {view === 'Board' && !boardLoading && tasks.length > 0 && <>
            <div className="board-toolbar">
              <label className="search-field"><Icon name="search" size={16} /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks..." aria-label="Search tasks" /></label>
              <button className="filter-chip" aria-pressed={!attentionOnly} onClick={() => setAttentionOnly(false)}>All</button>
              <button className="filter-chip" aria-pressed={attentionOnly} onClick={() => setAttentionOnly(true)}>Needs attention <span>{attentionCount}</span></button>
            </div>
            {moveError && <p className="board-message form-error" role="alert">{moveError}</p>}
            {shownTasks.length === 0 && <p className="board-message" role="status">No tasks match. Clear the search or choose All.</p>}
            <section className="board" aria-label="Project task board">
              {statuses.map((status) => {
                const columnTasks = shownTasks.filter((task) => task.status === status)
                return <div className={`board-column ${dropAt?.status === status ? 'drop-column' : ''}`} key={status}
                  onDragOver={(event) => { if (!dragged) return; event.preventDefault(); setDropAt({ status, before: null }) }}
                  onDrop={(event) => { event.preventDefault(); if (dragged && dropAt && dropAt.before !== dragged.number) void moveTask(dragged, dropAt.status, dropAt.before); endDrag() }}>
                  <div className="column-header"><div className={`column-status status-${status.toLowerCase().replaceAll(' ', '-')}`} /><h2>{statusLabel(status)}</h2><span className="column-count">{columnTasks.length}</span><div className="column-actions">{status === 'Done' && tasks.some((task) => task.status === 'Done' && !task.problem) && <DoneColumnMenu onArchive={() => { clearErrors(); setConfirmArchiveDone(true) }} />}<button id={status === 'Done' ? 'add-to-done' : undefined} className="column-action" aria-label={`Add task to ${statusLabel(status)}`} onClick={() => { setNewTaskStatus(status); clearErrors(); setIsAdding(true) }}><Icon name="plus" size={14} /></button></div></div>
                  <div className="task-stack">
                    {columnTasks.map((task, index) => <button className={`task-card ${task.problem ? 'problem' : ''} ${task.status === 'In progress' && task.agent && !task.problem ? 'working' : ''} ${dragged?.number === task.number ? 'dragging' : ''} ${dropAt?.status === status && dropAt.before === task.number ? 'drop-before' : ''}`} key={task.id} id={task.id} draggable={!task.problem}
                      onDragStart={(event) => { event.dataTransfer.setData('text/plain', task.id); event.dataTransfer.effectAllowed = 'move'; setDragged(task) }}
                      onDragEnd={endDrag}
                      onDragOver={(event) => { if (!dragged) return; event.preventDefault(); event.stopPropagation(); const box = event.currentTarget.getBoundingClientRect(); setDropAt({ status, before: event.clientY < box.top + box.height / 2 ? task.number : columnTasks[index + 1]?.number ?? null }) }}
                      onKeyDown={(event) => void moveWithKeys(event, task)}
                      onClick={() => { clearErrors(); setActiveTask(task) }}>
                      <div className="task-card-top"><span className="task-id">{task.id}</span>{task.priority === 'High' && <span className="priority-high"><span /> High</span>}</div>
                      <span className="task-title">{task.title}</span>
                      {task.description && <span className="task-description">{task.description}</span>}
                      <div className="task-labels">{task.labels.map((label) => <span className="task-label" key={label}>{label}</span>)}</div>
                      <div className="task-footer"><span className="task-agent">{task.agent ? <><AgentAvatar agent={task.agent} />{task.agent}</> : <><span className="unassigned-avatar" aria-hidden="true">?</span> Unassigned</>}</span></div>
                    </button>)}
                    {dropAt?.status === status && dropAt.before === null && <div className="drop-line" />}
                    <button className="add-card" onClick={() => { setNewTaskStatus(status); clearErrors(); setIsAdding(true) }}><Icon name="plus" size={14} /> Add task</button>
                  </div>
                </div>
              })}
            </section>
            <div className="prototype-note"><span className="note-dot" /> Drag cards to move them (keyboard: Option + arrow keys) · saved to {folderPath}</div>
          </>}

          {view === 'Home' && <section className="simple-page"><h1>Your work today</h1><p className="project-description">Here’s what needs your attention across all projects.</p>{!loaded ? !offline && (loadError ? <p className="board-message form-error" role="alert">Couldn’t load projects: {loadError.replace(/\.$/, '')}. <button className="secondary-button" onClick={retry}>Try again</button></p> : <ListSkeleton label="Loading projects" />) : !projects.length ? <HomeEmpty onAdd={() => setAddingProject(true)} onChosen={() => { loadFolderPath(); retry() }} /> : <><div className="summary-grid">{summaries.map(({ label, dot, foot, match }) => <SummaryCard key={label} label={label} dot={dot} foot={foot} matching={everyProject.map(({ item, tasks }) => ({ id: item.id, name: item.name, count: tasks.filter(match).length })).filter((entry) => entry.count)} onOpen={openProject} />)}</div><div className="home-section-title"><h2>Your projects</h2><button className="text-button" onClick={() => setAddingProject(true)}>+ Add project</button></div>{everyProject.map(({ item, tasks }) => <button key={item.id} className="home-project-card" onClick={() => openProject(item.id)}><ProjectGlyph name={item.name} large /><span className="home-project-copy">{item.name}<span className="home-project-count">{statuses.map((status) => `${statusLabel(status)} ${tasks.filter((task) => task.status === status).length}`).join(' · ')}</span></span><Icon name="chevron" size={16} /></button>)}<div className="home-section-title"><h2>Today</h2></div>{todayTasks.length ? <div className="today-list">{todayTasks.map(({ item, task }) => <button className="today-row" key={`${item.id}-${task.number}`} onClick={() => { openProject(item.id); clearErrors(); setActiveTask(task) }}><span className={`summary-dot ${task.status === 'Needs review' ? 'review-dot' : task.status === 'In progress' ? 'doing-dot' : 'ready-dot'}`} /><span className="today-task-title">{task.title}</span><span className="today-task-meta">{item.name} · {task.id} · {statusLabel(task.status)}{task.status === 'Ready' ? ' · High' : ''}</span><Icon name="chevron" size={15} /></button>)}</div> : <p className="board-message">Nothing needs your attention right now.</p>}</>}</section>}

          {view === 'Guide & memory' && <GuideMemory key={projectId} project={projectId} />}

          {view === 'Archive' && <ArchiveView key={projectId} project={projectId} prefix={prefix} onRestored={(cards) => { writes.current++; setTasks(asTasks(cards as Card[])) }} />}
        </div>
      </main>

      {confirmArchiveDone && <Dialog labelledBy="archive-done-title" returnId="add-to-done" onClose={() => setConfirmArchiveDone(false)}><h2 id="archive-done-title">Archive all Done tasks?</h2><p className="modal-description">{tasks.filter((task) => task.status === 'Done' && !task.problem).length} tasks will move to Archive. You can restore them one at a time.</p>{saveError && <p className="form-error" role="alert">{saveError}</p>}<div className="modal-actions"><button className="secondary-button" onClick={() => setConfirmArchiveDone(false)}>Cancel</button><button className="danger-button" disabled={saving} onClick={() => void archiveAllDone()}>{saving ? 'Archiving…' : 'Archive all Done'}</button></div></Dialog>}
      {modalTask?.problem && <Dialog labelledBy="problem-title" returnId={modalTask.id} onClose={() => setActiveTask(null)}>
        <div className="modal-topline"><span className="task-id">{modalTask.id}</span><button className="icon-button" onClick={() => setActiveTask(null)} aria-label="Close" autoFocus><Icon name="close" /></button></div>
        <h2 id="problem-title">This card file has a problem</h2>
        <div className="problem-detail">
          <p className="form-error">{modalTask.description}</p>
          <p>Open <code>{folderPath}/{projectId}/tugas/T-{String(modalTask.number).padStart(3, '0')}.md</code>, fix it, and save. The card updates by itself.</p>
          <p>The app won’t change this file while it has a problem.</p>
        </div>
        <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setActiveTask(null)}>Close</button></div>
      </Dialog>}

      {taskModal && !modalTask?.problem && <Dialog wide labelledBy="modal-title" returnId={modalTask?.id} onClose={requestClose}>
        <header className="card-header">
          <div className="modal-topline"><span className="task-id">{modalTask?.id ?? 'NEW TASK'}</span><button className="icon-button" onClick={requestClose} aria-label="Close"><Icon name="close" /></button></div>
          <h2 id="modal-title">{modalTask ? 'Edit task' : 'Add a task'}</h2>
          {!modalTask && <p className="modal-description">Keep the task clear so an agent can pick it up without extra explanation.</p>}
        </header>
        <RevealContext value={reveal}>
          <form key={formVersion} ref={taskForm} onSubmit={saveTask} className="task-form card-form" noValidate>
            <div className="card-body" ref={formBody}>
              {latestConflict && <section className="conflict-panel" aria-live="polite"><strong>Latest saved version</strong><p><b>Title:</b> {latestConflict.title}</p><p><b>Description:</b> {latestConflict.description || 'No description'}</p><p><b>Status:</b> {statusLabel(toTask(latestConflict, prefix).status)} · <b>Priority:</b> {latestConflict.priority}</p><p><b>Assigned to:</b> {latestConflict.agent || 'Nobody'} · <b>Labels:</b> {latestConflict.labels.join(', ') || 'None'}</p><p>Your draft is still in the form. “Save my version” replaces the saved one with everything in the form, including fields you didn’t change.</p><button type="button" className="secondary-button" disabled={saving} onClick={() => setConfirmDiscard('latest')}>Use latest version</button></section>}
              <fieldset className="card-columns" disabled={saving}>
                <div className="card-column">
                  <label>Title<input name="title" defaultValue={modalTask?.title ?? ''} placeholder="What needs to be done?" required autoFocus aria-invalid={!!titleError} onChange={() => setTitleError('')} />{titleError && <span className="form-error" role="alert">{titleError}</span>}</label>
                  <DescriptionField initial={modalTask?.description ?? ''} />
                  {latestTask && <><CardSection id="card-done" title="Definition of done" text={latestTask.definitionOfDone} /><CardSection id="card-notes" title="Result notes" text={latestTask.resultNotes} /></>}
                </div>
                <div className="card-column card-settings">
                  <label>Status<span className="select-field"><select name="status" defaultValue={modalTask?.status ?? newTaskStatus}>{statuses.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select><Icon name="chevron" size={16} /></span></label>
                  <fieldset className="priority-field"><legend>Priority</legend><div className="priority-options">{(['High', 'Normal'] as const).map((priority) => <label key={priority} className={`priority-option priority-${priority.toLowerCase()}`}><input type="radio" name="priority" value={priority} defaultChecked={(modalTask?.priority ?? 'Normal') === priority} /><span className="priority-dot" />{priority}</label>)}</div></fieldset>
                  <label>Assigned to<span className="select-field"><select name="agent" defaultValue={modalTask?.agent ?? ''}>{[['', 'Unassigned'], ['Me', 'Me'], ['claude-code', 'Claude Code'], ['codex', 'Codex'], ['antigravity', 'Antigravity'], ['grok', 'Grok'], ...(modalTask?.agent && !['', 'Me', 'claude-code', 'codex', 'antigravity', 'grok'].includes(modalTask.agent) ? [[modalTask.agent, modalTask.agent]] : [])].map(([value, label]) => <option key={value || 'unassigned'} value={value}>{label}</option>)}</select><Icon name="chevron" size={16} /></span></label>
                  <label>Labels<input name="labels" defaultValue={modalTask?.labels.join(', ') ?? ''} placeholder="docs, safety, n4" /><span className="field-hint">Separate labels with commas.</span></label>
                  {latestTask && <CardDates created={latestTask.created} updated={latestTask.updated} />}
                </div>
              </fieldset>
            </div>
            <div className="card-footer">
              {saveError && <p className="form-error" role="alert">{saveError}</p>}
              {linkError && <p className="form-error" role="alert">{linkError}</p>}
              <div className="modal-actions">{modalTask && <button type="button" className="secondary-button archive-button" disabled={saving} onClick={() => requestArchive(modalTask)}>Archive task</button>}<button type="button" className="secondary-button" onClick={requestClose}>{modalTask ? 'Close' : 'Cancel'}</button><button type="submit" className="primary-button" disabled={saving}>{saving ? 'Saving…' : latestConflict ? 'Save my version' : saveError ? 'Try again' : modalTask ? 'Save changes' : 'Add task'}</button></div>
            </div>
          </form>
        </RevealContext>
      </Dialog>}
      {confirmDiscard && taskModal && <Dialog labelledBy="discard-title" onClose={() => setConfirmDiscard(null)}>
        <h2 id="discard-title">{confirmDiscard === 'latest' ? 'Use the latest version?' : 'Discard unsaved changes?'}</h2>
        <p className="modal-description">{confirmDiscard === 'archive' ? 'The task will be archived as it was last saved. What you typed since then will be lost.' : confirmDiscard === 'latest' ? 'The form will be filled with the latest saved version. Your draft will be lost.' : 'What you typed in this task will be lost.'}</p>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={() => setConfirmDiscard(null)} autoFocus>Keep editing</button>
          <button type="button" className="danger-button" onClick={() => { if (confirmDiscard === 'archive' && modalTask) { setConfirmDiscard(null); void archiveTask(modalTask) } else if (confirmDiscard === 'latest' && latestConflict) loadLatest(latestConflict); else closeTask() }}>{confirmDiscard === 'archive' ? 'Discard and archive' : confirmDiscard === 'latest' ? 'Discard my draft' : 'Discard changes'}</button>
        </div>
      </Dialog>}
      {helpOpen && <HelpPanel returnId="help-button" onClose={() => setHelpOpen(false)} />}
      {archivingProject && project && <ArchiveProjectDialog project={project} folderPath={folderPath} onClose={() => setArchivingProject(false)} onArchived={(remaining) => {
        writes.current++
        setProjects(remaining)
        setArchivingProject(false)
        if (remaining.length) setProjectId(remaining[0].id)
        setView('Home')
        setToast(`Archived ${project.name}.`)
      }} />}
      {addingProject && <ProjectForm folderPath={folderPath} onClose={() => setAddingProject(false)} onCreated={(created) => { setProjects((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name))); setAddingProject(false); openProject(created.id) }} />}
    </div>
  )
}

export default App
