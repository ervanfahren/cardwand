// Tampilkan di Finder (PAP-73): `npm test`. HOME sementara dan `open` palsu; Finder tidak pernah dibuka.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile, chmod } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, beforeEach, describe, test } from 'node:test'

const base = await realpath(await mkdtemp(join(tmpdir(), 'papan-reveal-')))
const home = join(base, 'home')
const outside = join(base, 'luar')
process.env.HOME = home
process.env.PAPAN_DIR = join(home, '_papan')
const { papanApi, revealPath } = await import('./papan.mjs')

await mkdir(join(home, 'Folder Saya'), { recursive: true })
await mkdir(outside)
await mkdir(`${home}-lain`)
await writeFile(join(home, 'catatan.md'), 'rahasia')
await writeFile(join(outside, 'x.md'), '')
await symlink(outside, join(home, 'keluar'))
await symlink(join(home, 'catatan.md'), join(home, 'pintasan'))

const shown = []
const reveal = async (path) => { shown.push(path) }
beforeEach(() => { shown.length = 0 })
after(() => rm(base, { recursive: true, force: true }))

test('file dan folder di dalam home ditampilkan; isinya tidak dikirim', async () => {
  for (const path of ['~/catatan.md', join(home, 'Folder Saya'), '~/pintasan']) assert.deepEqual(await revealPath({ path }, reveal), { ok: true })
  assert.deepEqual(shown, [join(home, 'catatan.md'), join(home, 'Folder Saya'), join(home, 'catatan.md')])
})

test('ditolak: di luar home, symlink keluar, tidak ada, dan bukan path penuh', async () => {
  const cases = [
    ['INVALID', /inside your home/, outside], ['INVALID', /inside your home/, '~/../luar/x.md'], ['INVALID', /inside your home/, '~/keluar/x.md'],
    ['INVALID', /inside your home/, home], ['INVALID', /inside your home/, `${home}-lain`], ['NOT_FOUND', /doesn’t exist/, '~/tidak-ada'],
    ['NOT_FOUND', /doesn’t exist/, '~/catatan.md/anak'], ['INVALID', /full path/, 'catatan.md'], ['INVALID', /full path/, '-a'],
    ['INVALID', /full path/, '~/a\0b'], ['INVALID', /full path/, 7], ['INVALID', /full path/, undefined],
  ]
  for (const [code, message, path] of cases) await assert.rejects(revealPath({ path }, reveal), { code, message }, String(path))
  assert.deepEqual(shown, [])
})

test('perintah bawaan memanggil `open -R` tanpa shell', async () => {
  const log = join(base, 'argumen')
  const fake = join(base, 'open-palsu')
  await writeFile(fake, `#!/bin/sh\nprintf '%s\\n' "$@" > '${log}'\n`)
  await chmod(fake, 0o755)
  process.env.PAPAN_OPEN = fake
  const name = 'a $(touch kena); b'
  await writeFile(join(home, name), '')
  await revealPath({ path: `~/${name}` })
  assert.equal(await readFile(log, 'utf8'), `-R\n${join(home, name)}\n`)
  delete process.env.PAPAN_OPEN
})

describe('POST /api/reveal', () => {
  let server
  let port
  before(async () => {
    let handler
    papanApi({ reveal }).configureServer({ middlewares: { use: (_path, fn) => { handler = fn } } })
    server = createServer((req, res) => { req.url = req.url.replace(/^\/api/, ''); handler(req, res) })
    await new Promise((done) => server.listen(0, '127.0.0.1', done))
    port = server.address().port
  })
  after(() => new Promise((done) => server.close(done)))

  const call = ({ method = 'POST', path = '~/catatan.md', headers = {} } = {}) => new Promise((done, failed) => {
    const req = request({ host: '127.0.0.1', port, method, path: '/api/reveal', headers: { 'content-type': 'application/json', ...headers } }, (res) => {
      let text = ''
      res.on('data', (chunk) => { text += chunk })
      res.on('end', () => done({ status: res.statusCode, data: JSON.parse(text) }))
    })
    req.on('error', failed)
    req.end(method === 'GET' ? undefined : JSON.stringify({ path }))
  })

  test('berhasil dari halaman sendiri', async () => {
    assert.deepEqual(await call({ headers: { origin: `http://127.0.0.1:${port}` } }), { status: 200, data: { ok: true } })
    assert.equal(shown.length, 1)
  })

  test('asal lain, host lain, metode lain, dan jenis isi lain ditolak', async () => {
    const cases = [
      [403, { headers: { origin: 'http://evil.example' } }], [403, { headers: { origin: 'null' } }],
      [403, { headers: { origin: 'http://localhost:9999' } }], [403, { headers: { host: 'evil.example' } }],
      [405, { method: 'GET' }], [405, { method: 'PUT' }], [405, { method: 'OPTIONS' }], [415, { headers: { 'content-type': 'text/plain' } }],
    ]
    for (const [status, options] of cases) assert.equal((await call(options)).status, status, JSON.stringify(options))
    assert.deepEqual(shown, [])
  })

  test('penolakan path membawa pesan yang jelas', async () => {
    const result = await call({ path: '~/keluar' })
    assert.equal(result.status, 400)
    assert.match(result.data.error, /inside your home/)
    assert.equal((await call({ path: '~/tidak-ada' })).status, 404)
  })
})
