// Commit otomatis folder _papan ke Git, supaya isi lama bisa dipulihkan (lihat docs/06-pemulihan.md).
import { execFile } from 'node:child_process'
import { watch } from 'node:fs'
import { appendFile, readdir, stat } from 'node:fs/promises'
import { devNull } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const exists = (path) => stat(path).then(() => true, (error) => { if (error.code === 'ENOENT') return false; throw error })

// Lepas dari pengaturan Git pribadi (tanda tangan, hook, identitas) dan dari variabel GIT_* milik proses induk.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: devNull,
  GIT_CONFIG_NOSYSTEM: '1',
  LC_ALL: 'C', // Pesan Git dibaca untuk mencari file yang terlewat.
  GIT_AUTHOR_NAME: 'Papan', GIT_AUTHOR_EMAIL: 'papan@localhost',
  GIT_COMMITTER_NAME: 'Papan', GIT_COMMITTER_EMAIL: 'papan@localhost',
}

// Git hanya menyimpan penunjuk untuk folder yang punya repo sendiri, jadi isinya perlu diberitahukan.
async function nestedRepos(root, dir = '') {
  let entries
  try { entries = await readdir(join(root, dir), { withFileTypes: true }) }
  catch { return [] } // Folder yang tidak bisa dibaca dilaporkan oleh Git.
  const own = dir && entries.find((entry) => entry.name === '.git')
  if (own && (!own.isDirectory() || await exists(join(root, dir, '.git', 'HEAD')).catch(() => true))) return [dir]
  const folders = entries.filter((entry) => entry.isDirectory() && entry.name !== '.git')
  return (await Promise.all(folders.map((entry) => nestedRepos(root, dir ? `${dir}/${entry.name}` : entry.name)))).flat()
}

// Baris stderr `git add` yang berarti satu file atau folder terlewat.
const skippedLine = /^(?:error: open\("(.+)"\): |warning: could not open directory '(.+?)\/?': |error: '(.+?)\/?' does not have a commit checked out)/gm

// Catat isi folder saat ini. Mengembalikan true bila ada commit baru; yang terlewat ditambahkan ke `skipped`.
export async function commitFolder(root, skipped = []) {
  // --git-dir eksplisit, supaya tidak pernah menyentuh repo lain di folder induk.
  const exec = (...args) => run('git', [`--git-dir=${join(root, '.git')}`, `--work-tree=${root}`, ...args], { cwd: root, env, timeout: 30_000, maxBuffer: 50_000_000 })
  const git = async (...args) => (await exec(...args)).stdout
  if (!await exists(root)) return false
  if (!await exists(join(root, '.git'))) {
    await run('git', ['init', '--quiet', '--initial-branch=main', root], { env, timeout: 30_000 })
    await appendFile(join(root, '.git', 'info', 'exclude'), '.DS_Store\n.tmp-*\n*.tmp-*\n')
    await git('config', 'papan.autocommit', 'true')
  } else if ((await git('config', '--local', '--default', '', '--get', 'papan.autocommit')).trim() !== 'true') {
    // Repo yang bukan buatan app tidak disentuh.
    throw new Error(`${root} already has its own Git repository`)
  }
  // Satu file yang tidak bisa dibaca tidak boleh menggagalkan cadangan file lain.
  let partial
  const { stderr } = await exec('add', '--all', '--ignore-errors').catch((error) => {
    if (error.code !== 1) throw error
    partial = error
    return error
  })
  const repos = await nestedRepos(root)
  const unreadable = [...stderr.matchAll(skippedLine)].map((match) => match[1] ?? match[2] ?? match[3]).filter((path) => !repos.includes(path))
  skipped.push(...repos.map((path) => ({ path, reason: 'repository' })), ...unreadable.map((path) => ({ path, reason: 'unreadable' })))
  const files = (await git('diff', '--cached', '--name-only', '--no-renames', '-z')).split('\0').filter(Boolean)
  if (files.length) {
    const more = files.length > 3 ? ` (+${files.length - 3} more)` : ''
    await git('commit', '--quiet', '-m', `Auto-commit: ${files.slice(0, 3).join(', ')}${more}`)
  }
  // Git gagal sebagian tanpa file yang bisa disebut: jangan dianggap berhasil.
  if (partial && !stderr.match(skippedLine)) throw partial
  return files.length > 0
}

// Pesan untuk ditampilkan di app; rincian lengkap tetap di Terminal.
function explain(message) {
  if (message.includes('index.lock')) return 'A leftover lock file is blocking Git. If no other Git command is running, delete .git/index.lock in your data folder.'
  if (message.includes('already has its own Git repository')) return 'Your data folder has its own Git repository, so Papan doesn’t commit to it.'
  return `Git said: “${message.split('\n').findLast((line) => /^(fatal|error):/.test(line)) ?? message.split('\n')[0]}”. Check the Terminal window for details.`
}

// Commit saat mulai, setelah perubahan tenang `quiet` ms, dan paling lambat tiap `every` ms.
export function startBackup(root, { quiet = 5_000, every = 60_000 } = {}) {
  let watcher
  let timer
  let running
  let again = false
  let stopped = false
  let lastError = ''
  let lastSkipped = ''
  let status = { error: '', skipped: [] }

  const commit = () => {
    if (stopped) return
    if (running) { again = true; return }
    const skipped = []
    running = commitFolder(root, skipped)
      .then(() => {
        lastError = ''
        status = { error: '', skipped }
        const list = skipped.map((item) => `${item.path} (${item.reason})`).join(', ')
        if (list && list !== lastSkipped) console.warn(`[papan] Not backed up: ${list}`)
        lastSkipped = list
      })
      .catch((error) => {
        // Kegagalan tidak boleh mengganggu app; pesan yang sama cukup sekali.
        const message = String(error.stderr || error.message).trim()
        if (message !== lastError) console.warn(`[papan] Auto-commit failed, will retry: ${message}`)
        lastError = message
        status = { error: explain(message), skipped }
      })
      .finally(() => { running = undefined; if (again) { again = false; commit() } })
  }
  const listen = () => {
    if (watcher) return
    try {
      watcher = watch(root, { recursive: true, persistent: false }, (_event, file) => {
        if (file && /^\.git(?:[\\/]|$)/.test(file)) return
        clearTimeout(timer)
        timer = setTimeout(commit, quiet)
        timer.unref()
      })
      watcher.on('error', () => { watcher?.close(); watcher = undefined })
    } catch { watcher = undefined } // Folder belum ada: dicoba lagi pada putaran berikutnya.
  }

  listen()
  commit()
  const interval = setInterval(() => { listen(); commit() }, every)
  interval.unref()

  const stop = async () => {
    stopped = true
    clearInterval(interval)
    clearTimeout(timer)
    watcher?.close()
    await running
  }
  // Hasil percobaan commit terakhir.
  stop.status = () => status
  return stop
}
