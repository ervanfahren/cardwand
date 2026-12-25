// Tes commit otomatis. Semua repo dibuat di folder sementara, bukan ~/Projects/_papan.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { commitFolder, startBackup } from './backup.mjs'

let base
let root
let card
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim()
const count = () => { try { return Number(git('rev-list', '--count', 'HEAD')) } catch { return 0 } }
const until = async (check) => {
  for (let i = 0; i < 200; i++) { if (check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) }
  assert.fail('waktu tunggu habis')
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'papan-backup-'))
  root = join(base, '_papan')
  card = join(root, 'uji', 'tugas', 'T-001.md')
  await mkdir(join(root, 'uji', 'tugas'), { recursive: true })
  await writeFile(card, 'isi lama\n')
})
afterEach(() => rm(base, { recursive: true, force: true }))

test('isi lama dan file yang terhapus bisa dipulihkan', async () => {
  assert.equal(await commitFolder(root), true)
  assert.equal(await readFile(card, 'utf8'), 'isi lama\n')
  await writeFile(card, 'isi baru\n')
  assert.equal(await commitFolder(root), true)
  assert.equal(git('show', 'HEAD~1:uji/tugas/T-001.md'), 'isi lama')
  await rm(card)
  assert.equal(await commitFolder(root), true)
  git('restore', '--source=HEAD~2', '--', 'uji/tugas/T-001.md')
  assert.equal(await readFile(card, 'utf8'), 'isi lama\n')
})

test('tanpa perubahan tidak ada commit; file sementara diabaikan', async () => {
  await commitFolder(root)
  await writeFile(join(root, '.DS_Store'), 'x')
  await writeFile(join(root, 'uji', 'tugas', '.tmp-abc'), 'x')
  await writeFile(join(root, 'uji', 'memori.md.tmp-abc'), 'x')
  assert.equal(await commitFolder(root), false)
  assert.equal(count(), 1)
})

test('folder yang belum ada tidak dibuat', async () => {
  root = join(base, 'tidak-ada')
  assert.equal(await commitFolder(root), false)
  await assert.rejects(readFile(root), { code: 'ENOENT' })
})

test('repo yang sudah ada dan repo di folder induk tidak disentuh', async () => {
  execFileSync('git', ['init', '--quiet', base])
  await commitFolder(root)
  assert.equal(execFileSync('git', ['-C', base, 'ls-files'], { encoding: 'utf8' }), '')
  await rm(join(root, '.git'), { recursive: true })
  execFileSync('git', ['init', '--quiet', root])
  await assert.rejects(commitFolder(root), /already has its own Git repository/)
  assert.equal(git('ls-files'), '')
})

test('commit saat mulai, setelah perubahan tenang, dan berhenti saat ditutup', async () => {
  const stop = startBackup(root, { quiet: 100 })
  try {
    await until(() => count() === 1)
    await writeFile(card, 'diubah agent\n')
    await until(() => count() === 2)
    assert.equal(git('show', 'HEAD:uji/tugas/T-001.md'), 'diubah agent')
  } finally { await stop() }
  await writeFile(card, 'setelah berhenti\n')
  await new Promise((resolve) => setTimeout(resolve, 400))
  assert.equal(count(), 2)
})

test('kunci Git yang tertinggal dilaporkan sekali, lalu commit dicoba lagi', async (t) => {
  await commitFolder(root)
  await writeFile(card, 'baru\n')
  const lock = join(root, '.git', 'index.lock')
  await writeFile(lock, '')
  const warn = t.mock.method(console, 'warn', () => {})
  const stop = startBackup(root, { every: 100 })
  try {
    await until(() => warn.mock.callCount() > 0)
    await new Promise((resolve) => setTimeout(resolve, 400))
    assert.equal(warn.mock.callCount(), 1)
    await rm(lock)
    await until(() => count() === 2)
  } finally { await stop() }
})

test('file dan folder tanpa izin baca dilaporkan, file lain tetap tercatat', async () => {
  const locked = join(root, 'uji', 'rahasia.md')
  const folder = join(root, 'uji', 'tertutup')
  await mkdir(folder)
  await writeFile(locked, 'isi lama\n')
  await writeFile(join(folder, 'a.md'), 'a\n')
  await commitFolder(root)
  await writeFile(locked, 'isi baru\n')
  await chmod(locked, 0o000)
  await chmod(folder, 0o000)
  try {
    await writeFile(card, 'kartu baru\n')
    const skipped = []
    assert.equal(await commitFolder(root, skipped), true)
    assert.deepEqual(skipped.map((item) => `${item.reason} ${item.path}`).sort(), ['unreadable uji/rahasia.md', 'unreadable uji/tertutup'])
    assert.equal(git('show', 'HEAD:uji/tugas/T-001.md'), 'kartu baru')
    // Versi terakhir yang sempat tercatat tidak dianggap terhapus.
    assert.equal(git('show', 'HEAD:uji/rahasia.md'), 'isi lama')
    assert.equal(git('show', 'HEAD:uji/tertutup/a.md'), 'a')
  } finally { // Sebelum afterEach, yang menghapus folder ini.
    await chmod(locked, 0o644)
    await chmod(folder, 0o755)
  }
})

test('folder dengan repo Git sendiri dilaporkan, dengan atau tanpa commit', async () => {
  for (const name of ['kosong', 'berisi']) {
    const repo = join(root, 'uji', name)
    execFileSync('git', ['init', '--quiet', repo])
    await writeFile(join(repo, 'x.md'), 'x\n')
  }
  const repo = join(root, 'uji', 'berisi')
  execFileSync('git', ['-C', repo, 'add', '--all'])
  execFileSync('git', ['-C', repo, '-c', 'user.name=a', '-c', 'user.email=a@a', 'commit', '--quiet', '-m', '1'])
  const skipped = []
  assert.equal(await commitFolder(root, skipped), true)
  assert.deepEqual(skipped.map((item) => `${item.reason} ${item.path}`).sort(), ['repository uji/berisi', 'repository uji/kosong'])
  assert.equal(git('show', 'HEAD:uji/tugas/T-001.md'), 'isi lama')
})

test('status berisi kegagalan commit, lalu bersih setelah pulih', async (t) => {
  await commitFolder(root)
  await writeFile(card, 'baru\n')
  const lock = join(root, '.git', 'index.lock')
  await writeFile(lock, '')
  t.mock.method(console, 'warn', () => {})
  const stop = startBackup(root, { every: 100 })
  try {
    await until(() => stop.status().error.includes('index.lock'))
    await rm(lock)
    await until(() => stop.status().error === '')
  } finally { await stop() }
})
