// Tes QA (PAP-51): alur pemakaian, keutuhan file, API, performa, dan bug yang sudah diketahui.
// Semua data ada di folder sementara. ID di nama tes merujuk ke docs/08-rencana-uji.md.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, beforeEach, describe, test } from 'node:test'

const root = await mkdtemp(join(tmpdir(), 'papan-qa-'))
process.env.PAPAN_DIR = root
const papan = await import('./papan.mjs')
const { cardPriority } = await import('../src/priority.ts')

const project = 'uji'
const projectDir = join(root, project)
const tasksDir = join(projectDir, 'tugas')
const fileOf = (number) => join(tasksDir, `T-${String(number).padStart(3, '0')}.md`)
const get = (number) => readFile(fileOf(number), 'utf8')

const cardText = ({ status = 'ready', priority = 'medium', extra = [], notes = '- catatan agent' } = {}) => [
  '---', 'title: "Judul"', `status: ${status}`, `priority: ${priority}`, 'agent: codex', 'archived: false',
  'created: 2026-01-01', 'updated: 2026-01-01', ...extra, '---',
  '## Description', '', 'Isi', '', '## Definition of done', '', '- [ ] butir', '', '## Result notes', notes, '',
].join('\n')
const put = (number, options) => writeFile(fileOf(number), cardText(options))

// Sama seperti yang dikirim layar saat menekan "Save changes" (lihat saveTask di src/App.tsx):
// layar mengirim priority asli sebagai pembanding, dan memilih High atau Normal (cardPriority).
const asScreen = (card) => ({
  title: card.title, description: card.description, status: card.status,
  priority: card.priority, agent: card.agent, labels: card.labels,
})

beforeEach(async () => {
  await rm(root, { recursive: true, force: true })
  await mkdir(tasksDir, { recursive: true })
  await writeFile(join(projectDir, 'project.md'), '---\nname: Uji\nrepo: \nstatus: active\n---\n')
})
after(() => rm(root, { recursive: true, force: true }))

describe('alur pemakaian harian (J01)', () => {
  test('buat, kerjakan oleh agent, periksa, selesai, arsip, pulihkan', async () => {
    const created = await papan.createCard({ title: 'Fitur', status: 'ready', agent: 'codex' }, project)

    // Agent menulis langsung ke file, tanpa server.
    const text = await get(created.number)
    await writeFile(fileOf(created.number), text.replace('status: ready', 'status: needs-review').replace('## Result notes\n', '## Result notes\n- hasil agent\n'))
    assert.equal((await papan.listCards(project))[0].status, 'needs-review')

    await papan.moveCard({ number: created.number, status: 'done', expected: 'needs-review' }, project)
    await papan.archiveCard({ number: created.number, archived: true }, project)
    const [restored] = await papan.archiveCard({ number: created.number, archived: false }, project)
    assert.equal(restored.status, 'done')
    assert.match(await get(created.number), /- hasil agent/)
  })
})

describe('keutuhan file (L)', () => {
  test('L12 geser dan arsip mempertahankan isian tak dikenal, catatan, dan CRLF', async () => {
    await writeFile(fileOf(1), cardText({ extra: ['due-date: besok'] }).replaceAll('\n', '\r\n'))
    await papan.moveCard({ number: 1, status: 'done' }, project)
    await papan.archiveCard({ number: 1, archived: true }, project)
    const text = await get(1)
    for (const kept of ['due-date: besok', '- catatan agent', '- [ ] butir', 'status: done', 'archived: true']) assert.ok(text.includes(kept), kept)
    assert.doesNotMatch(text, /(?<!\r)\n/)
  })

  test('L13 geser berulang di celah yang sama tetap berurutan', async () => {
    for (const number of [1, 2, 3]) await put(number)
    let expected = [1, 2, 3]
    for (let i = 0; i < 80; i++) {
      // Kartu terbawah disisipkan di antara dua kartu teratas, sampai celah angkanya habis.
      const [first, second, last] = expected
      expected = [first, last, second]
      const cards = await papan.moveCard({ number: last, status: 'ready', before: second }, project)
      assert.deepEqual(cards.map((card) => card.number), expected, `langkah ${i}`)
    }
  })

  test('L14 file rusak tidak disentuh oleh geser atau arsip', async () => {
    const broken = cardText({ status: 'nanti' })
    await writeFile(fileOf(1), broken)
    await assert.rejects(papan.moveCard({ number: 1, status: 'done' }, project), { code: 'INVALID' })
    await assert.rejects(papan.archiveCard({ number: 1, archived: true }, project), { code: 'INVALID' })
    assert.equal(await get(1), broken)
  })

  test('L15 perubahan agent di catatan bertahan saat geser', async () => {
    await put(1)
    await put(1, { notes: '- catatan terbaru' })
    await papan.moveCard({ number: 1, status: 'done', expected: 'ready' }, project)
    assert.match(await get(1), /catatan terbaru/)
  })
})

describe('API untuk layar lain (A)', () => {
  let server
  let port
  before(async () => {
    let handler
    papan.papanApi().configureServer({ middlewares: { use: (_path, fn) => { handler = fn } } })
    server = createServer((req, res) => { req.url = req.url.replace(/^\/api/, ''); handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    port = server.address().port
  })
  after(() => new Promise((resolve) => server.close(resolve)))

  const call = (method, path, body) => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path, headers: body === undefined ? {} : { 'content-type': 'application/json' } }, (res) => {
      let text = ''
      res.on('data', (chunk) => { text += chunk })
      res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(text) }))
    })
    req.on('error', reject)
    req.end(body === undefined ? undefined : JSON.stringify(body))
  })

  test('A01 folder data, daftar project, tambah, dan arsip project', async () => {
    assert.equal((await call('GET', '/api/folder')).data.exists, true)
    assert.equal((await call('POST', '/api/projects', { name: 'Dua' })).status, 201)
    assert.equal((await call('POST', '/api/projects', { name: 'dua' })).status, 409)
    assert.deepEqual((await call('PATCH', '/api/projects', { id: 'dua' })).data.map((item) => item.id), ['uji'])
    assert.equal((await readdir(join(root, 'dua', 'tugas'))).length, 1)
  })

  test('A02 geser, arsip, daftar arsip, dan pulihkan', async () => {
    await put(1)
    const url = `/api/cards?project=${project}`
    assert.equal((await call('PATCH', url, { number: 1, status: 'done', before: null, expected: 'ready' })).data[0].status, 'done')
    assert.equal((await call('PATCH', url, { number: 1, status: 'ready', expected: 'ready' })).status, 409)
    assert.deepEqual((await call('PATCH', url, { number: 1, archived: true })).data, [])
    assert.equal((await call('GET', `${url}&archived=1`)).data.length, 1)
    assert.equal((await call('PATCH', url, { number: 1, archived: false })).data.length, 1)
  })

  test('A03 panduan dan memori: simpan, baca, konflik', async () => {
    const url = `/api/docs?doc=shared-memory&project=${project}`
    assert.deepEqual((await call('GET', url)).data, { content: null })
    assert.equal((await call('PUT', url, { content: '# Ingat\n', expected: null })).status, 200)
    const conflict = await call('PUT', url, { content: 'lain', expected: null })
    assert.equal(conflict.status, 409)
    assert.equal(conflict.data.latest.content, '# Ingat\n')
  })

  test('A04 memori besar bisa disimpan dan penolakan menyebut batas serta solusi', async () => {
    const url = `/api/docs?doc=shared-memory&project=${project}`
    const large = 'x'.repeat(120_000)
    assert.equal((await call('PUT', url, { content: large, expected: null })).status, 200)
    const tooLarge = await call('PUT', url, { content: 'x'.repeat(1_000_001), expected: large })
    assert.equal(tooLarge.status, 413)
    assert.match(tooLarge.data.error, /1,000,000 characters/)
    assert.match(tooLarge.data.error, /split it into smaller parts/)
  })
})

// Batasnya longgar supaya tidak gagal di komputer yang sedang sibuk; angka asli ada di docs/08.
describe('performa dengan 1000 kartu (P)', () => {
  const fill = () => Promise.all(Array.from({ length: 1000 }, (_, i) => put(i + 1, { notes: '- catatan\n'.repeat(20) })))
  const timed = async (run) => { const start = performance.now(); await run(); return performance.now() - start }

  test('P01 membaca, membuat, dan menggeser tetap cepat', async (t) => {
    await fill()
    const list = await timed(() => papan.listCards(project))
    const create = await timed(() => papan.createCard({ title: 'x' }, project))
    const move = await timed(() => papan.moveCard({ number: 500, status: 'done' }, project))
    t.diagnostic(`baca ${list.toFixed(0)} ms, buat ${create.toFixed(0)} ms, geser ${move.toFixed(0)} ms`)
    assert.ok(list < 1000, `baca ${list} ms`)
    assert.ok(create < 1000, `buat ${create} ms`)
    assert.ok(move < 1500, `geser ${move} ms`)
  })
})

describe('prioritas dari layar', () => {
  test('BUG-01 kartu priority low bisa disimpan dari layar', async () => {
    await put(1, { priority: 'low' })
    const [card] = await papan.listCards(project)
    const save = (choice) => papan.updateCard({ ...asScreen(card), number: 1, title: 'Baru', priority: cardPriority(choice, card.priority), expected: asScreen(card) }, project)
    assert.equal((await save('Normal')).priority, 'low')
    assert.equal(cardPriority('High', 'low'), 'high')
    assert.equal(cardPriority('Normal', 'high'), 'medium')
    assert.equal(cardPriority('Normal'), 'medium')
  })
})

// Bug yang diketahui dan belum diperbaiki. `todo` = tetap dijalankan, tetapi tidak menggagalkan `npm test`.
// Setelah diperbaiki, hapus `todo` supaya menjadi penjaga.
describe('bug yang diketahui', () => {
  test('BUG-04 dua simpan bersamaan: yang kedua ditolak, bukan menimpa', async () => {
    await put(1)
    const [card] = await papan.listCards(project)
    const results = await Promise.allSettled(['satu', 'dua'].map((title) => papan.updateCard({ ...asScreen(card), number: 1, title, expected: asScreen(card) }, project)))
    assert.deepEqual(results.map((result) => result.status), ['fulfilled', 'rejected'])
    assert.equal(results[1].reason.code, 'CONFLICT')
    assert.match(await get(1), /^title: "satu"$/m)
  })

  test('BUG-07 file kartu T-7.md (tanpa nol) bisa digeser', async () => {
    await writeFile(join(tasksDir, 'T-7.md'), cardText())
    await papan.moveCard({ number: 7, status: 'done' }, project)
  })

  test('BUG-08 label yang ditulis sebagai daftar (baris "- ...") terbaca', async () => {
    await put(1, { extra: ['labels:', '  - satu'] })
    const [card] = await papan.listCards(project)
    assert.deepEqual(card.labels, ['satu'])
  })

  test('BUG-11 kartu tidak dibuat bila project/folder tugas hilang', async () => {
    await assert.rejects(papan.createCard({ title: 'x' }, 'sudah-dihapus'), { code: 'NOT_FOUND' })
    await rm(projectDir, { recursive: true, force: true })
    await assert.rejects(papan.createCard({ title: 'tetap ada' }, project), { code: 'NOT_FOUND' })
    assert.equal((await readdir(root)).includes(project), false)
  })
})
