// Server lokal: membaca dan membuat kartu Markdown di ~/Projects/_papan/ (lihat docs/04-skema-data.md).
import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { link, lstat, mkdir, readdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startBackup } from './backup.mjs'

// Folder data: PAPAN_DIR, lalu folder yang dipilih dari Home, lalu ~/Projects/_papan.
const settingsFile = join(homedir(), 'Library', 'Application Support', 'Papan', 'settings.json')

function savedFolder() {
  try {
    const { folder } = JSON.parse(readFileSync(settingsFile, 'utf8'))
    return typeof folder === 'string' ? folder : ''
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn(`[papan] Can't read ${settingsFile}: ${error.message}`)
    return ''
  }
}

let root = process.env.PAPAN_DIR || savedFolder() || join(homedir(), 'Projects', '_papan')
const defaultProject = 'papan-project'
// Nama folder project; diawali huruf/angka, jadi `..` dan folder percobaan `_...` tidak bisa dipakai.
const projectId = /^[a-z0-9][a-z0-9-]*$/

function tasksDirOf(project) {
  if (!projectId.test(project)) throw fail('NOT_FOUND', 'Unknown project')
  return join(root, project, 'tugas')
}

export const statuses = ['backlog', 'ready', 'in-progress', 'needs-review', 'done']
const priorities = ['low', 'medium', 'high']
const cardFile = /^T-(\d+)\.md$/

const fail = (code, message) => Object.assign(new Error(message), { code })
const brokenCard = 'Fix the problem in this card file first'
const today = () => new Date().toLocaleDateString('sv-SE')

// Baris di deskripsi yang mirip judul bagian diberi `\` di file, supaya tidak dianggap awal bagian berikutnya.
const escapeSections = (text) => text.replace(/^(?=\\*## (?:Definition of done|Result notes))/gm, '\\')
const unescapeSections = (text) => text.replace(/^\\(?=\\*## (?:Definition of done|Result notes))/gm, '')

// Isi satu bagian, sampai judul bagian berikutnya atau akhir file.
function sectionOf(body, name) {
  const pattern = new RegExp(`^## ${name}[ \\t]*\\r?$([\\s\\S]*?)(?=^## (?:Description|Definition of done|Result notes)[ \\t]*\\r?$|(?![\\s\\S]))`, 'm')
  return body.match(pattern)?.[1].trim().replace(/\r\n/g, '\n') ?? ''
}

// BOM = tanda tak terlihat di awal file dari sebagian editor. Diabaikan saat membaca, dipertahankan saat menyimpan.
const bomOf = (text) => text.startsWith('\uFEFF') ? '\uFEFF' : ''

// Pisahkan nilai dari komentar `# ...` di ujung baris. Judul tanpa tanda kutip dibiarkan utuh.
function splitValue(key, raw) {
  const text = raw.trim()
  const quoted = text.match(/^("(?:\\.|[^"\\])*")(\s+#.*)?$/)
  const found = quoted ?? (key === 'title' ? null : text.match(/^(\[.*\])(\s+#.*)?$/) ?? text.match(/^(.*?)((?:^|\s+)#.*)?$/))
  return found ? { value: found[1], comment: found[2]?.trim() ?? '' } : { value: text, comment: '' }
}

const withComment = (line, comment) => comment ? `${line} ${comment}` : line
const commentOf = (key, line) => splitValue(key, line.slice(key.length + 1)).comment

function unquote(value) {
  if (/^'.*'$/.test(value)) return value.slice(1, -1)
  if (/^".*"$/.test(value)) { try { return JSON.parse(value) } catch { return value } }
  return value
}

// Label yang ditulis berbaris (`- bug`) di bawah `labels:` pada baris `at`; `end` = baris sesudah butir terakhir.
function labelBlock(lines, at) {
  const items = []
  let end = at + 1
  if (at < 0 || splitValue('labels', lines[at].slice('labels:'.length)).value) return { items, end }
  for (let index = at + 1; index < lines.length && /^\s*(-(\s.*)?|#.*)?$/.test(lines[index]); index++) {
    const item = lines[index].match(/^(\s*)-(?:\s+(.*))?$/)
    if (!item) continue
    end = index + 1
    const label = unquote(splitValue('label', item[2] ?? '').value)
    if (label) items.push({ label, indent: item[1], line: lines[index] })
  }
  return { items, end }
}

export function parseCard(file, content) {
  const text = content.slice(bomOf(content).length)
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  const meta = {}
  let badTitle = false
  const lines = (match?.[1] ?? '').split(/\r?\n/)
  for (const line of lines) {
    const pair = line.match(/^(\w+):\s*(.*)$/)
    if (!pair) continue
    let { value } = splitValue(pair[1], pair[2])
    if (value.startsWith('"')) { try { value = JSON.parse(value) } catch { if (pair[1] === 'title') badTitle = true } }
    meta[pair[1]] = value
  }
  // `Done` atau `In Progress` dibaca sebagai nilai bakunya.
  const choice = (value) => String(value ?? '').toLowerCase().replace(/[ _]+/g, '-')
  const status = choice(meta.status)
  const priority = choice(meta.priority)
  const archived = choice(meta.archived)
  const block = labelBlock(lines, lines.findIndex((line) => line.startsWith('labels:')))
  const labels = block.items.length
    ? block.items.map((item) => item.label)
    : (meta.labels ?? '').replace(/^\[|\]$/g, '').split(',').map((label) => unquote(label.trim())).filter(Boolean)
  const problems = []
  if (badTitle) problems.push('title has unmatched or unescaped quotes')
  if (!match) problems.push('frontmatter is missing')
  if (match && !meta.title) problems.push('title is missing')
  if (match && !statuses.includes(status)) problems.push(`unknown status "${meta.status ?? ''}"`)
  if (meta.priority && !priorities.includes(priority)) problems.push(`unknown priority "${meta.priority}"`)
  if (meta.archived && !['true', 'false'].includes(archived)) problems.push(`archived must be true or false, not "${meta.archived}"`)
  const body = match?.[2] ?? text
  const description = body.match(/^## Description[ \t]*\r?\n([\s\S]*?)(?=^## (?:Definition of done|Result notes)|(?![\s\S]))/m)?.[1].trim().replace(/\r\n/g, '\n') ?? ''
  return {
    number: Number(file.match(cardFile)[1]),
    title: meta.title || file,
    description: unescapeSections(description),
    definitionOfDone: sectionOf(body, 'Definition of done'),
    resultNotes: sectionOf(body, 'Result notes'),
    created: meta.created ?? '',
    updated: meta.updated ?? '',
    status: statuses.includes(status) ? status : 'backlog',
    priority: priorities.includes(priority) ? priority : 'medium',
    agent: meta.agent ?? '',
    labels,
    archived: archived === 'true',
    order: Number.isFinite(Number.parseFloat(meta.order)) ? Number.parseFloat(meta.order) : Number(file.match(cardFile)[1]) * 1000,
    problem: problems.join(', '),
  }
}

async function cardNames(tasksDir) {
  try { return (await readdir(tasksDir)).filter((name) => cardFile.test(name)) }
  catch (error) { if (error.code === 'ENOENT') return []; throw error }
}

const unreadableReasons = { EACCES: 'no permission to read it', EPERM: 'no permission to read it', EISDIR: 'it is a folder, not a file', ENOENT: 'it links to a file that doesn’t exist', ELOOP: 'it is a link that points to itself' }

const numberOf = (name) => Number(name.match(cardFile)[1])

// Nama file menurut nomornya, karena agent bisa menulis `T-7.md`, bukan `T-007.md`.
async function cardPath(tasksDir, number) {
  const found = (await cardNames(tasksDir)).filter((name) => numberOf(name) === number)
  if (found.length > 1) throw fail('INVALID', brokenCard)
  return join(tasksDir, found[0] ?? `T-${String(number).padStart(3, '0')}.md`)
}

// Kesalahan baca hanya menandai kartu itu; null = file sudah hilang sejak daftar folder dibaca.
async function readCard(tasksDir, name) {
  const path = join(tasksDir, name)
  try { return parseCard(name, await readFile(path, 'utf8')) }
  catch (error) {
    if (error.code === 'ENOENT' && !await lstat(path).catch(() => null)) return null
    return { ...parseCard(name, ''), problem: `the file can’t be read (${unreadableReasons[error.code] ?? error.code ?? error.message})` }
  }
}

export async function listCards(project = defaultProject, { archived = false } = {}) {
  const tasksDir = tasksDirOf(project)
  const names = (await cardNames(tasksDir)).sort()
  const cards = await Promise.all(names.map(async (name) => {
    const card = await readCard(tasksDir, name)
    const same = names.filter((other) => numberOf(other) === numberOf(name))
    if (!card || same.length === 1) return card
    const duplicate = `${same.join(' and ')} have the same number, so rename one of them`
    return { ...card, problem: [duplicate, card.problem].filter(Boolean).join(', ') }
  }))
  return cards.filter((card) => card?.archived === archived).sort((a, b) => a.order - b.order || a.number - b.number)
}

const oneLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

export async function createCard(input, project = defaultProject) {
  const tasksDir = tasksDirOf(project)
  const title = oneLine(input.title)
  if (!title) throw fail('INVALID', 'Title is required')
  // Folder project yang hilang atau diganti nama tidak dibuat ulang diam-diam.
  if (!(await listProjects()).some((item) => item.id === project)) throw fail('NOT_FOUND', 'This project folder is no longer available. Reload the page and choose another project')
  const labels = Array.isArray(input.labels) ? input.labels.map(oneLine).filter(Boolean) : []
  const existing = await listCards(project)
  const status = statuses.includes(input.status) ? input.status : 'backlog'
  const order = Math.max(0, ...existing.filter((card) => !card.archived && card.status === status).map((card) => card.order)) + 1000
  const text = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `status: ${status}`,
    `priority: ${priorities.includes(input.priority) ? input.priority : 'medium'}`,
    `agent: ${oneLine(input.agent)}`,
    ...(labels.length ? [`labels: [${labels.join(', ')}]`] : []),
    'archived: false',
    `created: ${today()}`,
    `updated: ${today()}`,
    `order: ${order}`,
    '---',
    '## Description',
    '',
    escapeSections(String(input.description ?? '').trim()),
    '',
    '## Definition of done',
    '',
    '## Result notes',
    '',
  ].join('\n')

  await mkdir(tasksDir, { recursive: true })
  // Tulis ke file sementara dulu; link() gagal bila nomor sudah dipakai, jadi file lama tidak tertimpa.
  const temp = join(tasksDir, `.tmp-${randomUUID()}`)
  await writeFile(temp, text, { flag: 'wx' })
  try {
    // Nomor selalu naik: di Mac, `t-008.md` menempati nama `T-008.md` walau tidak terhitung sebagai kartu.
    for (let tried = 0; ;) {
      const number = Math.max(tried, ...(await cardNames(tasksDir)).map(numberOf)) + 1
      tried = number
      const name = `T-${String(number).padStart(3, '0')}.md`
      try { await link(temp, join(tasksDir, name)); return parseCard(name, text) }
      catch (error) { if (error.code !== 'EEXIST') throw error }
    }
  } finally {
    await unlink(temp)
  }
}

// Simpan, geser, dan arsip kartu antre satu per satu: tiap penulisan membaca file setelah penulisan sebelumnya
// selesai, jadi simpan kedua yang datang bersamaan kena pemeriksaan konflik. Hanya berlaku dalam satu proses server.
let lastCardWrite = Promise.resolve()
function inTurn(write) {
  return (input, project = defaultProject) => {
    const result = lastCardWrite.then(() => write(input, project))
    lastCardWrite = result.catch(() => {})
    return result
  }
}

export const updateCard = inTurn(saveCard)
export const moveCard = inTurn(placeCard)
export const archiveCard = inTurn(setArchived)

async function saveCard(input, project) {
  const tasksDir = tasksDirOf(project)
  const number = Number(input.number)
  if (!Number.isInteger(number) || number < 1) throw fail('INVALID', 'Invalid card number')
  const path = await cardPath(tasksDir, number)
  const name = basename(path)
  let original
  try { original = await readFile(path, 'utf8') }
  catch (error) { if (error.code === 'ENOENT') throw fail('NOT_FOUND', 'Card not found'); throw fail('INVALID', brokenCard) }
  const bom = bomOf(original)
  const match = original.slice(bom.length).match(/^(---\r?\n[\s\S]*?\r?\n---\r?\n?)([\s\S]*)$/)
  if (!match) throw fail('INVALID', brokenCard)
  const title = oneLine(input.title)
  if (!title) throw fail('INVALID', 'Title is required')
  const latestCard = parseCard(name, original)
  if (latestCard.problem) throw fail('INVALID', brokenCard)
  if (input.expected && JSON.stringify(input.expected) !== JSON.stringify({ title: latestCard.title, description: latestCard.description, status: latestCard.status, priority: latestCard.priority, agent: latestCard.agent, labels: latestCard.labels })) {
    throw Object.assign(new Error('This card changed while you were editing it.'), { code: 'CONFLICT', latest: latestCard })
  }
  const replacements = {
    title: JSON.stringify(title),
    status: statuses.includes(input.status) ? input.status : 'backlog',
    priority: priorities.includes(input.priority) ? input.priority : 'medium',
    agent: JSON.stringify(oneLine(input.agent)),
    labels: Array.isArray(input.labels) ? input.labels.map(oneLine).filter(Boolean) : [],
    updated: today(),
  }
  // Akhir baris mengikuti file asli, supaya file CRLF tidak menjadi campuran.
  const eol = match[1].startsWith('---\r\n') ? '\r\n' : '\n'
  const lines = match[1].trimEnd().split(/\r?\n/).slice(1, -1)
  // Isian yang barisnya belum ada ditambahkan, kecuali nilainya sama dengan bawaan.
  const unchanged = { priority: latestCard.priority, agent: latestCard.agent }
  for (const [key, value] of Object.entries(replacements)) {
    const isLine = (line) => line.startsWith(`${key}:`)
    const found = lines.findIndex(isLine)
    if (key === 'labels') {
      // Label yang tidak berubah dibiarkan persis seperti tulisan aslinya.
      if (JSON.stringify(value) === JSON.stringify(latestCard.labels)) continue
      const comment = found >= 0 ? commentOf(key, lines[found]) : ''
      const block = labelBlock(lines, found)
      if (block.items.length) {
        // Daftar berbaris tetap berbaris; komentarnya ikut disimpan.
        const comments = lines.slice(found + 1, block.end).filter((line) => /^\s*#/.test(line))
        const items = value.map((label) => block.items.find((item) => item.label === label)?.line
          ?? `${block.items[0].indent}- ${/(^|\s)#|^["']/.test(label) ? JSON.stringify(label) : label}`)
        const head = value.length ? [lines[found]] : comment ? [comment] : []
        lines.splice(found, block.end - found, ...head, ...comments, ...items)
        continue
      }
      const kept = lines.filter((line) => !isLine(line))
      const archivedAt = kept.findIndex((line) => line.startsWith('archived:'))
      const at = found >= 0 ? found : archivedAt >= 0 ? archivedAt : kept.length
      if (value.length) kept.splice(at, 0, withComment(`labels: [${value.join(', ')}]`, comment))
      else if (comment) kept.splice(at, 0, comment)
      lines.splice(0, lines.length, ...kept)
    } else if (found >= 0) {
      lines.forEach((line, index) => { if (isLine(line)) lines[index] = withComment(`${key}: ${value}`, commentOf(key, line)) })
    } else if (!(key in unchanged) || oneLine(input[key]) !== unchanged[key]) {
      lines.push(`${key}: ${value}`)
    }
  }
  const frontmatter = ['---', ...lines, '---', ''].join(eol)
  const description = escapeSections(String(input.description ?? '').replace(/\r\n/g, '\n').trim()).replace(/\n/g, eol)
  const section = /(^## Description[ \t]*(?:\r?\n|(?![\s\S])))[\s\S]*?(?=^## (?:Definition of done|Result notes)|(?![\s\S]))/m
  let body = match[2]
  if (section.test(body)) {
    // Fungsi pengganti, supaya `$` di deskripsi tidak ditafsirkan.
    body = body.replace(section, (_, heading) => `${heading.trimEnd()}${eol}${eol}${description}${eol}${eol}`)
  } else if (description) {
    const next = body.search(/^## (?:Definition of done|Result notes)/m)
    const at = next < 0 ? body.length : next
    const before = body.slice(0, at)
    const gap = before && !before.endsWith('\n') ? eol + eol : ''
    body = `${before}${gap}## Description${eol}${eol}${description}${eol}${eol}${body.slice(at)}`
  }
  const text = bom + frontmatter + body
  // rename() mengganti file sekaligus, jadi pembaca tidak pernah melihat file setengah jadi.
  const temp = join(tasksDir, `.tmp-${randomUUID()}`)
  await writeFile(temp, text, { flag: 'wx' })
  try { await rename(temp, path) }
  catch (error) { await unlink(temp); throw error }
  return parseCard(name, text)
}

async function writeMeta(tasksDir, number, values) {
  const path = await cardPath(tasksDir, number)
  const original = await readFile(path, 'utf8')
  const bom = bomOf(original)
  const match = original.slice(bom.length).match(/^(---\r?\n)([\s\S]*?)(\r?\n---[\s\S]*)$/)
  if (!match) throw fail('INVALID', 'Card file has invalid frontmatter')
  const eol = match[1].slice(3)
  const lines = match[2].split(/\r?\n/)
  for (const [key, value] of Object.entries(values)) {
    const index = lines.findIndex((line) => line.startsWith(`${key}:`))
    if (index >= 0) lines[index] = withComment(`${key}: ${value}`, commentOf(key, lines[index]))
    else lines.push(`${key}: ${value}`)
  }
  const temp = join(tasksDir, `.tmp-${randomUUID()}`)
  await writeFile(temp, bom + match[1] + lines.join(eol) + match[3], { flag: 'wx' })
  await rename(temp, path)
}

// Pindahkan kartu ke kolom `status`, sebelum kartu `before` (null = paling bawah).
async function placeCard(input, project) {
  const tasksDir = tasksDirOf(project)
  const cards = await listCards(project)
  const card = cards.find((item) => item.number === input.number)
  if (!card) throw fail('NOT_FOUND', 'Card not found')
  if (card.problem) throw fail('INVALID', brokenCard)
  if (!statuses.includes(input.status)) throw fail('INVALID', 'Unknown status')
  if (input.expected && input.expected !== card.status) throw fail('CONFLICT', 'This card was already moved')

  const column = cards.filter((item) => item.status === input.status && item.number !== card.number)
  const found = column.findIndex((item) => item.number === input.before)
  const index = found < 0 ? column.length : found
  const previous = column[index - 1]?.order
  const next = column[index]?.order
  const order = previous === undefined ? (next === undefined ? card.order : next - 1000) : next === undefined ? previous + 1000 : (previous + next) / 2
  const values = card.status === input.status ? {} : { status: input.status, updated: today() }

  if ((previous === undefined || order > previous) && (next === undefined || order < next)) {
    await writeMeta(tasksDir, card.number, { ...values, order })
  } else {
    // Tidak ada celah angka (urutan kembar): nomori ulang kolom ini.
    column.splice(index, 0, card)
    for (const [position, item] of column.entries()) {
      if (item.problem) continue
      await writeMeta(tasksDir, item.number, { ...(item === card ? values : {}), order: (position + 1) * 1000 })
    }
  }
  return listCards(project)
}

// Arsip hanya mengubah isian `archived`; file tidak pernah dihapus.
async function setArchived(input, project) {
  const card = (await listCards(project, { archived: !input.archived })).find((item) => item.number === input.number)
  if (!card) throw fail('NOT_FOUND', input.archived ? 'Card not found' : 'Card is not in the archive')
  if (card.problem) throw fail('INVALID', brokenCard)
  await writeMeta(tasksDirOf(project), card.number, { archived: input.archived, updated: today() })
  return listCards(project)
}

async function readOptional(path) {
  try { return await readFile(path, 'utf8') }
  catch (error) { if (error.code === 'ENOENT') return null; throw error }
}

const frontmatterOf = (text) => text.slice(bomOf(text).length).match(/^---\r?\n[\s\S]*?\r?\n---/)?.[0] ?? ''

// Penulisan project.md antre satu per satu, supaya arsip dan penyimpanan awalan tidak saling menimpa.
let projectQueue = Promise.resolve()
function queued(task) {
  const run = projectQueue.then(task)
  projectQueue = run.catch(() => {})
  return run
}

// Ganti frontmatter project.md saja; BOM dan isi lainnya tetap.
async function writeHead(path, original, head, next) {
  const temp = `${path}.tmp-${randomUUID()}`
  const bom = bomOf(original)
  await writeFile(temp, bom + next + original.slice(bom.length + head.length), { flag: 'wx' })
  await rename(temp, path)
}

const setLine = (head, key, value) => {
  const line = new RegExp(`^${key}:[^\\r\\n]*`, 'm')
  return line.test(head) ? head.replace(line, `${key}: ${value}`) : head.replace(/(\r?\n)---$/, `$1${key}: ${value}$1---`)
}

// Arsip project hanya mengubah `status` di project.md; folder dan kartunya tetap utuh.
export async function archiveProject(project) {
  tasksDirOf(project)
  await queued(async () => {
    const path = join(root, project, 'project.md')
    const original = await readOptional(path)
    if (original === null) throw fail('NOT_FOUND', 'Project not found')
    const head = frontmatterOf(original)
    if (!head) throw fail('INVALID', 'Fix the frontmatter in project.md first')
    await writeHead(path, original, head, setLine(head, 'status', 'archived'))
  })
  return listProjects()
}

// Menyingkat folder home menjadi ~ untuk ditampilkan.
const homePath = (path) => path.startsWith(homedir() + sep) ? `~${path.slice(homedir().length)}` : path

// Dipakai Home untuk menjelaskan folder yang dicari bila belum ada.
export async function dataFolder() {
  const path = homePath(root)
  const locked = Boolean(process.env.PAPAN_DIR)
  try { await readdir(root); return { path, exists: true, locked } }
  catch (error) { if (error.code === 'ENOENT') return { path, exists: false, locked }; throw error }
}

// Hanya folder kosong atau folder papan yang diterima: cadangan Git mencatat seluruh isi folder data.
async function checkFolder(folder) {
  const entries = await readdir(folder, { withFileTypes: true })
  if (entries.every((entry) => entry.name === '.DS_Store')) return
  if (entries.some((entry) => entry.isFile() && ['PANDUAN.md', 'MEMORI.md'].includes(entry.name))) return
  for (const entry of entries) {
    if (!entry.isDirectory() || !projectId.test(entry.name)) continue
    const found = (name) => stat(join(folder, entry.name, name)).catch(() => null)
    if ((await found('project.md'))?.isFile() && (await found('tugas'))?.isDirectory()) return
  }
  throw fail('INVALID', 'That folder has other files in it. Choose your _papan folder or an empty folder.')
}

// Jendela pilih folder bawaan macOS, karena browser tidak bisa memberi server alamat folder. null = dibatalkan.
function pickWithFinder() {
  const script = ['activate', 'POSIX path of (choose folder with prompt "Choose your Papan data folder")']
  return new Promise((done, failed) => {
    execFile('osascript', script.flatMap((line) => ['-e', line]), { timeout: 600_000 }, (error, stdout, stderr) => {
      if (!error) done(stdout.replace(/\n$/, ''))
      else if (stderr.includes('-128')) done(null)
      else failed(new Error('Couldn’t open the folder window. Try again.'))
    })
  })
}

let choosing = false

// Hanya mengganti folder yang dibaca; tidak ada file data yang dipindah, ditimpa, atau dihapus.
export async function chooseFolder(pick = pickWithFinder) {
  if (process.env.PAPAN_DIR) throw fail('CONFLICT', 'The data folder is set by PAPAN_DIR')
  if (choosing) throw fail('CONFLICT', 'The folder window is already open')
  choosing = true
  try {
    if ((await dataFolder()).exists) throw fail('CONFLICT', 'Your data folder is available again')
    const picked = await pick()
    if (picked === null) return dataFolder()
    const folder = resolve(picked)
    await checkFolder(folder)
    await mkdir(dirname(settingsFile), { recursive: true })
    const temp = `${settingsFile}.tmp-${randomUUID()}`
    await writeFile(temp, `${JSON.stringify({ folder }, null, 2)}\n`, { flag: 'wx' })
    await rename(temp, settingsFile)
    root = folder
    return dataFolder()
  } finally {
    choosing = false
  }
}

// Awalan nomor kartu (`PAP` pada PAP-61). Tiga huruf pertama; bila sudah dipakai, dicari yang lain (Papan Mobile: PAM).
function freePrefix(id, taken) {
  const words = id.split('-').filter(Boolean)
  const letters = words.join('').toUpperCase()
  const base = letters.slice(0, 3)
  const options = [
    base,
    ...words.slice(1).map((word) => (words[0].slice(0, 2) + word[0]).toUpperCase()),
    ...[...letters.slice(3)].map((letter) => letters.slice(0, 2) + letter),
  ]
  const found = options.find((option) => !taken.has(option))
  if (found) return found
  let number = 2
  while (taken.has(`${base}${number}`)) number++
  return `${base}${number}`
}

async function readProjects() {
  let entries
  try { entries = await readdir(root, { withFileTypes: true }) }
  catch (error) { if (error.code === 'ENOENT') return []; throw error }
  const found = await Promise.all(entries.filter((entry) => entry.isDirectory() && projectId.test(entry.name)).map(async ({ name: id }) => {
    const path = join(root, id, 'project.md')
    const text = await readOptional(path)
    if (text === null) return null
    const head = frontmatterOf(text)
    const name = text.match(/^name:[ \t]*(.+)$/m)?.[1].trim().replace(/^"(.*)"$/, '$1')
    const written = unquote(splitValue('prefix', head.match(/^prefix:([^\r\n]*)/m)?.[1] ?? '').value)
    const saved = /^[a-z0-9]{1,6}$/i.test(written) ? written.toUpperCase() : ''
    return { id, name: name || id, path, text, head, written, saved, archived: /^status:[ \t]*"?archived"?[ \t]*$/m.test(head) }
  }))
  // Project yang diarsipkan ikut dihitung, supaya awalannya tidak bentrok saat dikembalikan.
  // Urutan giliran: yang sudah punya awalan, lalu Papan Project, lalu yang aktif, lalu menurut nama folder.
  const rank = (item) => [!item.saved, item.id !== defaultProject, item.archived].map(Number).join('')
  const projects = found.filter(Boolean).sort((a, b) => rank(a).localeCompare(rank(b)) || a.id.localeCompare(b.id))
  const taken = new Set()
  for (const item of projects) {
    item.prefix = item.saved && !taken.has(item.saved) ? item.saved : freePrefix(item.id, taken)
    taken.add(item.prefix)
    // Isian yang tidak dikenali dibiarkan, tidak diperbaiki diam-diam.
    if (!item.head || item.prefix === item.saved || (item.written && !item.saved)) continue
    try { await writeHead(item.path, item.text, item.head, setLine(item.head, 'prefix', item.prefix)) }
    catch (error) { console.warn(`[papan] Can't save the card prefix in ${item.path}: ${error.message}`) }
  }
  return projects.filter((item) => !item.archived)
    .map(({ id, name, prefix }) => ({ id, name, prefix }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function listProjects() {
  return queued(readProjects)
}

// Nama berawalan `.` (tersembunyi) atau `_` (sengaja disembunyikan) tidak dilaporkan.
const hidden = (name) => /^[._]/.test(name)

async function entriesOf(path) {
  try { return (await readdir(path, { withFileTypes: true })).filter((entry) => !hidden(entry.name)).sort((a, b) => a.name.localeCompare(b.name)) }
  catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return []; throw error }
}

// Folder project dan file kartu yang tidak tampil karena namanya atau isinya meleset. Hanya membaca.
export async function listSkipped() {
  const skipped = []
  for (const entry of await entriesOf(root)) {
    const { name } = entry
    const link = entry.isSymbolicLink()
    if (!entry.isDirectory() && !(link && (await stat(join(root, name)).catch(() => null))?.isDirectory())) continue
    const skip = (reason) => skipped.push({ path: `${name}/`, reason })
    if (link) { skip('link'); continue }
    if (!projectId.test(name)) { skip('folder-name'); continue }
    const text = await readOptional(join(root, name, 'project.md'))
    if (text === null) { skip('no-project-file'); continue }
    // Project yang diarsipkan memang disembunyikan.
    if (/^status:[ \t]*"?archived"?[ \t]*$/m.test(frontmatterOf(text))) continue
    for (const file of await entriesOf(join(root, name, 'tugas'))) {
      if (!cardFile.test(file.name)) skipped.push({ path: `${name}/tugas/${file.name}`, reason: 'card-name' })
    }
  }
  return skipped
}

// Isi kartu pertama tiap project: langkah dan prompt siap salin (templates/setup-card.template.md).
const templates = join(dirname(fileURLToPath(import.meta.url)), '..', 'templates')

async function setupCard(name, id) {
  const values = { name, id, board: homePath(root), template: homePath(join(templates, 'AGENTS.template.md')) }
  return (await readFile(join(templates, 'setup-card.template.md'), 'utf8')).trim().replace(/\{\{(\w+)\}\}/g, (_, key) => values[key])
}

export async function createProject(input) {
  const name = oneLine(input.name)
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (!id) throw fail('INVALID', 'Enter a name with at least one letter or number')
  // Dibaca lebih dulu: bila gagal, tidak ada project setengah jadi.
  const setup = await setupCard(name, id)
  await mkdir(root, { recursive: true })
  // Awalan project lama disimpan dulu, supaya project baru tidak mengambilnya.
  await listProjects()
  try { await mkdir(join(root, id)) }
  catch (error) { if (error.code === 'EEXIST') throw fail('CONFLICT', `A project folder named “${id}” already exists. Choose another name.`); throw error }
  await mkdir(join(root, id, 'tugas'))
  const files = {
    'panduan.md': `# Guide: ${name}\n`,
    'memori.md': `# Memory: ${name}\n`,
    'project.md': `---\nname: ${name}\nrepo: \nstatus: active\n---\n`,
  }
  for (const [file, text] of Object.entries(files)) await writeFile(join(root, id, file), text, { flag: 'wx' })
  await createCard({
    title: 'Connect this project to its work folder',
    status: 'backlog',
    priority: 'medium',
    agent: 'Me',
    description: setup,
  }, id)
  return (await listProjects()).find((item) => item.id === id)
}

// Panduan dan memori: umum di akar `_papan`, sisanya di folder project.
const documents = { 'shared-guide': ['PANDUAN.md'], 'shared-memory': ['MEMORI.md'], guide: ['panduan.md', true], memory: ['memori.md', true] }

function documentPath(doc, project) {
  if (!Object.hasOwn(documents, doc)) throw fail('NOT_FOUND', 'Unknown document')
  const [file, perProject] = documents[doc]
  tasksDirOf(project)
  return perProject ? join(root, project, file) : join(root, file)
}

// `content: null` berarti file belum ada.
export async function readDocument(doc, project = defaultProject) {
  return { content: await readOptional(documentPath(doc, project)) }
}

export async function saveDocument(input, doc, project = defaultProject) {
  const path = documentPath(doc, project)
  if (typeof input.content !== 'string') throw fail('INVALID', 'Content is required')
  const current = await readOptional(path)
  // Textarea browser memakai LF, jadi bandingkan tanpa CR lalu kembalikan akhir baris asli.
  const plain = (text) => text?.replace(/\r\n/g, '\n') ?? null
  if (plain(current) !== plain(input.expected ?? null)) throw Object.assign(fail('CONFLICT', 'This file changed while you were editing it.'), { latest: { content: current } })
  const content = current?.includes('\r\n') ? plain(input.content).replace(/\n/g, '\r\n') : input.content
  const temp = `${path}.tmp-${randomUUID()}`
  await writeFile(temp, content, { flag: 'wx' })
  await rename(temp, path)
  return { content }
}

// Hanya menampilkan di Finder (`-R`): file tidak dibuka, tidak dijalankan, dan isinya tidak dibaca.
// PAPAN_OPEN mengganti perintah `open` saat uji coba.
function showInFinder(path) {
  return new Promise((done, failed) => {
    execFile(process.env.PAPAN_OPEN || '/usr/bin/open', ['-R', path], { timeout: 10_000 }, (error) => {
      if (error) failed(new Error('Finder didn’t respond. Try again.'))
      else done()
    })
  })
}

export async function revealPath(input, reveal = showInFinder) {
  const given = typeof input?.path === 'string' ? input.path : ''
  const path = given.startsWith('~/') ? join(homedir(), given.slice(2)) : given
  if (!isAbsolute(path) || path.includes('\0')) throw fail('INVALID', 'Use a full path that starts with / or ~/.')
  let real
  try { real = await realpath(path) }
  catch (error) {
    if (['ENOENT', 'ENOTDIR', 'ENAMETOOLONG', 'ELOOP'].includes(error.code)) throw fail('NOT_FOUND', 'That file or folder doesn’t exist on this Mac.')
    throw new Error('This path can’t be checked. Check its permissions in Finder.')
  }
  // Diperiksa sesudah realpath, supaya symlink tidak bisa membawa keluar dari folder home.
  if (!real.startsWith(`${await realpath(homedir())}${sep}`)) throw fail('INVALID', 'Only files and folders inside your home folder can be shown.')
  await reveal(real)
  return { ok: true }
}

function send(res, code, data) {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
}

const localHost = /^(127\.0\.0\.1|localhost)(:\d+)?$/
const maxRequestCharacters = 1_000_000

export function papanApi({ pickFolder, reveal } = {}) {
  let stopBackup
  return {
    name: 'papan-api',
    configureServer(server) {
      // Hanya saat server benar-benar menyala; `npm test` dan `npm run build` tidak membuat commit.
      server.httpServer?.once('listening', () => {
        stopBackup = startBackup(root)
        server.httpServer.once('close', () => stopBackup())
      })
      server.middlewares.use('/api', async (req, res) => {
        const { host = '', origin } = req.headers
        if (!localHost.test(host) || (origin && origin !== `http://${host}`)) return send(res, 403, { error: 'Forbidden' })
        try {
          const url = new URL(req.url, 'http://localhost')
          const project = url.searchParams.get('project') || defaultProject
          const doc = url.searchParams.get('doc')
          const route = url.pathname
          if (!['/cards', '/projects', '/docs', '/folder', '/backup', '/skipped', '/reveal'].includes(route)) return send(res, 404, { error: 'Not found' })
          if (req.method === 'GET' && route !== '/reveal') {
            if (route === '/folder') return send(res, 200, await dataFolder())
            if (route === '/backup') return send(res, 200, stopBackup?.status() ?? { error: '', skipped: [] })
            if (route === '/projects') return send(res, 200, await listProjects())
            if (route === '/skipped') return send(res, 200, await listSkipped())
            if (route === '/docs') return send(res, 200, await readDocument(doc, project))
            return send(res, 200, await listCards(project, { archived: url.searchParams.get('archived') === '1' }))
          }
          const allowed = { '/cards': ['POST', 'PUT', 'PATCH'], '/projects': ['POST', 'PATCH'], '/docs': ['PUT'], '/folder': ['POST'], '/backup': [], '/skipped': [], '/reveal': ['POST'] }
          if (!allowed[route].includes(req.method)) return send(res, 405, { error: 'Method not allowed' })
          if (!req.headers['content-type']?.startsWith('application/json')) return send(res, 415, { error: 'JSON only' })
          let body = ''
          req.setEncoding('utf8')
          for await (const chunk of req) {
            body += chunk
            if (body.length > maxRequestCharacters) return send(res, 413, { error: `Save failed: the limit is ${maxRequestCharacters.toLocaleString('en-US')} characters. Shorten the content or split it into smaller parts, then try again.` })
          }
          let input
          try { input = JSON.parse(body) ?? {} } catch { return send(res, 400, { error: 'Invalid JSON' }) }
          if (route === '/reveal') return send(res, 200, await revealPath(input, reveal))
          if (route === '/folder') {
            const folder = await chooseFolder(pickFolder)
            // Cadangan Git pindah ke folder yang baru dipakai.
            if (folder.exists && stopBackup) {
              void stopBackup()
              stopBackup = startBackup(root)
            }
            return send(res, 200, folder)
          }
          if (route === '/projects' && req.method === 'PATCH') return send(res, 200, await archiveProject(String(input.id ?? '')))
          if (route === '/projects') return send(res, 201, await createProject(input))
          if (route === '/docs') return send(res, 200, await saveDocument(input, doc, project))
          if (req.method === 'PATCH') return send(res, 200, typeof input.archived === 'boolean' ? await archiveCard(input, project) : await moveCard(input, project))
          return req.method === 'PUT' ? send(res, 200, await updateCard(input, project)) : send(res, 201, await createCard(input, project))
        } catch (error) {
          return send(res, error.code === 'CONFLICT' ? 409 : error.code === 'INVALID' ? 400 : error.code === 'NOT_FOUND' ? 404 : 500, { error: error.message, latest: error.latest })
        }
      })
    },
  }
}
