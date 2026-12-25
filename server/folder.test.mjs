// Tes pilih folder data. HOME diarahkan ke folder sementara, jadi pengaturan asli tidak tersentuh.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, beforeEach, test } from 'node:test'

const home = await mkdtemp(join(tmpdir(), 'papan-folder-'))
process.env.HOME = home
delete process.env.PAPAN_DIR
const settings = join(home, 'Library', 'Application Support', 'Papan', 'settings.json')
const chosen = join(home, 'pindahan')
// Tiap impor dengan query baru meniru server yang dinyalakan ulang.
let starts = 0
const start = () => import(`./papan.mjs?start=${++starts}`)

const makeBoard = async (folder) => {
  await mkdir(join(folder, 'uji', 'tugas'), { recursive: true })
  await writeFile(join(folder, 'uji', 'project.md'), '---\nname: Uji\nstatus: active\n---\n')
}

beforeEach(async () => {
  for (const name of await readdir(home)) await rm(join(home, name), { recursive: true, force: true })
})
after(() => rm(home, { recursive: true, force: true }))

test('folder pilihan dipakai dan tetap berlaku setelah server dinyalakan ulang', async () => {
  await makeBoard(chosen)
  const papan = await start()
  assert.deepEqual(await papan.dataFolder(), { path: '~/Projects/_papan', exists: false, locked: false })
  assert.deepEqual(await papan.chooseFolder(async () => `${chosen}/`), { path: '~/pindahan', exists: true, locked: false })
  assert.deepEqual(await papan.listProjects(), [{ id: 'uji', name: 'Uji', prefix: 'UJI' }])
  assert.deepEqual(await (await start()).listProjects(), [{ id: 'uji', name: 'Uji', prefix: 'UJI' }])
  assert.deepEqual((await readdir(chosen)).sort(), ['uji'])
})

test('folder kosong diterima; dibatalkan tidak mengubah apa pun', async () => {
  const papan = await start()
  assert.equal((await papan.chooseFolder(async () => null)).exists, false)
  await assert.rejects(readFile(settings), { code: 'ENOENT' })
  await mkdir(chosen)
  await writeFile(join(chosen, '.DS_Store'), 'x')
  assert.equal((await papan.chooseFolder(async () => chosen)).exists, true)
})

test('folder berisi file lain ditolak dan tidak disimpan', async () => {
  await mkdir(join(chosen, 'kode'), { recursive: true })
  await writeFile(join(chosen, 'kode', 'project.md'), 'bukan papan')
  const papan = await start()
  await assert.rejects(papan.chooseFolder(async () => chosen), { code: 'INVALID' })
  await assert.rejects(readFile(settings), { code: 'ENOENT' })
  assert.equal((await papan.dataFolder()).path, '~/Projects/_papan')
})

test('folder yang masih ada tidak bisa diganti; pengaturan rusak kembali ke bawaan', async (t) => {
  await makeBoard(join(home, 'Projects', '_papan'))
  await mkdir(join(home, 'Library', 'Application Support', 'Papan'), { recursive: true })
  await writeFile(settings, 'rusak')
  t.mock.method(console, 'warn', () => {})
  const papan = await start()
  assert.equal((await papan.dataFolder()).path, '~/Projects/_papan')
  await assert.rejects(papan.chooseFolder(async () => assert.fail('tidak boleh dibuka')), { code: 'CONFLICT' })
})

test('PAPAN_DIR menang atas folder pilihan', async (t) => {
  await makeBoard(chosen)
  await (await start()).chooseFolder(async () => chosen)
  process.env.PAPAN_DIR = join(home, 'dari-env')
  t.after(() => { delete process.env.PAPAN_DIR })
  const papan = await start()
  assert.deepEqual(await papan.dataFolder(), { path: '~/dari-env', exists: false, locked: true })
  await assert.rejects(papan.chooseFolder(async () => chosen), { code: 'CONFLICT' })
})

test('POST /api/folder menolak asal lain, dan cadangan Git mengikuti folder pilihan', async (t) => {
  await makeBoard(chosen)
  const httpServer = new EventEmitter()
  let handler
  let picks = 0
  ;(await start()).papanApi({ pickFolder: async () => { picks++; return chosen } })
    .configureServer({ httpServer, middlewares: { use: (_path, fn) => { handler = fn } } })
  httpServer.emit('listening')
  const server = createServer((req, res) => { req.url = req.url.replace(/^\/api/, ''); handler(req, res) })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => { server.close(); httpServer.emit('close') })
  const post = (headers) => new Promise((done, failed) => {
    const req = request({ port: server.address().port, host: '127.0.0.1', method: 'POST', path: '/api/folder', headers: { 'content-type': 'application/json', ...headers } }, (res) => { res.resume(); done(res.statusCode) })
    req.on('error', failed)
    req.end('{}')
  })
  assert.equal(await post({ origin: 'http://evil.example' }), 403)
  assert.equal(picks, 0)
  assert.equal(await post({}), 200)
  const log = () => { try { return execFileSync('git', ['-C', chosen, 'log', '--format=%an'], { encoding: 'utf8', stdio: 'pipe' }).trim() } catch { return '' } }
  for (let i = 0; i < 200 && !log(); i++) await new Promise((done) => setTimeout(done, 50))
  assert.equal(log(), 'Papan')
})
