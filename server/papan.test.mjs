// Tes server papan: `npm test`. Semua data ada di folder sementara, bukan ~/Projects/_papan.
import assert from 'node:assert/strict'
import { mkdir, chmod, mkdtemp, readdir, readFile, readlink, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, beforeEach, describe, test } from 'node:test'

const root = await mkdtemp(join(tmpdir(), 'papan-test-'))
process.env.PAPAN_DIR = root
// Diimpor setelah PAPAN_DIR disetel, karena server membacanya saat dimuat.
const papan = await import('./papan.mjs')

const project = 'uji'
const projectDir = join(root, project)
const tasksDir = join(projectDir, 'tugas')

const cardText = ({ title = 'Judul', status = 'ready', extra = [], description = 'Isi awal', notes = '- catatan lama' } = {}) => [
  '---', `title: "${title}"`, `status: ${status}`, 'priority: medium', 'agent: codex', 'labels: [Core]', 'archived: false',
  'created: 2026-01-01', 'updated: 2026-01-01', ...extra, '---',
  '## Description', '', description, '', '## Definition of done', '', '- [ ] butir', '', '## Result notes', notes, '',
].join('\n')

const put = (number, text) => writeFile(join(tasksDir, `T-${String(number).padStart(3, '0')}.md`), text)
const get = (number) => readFile(join(tasksDir, `T-${String(number).padStart(3, '0')}.md`), 'utf8')
const find = async (number) => (await papan.listCards(project)).find((card) => card.number === number)
const snapshot = ({ title, description, status, priority, agent, labels }) => ({ title, description, status, priority, agent, labels })
const edit = async (number, changes = {}) => {
  const card = await find(number)
  return papan.updateCard({ ...snapshot(card), number, expected: snapshot(card), ...changes }, project)
}
const noTempFiles = async (dir) => assert.deepEqual((await readdir(dir)).filter((name) => name.includes('.tmp-')), [])

beforeEach(async () => {
  await rm(root, { recursive: true, force: true })
  await mkdir(tasksDir, { recursive: true })
  await writeFile(join(projectDir, 'project.md'), '---\nname: Uji\nrepo: \nstatus: active\n---\n')
})
after(() => rm(root, { recursive: true, force: true }))

describe('yang dilewati (PAP-62)', () => {
  test('folder dan file bernama meleset disebut; yang sengaja disembunyikan tidak', async () => {
    for (const dir of ['Nama_Besar', 'kosong', '_uji', '.git', 'lama/tugas']) await mkdir(join(root, dir), { recursive: true })
    await writeFile(join(root, 'lama', 'project.md'), '---\nname: Lama\nstatus: archived\n---\n')
    await writeFile(join(root, 'lama', 'tugas', 'catatan.md'), '')
    await symlink(projectDir, join(root, 'tautan'))
    for (const file of ['t-008.md', 'T-009 copy.md', '_draf.md', '.DS_Store']) await writeFile(join(tasksDir, file), '')
    await put(1, cardText())
    assert.deepEqual((await papan.listSkipped()).map(({ path, reason }) => `${reason} ${path}`).sort(), [
      'card-name uji/tugas/T-009 copy.md', 'card-name uji/tugas/t-008.md',
      'folder-name Nama_Besar/', 'link tautan/', 'no-project-file kosong/',
    ])
  })

  test('kartu baru melewati nomor yang dipakai file bernama meleset', async () => {
    await writeFile(join(tasksDir, 't-001.md'), 'jangan ditimpa')
    const card = await papan.createCard({ title: 'Baru' }, project)
    // Disk yang membedakan huruf besar-kecil tetap memberi nomor 1.
    assert.ok([1, 2].includes(card.number))
    assert.equal(await readFile(join(tasksDir, 't-001.md'), 'utf8'), 'jangan ditimpa')
  })
})

describe('baca kartu', () => {
  test('membaca frontmatter dan deskripsi', async () => {
    await put(2, cardText({ title: 'Kartu dua' }))
    assert.deepEqual(await find(2), {
      number: 2, title: 'Kartu dua', description: 'Isi awal', definitionOfDone: '- [ ] butir', resultNotes: '- catatan lama', status: 'ready', priority: 'medium',
      agent: 'codex', labels: ['Core'], archived: false, order: 2000, problem: '', created: '2026-01-01', updated: '2026-01-01',
    })
  })

  test('membaca file berakhir baris CRLF', async () => {
    await put(1, cardText().replaceAll('\n', '\r\n'))
    const card = await find(1)
    assert.equal(card.description, 'Isi awal')
    assert.equal(card.problem, '')
  })

  test('file rusak tetap tampil dengan keterangan masalah', () => {
    assert.match(papan.parseCard('T-001.md', 'tanpa frontmatter').problem, /frontmatter is missing/)
    const bad = papan.parseCard('T-002.md', '---\ntitle: "putus\nstatus: nanti\npriority: urgent\narchived: ya\n---\n')
    for (const part of [/quotes/, /unknown status/, /unknown priority/, /archived must be/]) assert.match(bad.problem, part)
    assert.equal(bad.status, 'backlog')
    assert.equal(bad.priority, 'medium')
    assert.match(papan.parseCard('T-003.md', '---\nstatus: ready\n---\n').problem, /title is missing/)
  })

  test('urut menurut order, arsip terpisah, file lain diabaikan', async () => {
    await put(1, cardText({ extra: ['order: 5000'] }))
    await put(2, cardText())
    await put(3, cardText().replace('archived: false', 'archived: true'))
    await writeFile(join(tasksDir, 'catatan.md'), 'bukan kartu')
    assert.deepEqual((await papan.listCards(project)).map((card) => card.number), [2, 1])
    assert.deepEqual((await papan.listCards(project, { archived: true })).map((card) => card.number), [3])
  })
})

describe('Definition of done dan Result notes', () => {
  // Semua teks mulai dari judul Definition of done sampai akhir file.
  const tail = (text) => text.slice(text.search(/^## Definition of done/m))

  test('dibaca utuh, termasuk CRLF, subjudul, dan bagian kosong atau tidak ada', async () => {
    await put(1, cardText({ notes: '- satu\n\n### Rincian\n- dua' }).replaceAll('\n', '\r\n'))
    const card = await find(1)
    assert.equal(card.definitionOfDone, '- [ ] butir')
    assert.equal(card.resultNotes, '- satu\n\n### Rincian\n- dua')
    for (const body of ['## Description\n\nIsi\n', '## Description\n\n## Definition of done\n\n## Result notes\n']) {
      const empty = papan.parseCard('T-002.md', `---\ntitle: "x"\nstatus: ready\n---\n${body}`)
      assert.equal(empty.definitionOfDone, '')
      assert.equal(empty.resultNotes, '')
    }
  })

  test('menyimpan kartu tidak mengubah keduanya', async () => {
    for (const eol of ['\n', '\r\n']) {
      const text = cardText({ notes: '- harga $1 $&\n\n\n  indentasi   \n\n' }).replaceAll('\n', eol)
      await put(1, text)
      await edit(1, { description: 'Deskripsi baru\n## Result notes', definitionOfDone: 'diganti', resultNotes: 'diganti' })
      assert.equal(tail(await get(1)), tail(text))
    }
  })

  test('catatan agent yang masuk saat form terbuka tidak menimbulkan konflik dan tidak tertimpa', async () => {
    await put(1, cardText())
    const opened = snapshot(await find(1))
    await put(1, cardText({ notes: '- catatan lama\n- catatan baru' }))
    const saved = await papan.updateCard({ ...opened, number: 1, expected: opened, title: 'Judul baru' }, project)
    assert.equal(saved.resultNotes, '- catatan lama\n- catatan baru')
  })
})

describe('buat kartu dan nomor kartu', () => {
  test('menulis file yang bisa dibaca kembali', async () => {
    const card = await papan.createCard({ title: '  Judul\n "baru" ', description: 'Teks', labels: ['A', ' '] }, project)
    assert.equal(card.number, 1)
    assert.equal(card.title, 'Judul "baru"')
    assert.deepEqual(await find(1), card)
    assert.match(await get(1), /## Description\n\nTeks\n/)
    await noTempFiles(tasksDir)
  })

  test('kartu baru ditambahkan setelah urutan terbesar di kolomnya', async () => {
    await put(1, cardText({ status: 'ready', extra: ['order: 9000'] }))
    await put(2, cardText({ status: 'backlog', extra: ['order: 4000'] }))
    const created = await papan.createCard({ title: 'baru', status: 'ready' }, project)
    assert.equal(created.order, 10000)
    assert.equal(created.status, 'ready')
    assert.equal((await papan.createCard({ title: 'default' }, project)).order, 5000)
  })

  test('nomor = terbesar + 1, termasuk kartu arsip, dan file lama tidak tertimpa', async () => {
    const archived = cardText().replace('archived: false', 'archived: true')
    await put(7, archived)
    await put(2, cardText())
    assert.equal((await papan.createCard({ title: 'x' }, project)).number, 8)
    assert.equal(await get(7), archived)
  })

  test('nomor di atas 999 tidak dipotong', async () => {
    await put(999, cardText())
    assert.equal((await papan.createCard({ title: 'x' }, project)).number, 1000)
  })

  test('pembuatan bersamaan mendapat nomor berbeda', async () => {
    const cards = await Promise.all(Array.from({ length: 15 }, (_, i) => papan.createCard({ title: `k${i}` }, project)))
    assert.deepEqual(cards.map((card) => card.number).sort((a, b) => a - b), Array.from({ length: 15 }, (_, i) => i + 1))
    for (const card of cards) assert.equal((await find(card.number)).title, card.title)
    await noTempFiles(tasksDir)
  })

  test('judul kosong ditolak; status dan priority asing memakai bawaan', async () => {
    for (const title of [undefined, '', ' \n ']) await assert.rejects(papan.createCard({ title }, project), { code: 'INVALID' })
    const card = await papan.createCard({ title: 'x', status: 'nanti', priority: 'urgent' }, project)
    assert.equal(card.status, 'backlog')
    assert.equal(card.priority, 'medium')
  })
})

describe('ubah kartu', () => {
  test('menyimpan isian dan mempertahankan bagian lain', async () => {
    await put(1, cardText({ extra: ['custom: tetap'] }))
    const card = await edit(1, { title: 'Baru', description: 'Deskripsi baru', status: 'done', priority: 'high', agent: 'claude-code', labels: ['UI', 'UX'] })
    assert.deepEqual(await find(1), card)
    const text = await get(1)
    for (const kept of ['custom: tetap', 'created: 2026-01-01', '- [ ] butir', '- catatan lama']) assert.ok(text.includes(kept), kept)
    await noTempFiles(tasksDir)
  })

  test('tanggal dibaca, dan menyimpan tidak mengubah created', async () => {
    await put(1, cardText())
    assert.equal((await find(1)).created, '2026-01-01')
    const card = await edit(1, { title: 'Baru' })
    assert.equal(card.created, '2026-01-01')
    assert.notEqual(card.updated, '2026-01-01')
    await put(2, '---\ntitle: Tanpa tanggal\nstatus: ready\n---\n')
    assert.equal((await find(2)).created, '')
    await edit(2, { title: 'Disimpan' })
    assert.ok(!(await get(2)).includes('created:'))
  })

  test('konflik bila file berubah sejak dibuka; file tidak disentuh', async () => {
    await put(1, cardText())
    const expected = snapshot(await find(1))
    const changed = cardText({ title: 'Diubah agent' })
    await put(1, changed)
    await assert.rejects(papan.updateCard({ ...expected, number: 1, title: 'Punya saya', expected }, project), (error) => {
      assert.equal(error.code, 'CONFLICT')
      assert.equal(error.latest.title, 'Diubah agent')
      return true
    })
    assert.equal(await get(1), changed)
  })

  test('catatan agent yang ditambahkan di luar isian form tidak hilang', async () => {
    await put(1, cardText())
    const expected = snapshot(await find(1))
    await put(1, cardText({ notes: '- catatan baru dari agent' }))
    await papan.updateCard({ ...expected, number: 1, title: 'Baru', expected }, project)
    assert.match(await get(1), /catatan baru dari agent/)
  })

  test('menolak nomor salah, kartu hilang, judul kosong, dan file rusak', async () => {
    for (const number of [0, -1, 1.5, 'a', '../1']) await assert.rejects(papan.updateCard({ number, title: 'x' }, project), { code: 'INVALID' })
    await assert.rejects(papan.updateCard({ number: 9, title: 'x' }, project), { code: 'NOT_FOUND' })
    await put(1, cardText())
    await assert.rejects(papan.updateCard({ number: 1, title: ' ' }, project), { code: 'INVALID' })
    for (const broken of ['rusak', cardText({ status: 'nanti' })]) {
      await put(2, broken)
      await assert.rejects(papan.updateCard({ number: 2, title: 'x' }, project), { code: 'INVALID' })
      assert.equal(await get(2), broken)
    }
  })
})

describe('geser dan arsip kartu', () => {
  test('pindah kolom di antara dua kartu', async () => {
    await put(1, cardText({ status: 'done' }))
    await put(2, cardText({ status: 'done' }))
    await put(3, cardText())
    const cards = await papan.moveCard({ number: 3, status: 'done', before: 2, expected: 'ready' }, project)
    assert.deepEqual(cards.map((card) => card.number), [1, 3, 2])
    assert.match(await get(3), /status: done\n[\s\S]*order: 1500\n/)
    await noTempFiles(tasksDir)
  })

  test('urutan kembar dinomori ulang', async () => {
    for (const number of [1, 2]) await put(number, cardText({ extra: ['order: 1'] }))
    await put(3, cardText())
    const cards = await papan.moveCard({ number: 3, status: 'ready', before: 2 }, project)
    assert.deepEqual(cards.map((card) => [card.number, card.order]), [[1, 1000], [3, 2000], [2, 3000]])
  })

  test('menolak status asing, kartu hilang, dan kartu yang sudah dipindah', async () => {
    const text = cardText()
    await put(1, text)
    await assert.rejects(papan.moveCard({ number: 1, status: 'nanti' }, project), { code: 'INVALID' })
    await assert.rejects(papan.moveCard({ number: 9, status: 'done' }, project), { code: 'NOT_FOUND' })
    await assert.rejects(papan.moveCard({ number: 1, status: 'done', expected: 'backlog' }, project), { code: 'CONFLICT' })
    assert.equal(await get(1), text)
  })

  test('arsip dan pulihkan tanpa menghapus file', async () => {
    await put(1, cardText())
    assert.deepEqual(await papan.archiveCard({ number: 1, archived: true }, project), [])
    assert.match(await get(1), /archived: true/)
    assert.equal((await papan.archiveCard({ number: 1, archived: false }, project)).length, 1)
    await assert.rejects(papan.archiveCard({ number: 1, archived: false }, project), { code: 'NOT_FOUND' })
  })
})

describe('project dan dokumen', () => {
  test('buat, tolak nama kembar atau kosong, lalu arsipkan', async () => {
    assert.deepEqual(await papan.createProject({ name: ' Project Baru! ' }), { id: 'project-baru', name: 'Project Baru!', prefix: 'PRO' })
    const [setup] = await papan.listCards('project-baru')
    assert.equal(setup.status, 'backlog')
    assert.match(setup.description, /project\.md.*repo:/)
    assert.match(setup.description, /templates\/AGENTS\.template\.md/)
    assert.match(setup.description, /AGENTS\.md/)
    await assert.rejects(papan.createProject({ name: 'project baru' }), { code: 'CONFLICT' })
    await assert.rejects(papan.createProject({ name: '!!!' }), { code: 'INVALID' })
    assert.deepEqual((await papan.listProjects()).map((item) => item.id), ['project-baru', 'uji'])
    assert.deepEqual((await papan.archiveProject('uji')).map((item) => item.id), ['project-baru'])
    assert.match(await readFile(join(projectDir, 'project.md'), 'utf8'), /status: archived/)
    await assert.rejects(papan.archiveProject('tidak-ada'), { code: 'NOT_FOUND' })
  })

  test('nama folder berbahaya ditolak', async () => {
    for (const id of ['..', '../x', '_uji', 'A', 'a/b', '']) await assert.rejects(papan.listCards(id), { code: 'NOT_FOUND' })
    await assert.rejects(papan.readDocument('__proto__', project), { code: 'NOT_FOUND' })
  })

  test('simpan dokumen, deteksi konflik, dan pertahankan CRLF', async () => {
    assert.deepEqual(await papan.readDocument('memory', project), { content: null })
    await papan.saveDocument({ content: 'satu\n', expected: null }, 'memory', project)
    const path = join(projectDir, 'memori.md')
    await writeFile(path, 'satu\r\ndua\r\n')
    await assert.rejects(papan.saveDocument({ content: 'x', expected: 'satu\n' }, 'memory', project), { code: 'CONFLICT' })
    assert.equal(await readFile(path, 'utf8'), 'satu\r\ndua\r\n')
    await papan.saveDocument({ content: 'tiga\nempat\n', expected: 'satu\ndua\n' }, 'memory', project)
    assert.equal(await readFile(path, 'utf8'), 'tiga\r\nempat\r\n')
    await assert.rejects(papan.saveDocument({ expected: null }, 'guide', project), { code: 'INVALID' })
    await noTempFiles(projectDir)
  })
})

describe('API HTTP', () => {
  let server
  let port
  before(async () => {
    let handler
    papan.papanApi().configureServer({ middlewares: { use: (_path, fn) => { handler = fn } } })
    // Sama seperti Vite: awalan /api dibuang sebelum handler dipanggil.
    server = createServer((req, res) => { req.url = req.url.replace(/^\/api/, ''); handler(req, res) })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    port = server.address().port
  })
  after(() => new Promise((resolve) => server.close(resolve)))

  const call = (method, path, { body, headers = {} } = {}) => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path, headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers } }, (res) => {
      let text = ''
      res.on('data', (chunk) => { text += chunk })
      res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(text) }))
    })
    req.on('error', reject)
    req.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body))
  })

  test('buat, baca, dan konflik 409', async () => {
    const created = await call('POST', `/api/cards?project=${project}`, { body: { title: 'Lewat API' } })
    assert.equal(created.status, 201)
    assert.equal((await call('GET', `/api/cards?project=${project}`)).data[0].title, 'Lewat API')
    const stale = { ...snapshot(created.data), title: 'lama' }
    const conflict = await call('PUT', `/api/cards?project=${project}`, { body: { ...stale, number: 1, expected: stale } })
    assert.equal(conflict.status, 409)
    assert.equal(conflict.data.latest.title, 'Lewat API')
  })

  test('menolak permintaan dari luar dan masukan yang salah', async () => {
    const cases = [
      [403, 'GET', '/api/cards', { headers: { host: 'evil.example' } }],
      [403, 'GET', '/api/cards', { headers: { origin: 'http://evil.example' } }],
      [404, 'GET', '/api/lain'],
      [404, 'GET', '/api/cards?project=..'],
      [405, 'DELETE', '/api/cards'],
      [415, 'POST', '/api/cards', { body: '{}', headers: { 'content-type': 'text/plain' } }],
      [400, 'POST', '/api/cards', { body: '{' }],
      [400, 'POST', '/api/cards', { body: 'null' }],
      [413, 'POST', '/api/cards', { body: 'x'.repeat(1_000_001) }],
    ]
    for (const [status, method, path, options] of cases) assert.equal((await call(method, path, options)).status, status, `${method} ${path} → ${status}`)
  })
})

describe('awalan nomor kartu (PAP-61)', () => {
  const add = async (id, extra = []) => {
    await mkdir(join(root, id), { recursive: true })
    await writeFile(join(root, id, 'project.md'), ['---', `name: ${id}`, ...extra, '---', 'Catatan', ''].join('\n'))
  }
  const file = (id) => readFile(join(root, id, 'project.md'), 'utf8')
  const prefixes = async () => Object.fromEntries((await papan.listProjects()).map((item) => [item.id, item.prefix]))

  test('Papan Project tetap PAP, yang bentrok mendapat awalan lain dan disimpan', async () => {
    await add('papan-mobile')
    await add('papan-project')
    assert.deepEqual(await prefixes(), { 'papan-mobile': 'PAM', 'papan-project': 'PAP', uji: 'UJI' })
    assert.equal(await file('papan-mobile'), '---\nname: papan-mobile\nprefix: PAM\n---\nCatatan\n')
    assert.match(await file('papan-project'), /^prefix: PAP$/m)
  })

  test('awalan tersimpan tidak berubah saat ada project baru', async () => {
    await add('papan-project')
    await papan.listProjects()
    assert.equal((await papan.createProject({ name: 'Papan Mobile' })).prefix, 'PAM')
    assert.equal((await papan.createProject({ name: 'Papan Admin' })).prefix, 'PAA')
    assert.equal((await papan.createProject({ name: 'Pap' })).prefix, 'PAP2')
    assert.equal((await prefixes())['papan-project'], 'PAP')
  })

  test('project yang diarsipkan tetap memegang awalannya', async () => {
    await add('papan-project', ['status: archived', 'prefix: PAP'])
    assert.equal((await papan.createProject({ name: 'Papan Mobile' })).prefix, 'PAM')
  })

  test('awalan kembar yang ditulis tangan dibedakan; isian tidak dikenali dibiarkan', async () => {
    await add('satu', ['prefix: ABC'])
    await add('dua', ['prefix: abc'])
    await add('tiga', ['prefix: bukan awalan'])
    const result = await prefixes()
    assert.equal(new Set(Object.values(result)).size, 4)
    assert.equal(result.dua, 'ABC')
    assert.match(await file('satu'), /^prefix: SAT$/m)
    assert.match(await file('tiga'), /^prefix: bukan awalan$/m)
  })
})

// Bug yang pernah ditemukan (PAP-49).
describe('penyimpanan kartu', () => {
  test('deskripsi berisi tanda $ disimpan apa adanya', async () => {
    await put(1, cardText())
    const description = 'Harga $1, biaya $$5, tanda $&'
    assert.equal((await edit(1, { description })).description, description)
  })

  test('perubahan tersimpan pada kartu dengan isian opsional yang belum ada', async () => {
    await put(1, '---\ntitle: "x"\nstatus: ready\n---\n')
    await edit(1, { priority: 'high', agent: 'codex', labels: ['A'], description: 'baru' })
    assert.deepEqual(snapshot(await find(1)), { title: 'x', description: 'baru', status: 'ready', priority: 'high', agent: 'codex', labels: ['A'] })
  })

  test('file CRLF tetap CRLF setelah diubah', async () => {
    await put(1, cardText().replaceAll('\n', '\r\n'))
    await edit(1, { title: 'Baru' })
    assert.doesNotMatch(await get(1), /(?<!\r)\n/)
  })

  test('judul bagian di dalam deskripsi tidak memotongnya', async () => {
    const description = 'awal\n## Result notes\nakhir'
    assert.equal((await papan.createCard({ title: 'x', description }, project)).description, description)
  })

  test('judul bagian di deskripsi tetap utuh setelah diubah berkali-kali', async () => {
    await put(1, cardText())
    const description = 'awal\n## Definition of done\n\\## Result notes\nakhir'
    await edit(1, { description })
    assert.equal((await edit(1, { title: 'Baru' })).description, description)
    assert.match(await get(1), /\n## Definition of done\n\n- \[ \] butir\n\n## Result notes\n- catatan lama\n$/)
  })

  test('deskripsi beberapa baris di file CRLF, dan label berisi $', async () => {
    await put(1, cardText().replaceAll('\n', '\r\n'))
    const card = await edit(1, { description: 'satu\ndua', labels: ['$1'] })
    assert.equal(card.description, 'satu\ndua')
    assert.deepEqual(card.labels, ['$1'])
    assert.doesNotMatch(await get(1), /(?<!\r)\n/)
  })

  test('file diganti lewat rename, bukan ditimpa di tempat', async () => {
    await put(1, cardText())
    const path = join(tasksDir, 'T-001.md')
    const before = (await stat(path)).ino
    await edit(1, { title: 'Baru' })
    assert.notEqual((await stat(path)).ino, before)
    await noTempFiles(tasksDir)
  })
})

describe('file kartu tidak bisa dibaca', () => {
  const path = (name) => join(tasksDir, name)

  test('hanya menandai kartu itu; kartu lain tetap terbaca dan file tidak diubah', async () => {
    await put(1, cardText())
    await symlink(path('tidak-ada'), path('T-002.md'))
    await mkdir(path('T-003.md'))
    await put(4, cardText({ title: 'Terkunci' }))
    await chmod(path('T-004.md'), 0o000)
    try {
      const cards = await papan.listCards(project)
      assert.deepEqual(cards.map((card) => [card.number, card.title, card.problem]), [
        [1, 'Judul', ''],
        [2, 'T-002.md', 'the file can’t be read (it links to a file that doesn’t exist)'],
        [3, 'T-003.md', 'the file can’t be read (it is a folder, not a file)'],
        [4, 'T-004.md', 'the file can’t be read (no permission to read it)'],
      ])
      assert.deepEqual((await papan.listProjects()).map((item) => item.id), [project])
      for (const number of [3, 4]) await assert.rejects(papan.updateCard({ number, title: 'x' }, project), { code: 'INVALID' })
      await assert.rejects(papan.updateCard({ number: 2, title: 'x' }, project), { code: 'NOT_FOUND' })
      for (const number of [2, 3, 4]) {
        await assert.rejects(papan.moveCard({ number, status: 'done' }, project), { code: 'INVALID' })
        await assert.rejects(papan.archiveCard({ number, archived: true }, project), { code: 'INVALID' })
      }
      // Kartu sehat tetap bisa dipindah.
      await papan.moveCard({ number: 1, status: 'done' }, project)
      assert.equal((await find(1)).status, 'done')
      assert.equal(await readlink(path('T-002.md')), path('tidak-ada'))
      assert.equal((await stat(path('T-004.md'))).mode & 0o777, 0)
    } finally {
      await chmod(path('T-004.md'), 0o600)
    }
    assert.equal(await get(4), cardText({ title: 'Terkunci' }))
    await noTempFiles(tasksDir)
  })
})

describe('variasi tulisan agent (PAP-60)', () => {
  const block = ['labels: # kelompok', '  # penting', '  - Core', '  - "UI" # layar']
  const withBlock = () => cardText().replace('labels: [Core]', block.join('\n'))

  test('label berbaris terbaca, dan tidak disentuh bila tidak diubah', async () => {
    await put(1, withBlock())
    assert.deepEqual((await find(1)).labels, ['Core', 'UI'])
    await edit(1, { title: 'Baru' })
    assert.ok((await get(1)).includes(block.join('\n')))
  })

  test('mengubah label berbaris tidak meninggalkan baris lama', async () => {
    await put(1, withBlock())
    assert.deepEqual((await edit(1, { labels: ['UI', 'fix #2'] })).labels, ['UI', 'fix #2'])
    const text = await get(1)
    assert.ok(text.includes('labels: # kelompok\n  # penting\n  - "UI" # layar\n  - "fix #2"\narchived: false'), text)
    assert.ok(!text.includes('- Core'))
    assert.deepEqual((await edit(1, { labels: [] })).labels, [])
    assert.doesNotMatch(await get(1), /^labels:|^\s+- "/m)
  })

  test('huruf besar pada status, priority, dan archived diterima', async () => {
    await put(1, cardText({ status: 'Needs Review' }).replace('priority: medium', 'priority: High').replace('archived: false', 'archived: False'))
    const card = await find(1)
    assert.deepEqual([card.status, card.priority, card.archived, card.problem], ['needs-review', 'high', false, ''])
    await edit(1)
    assert.match(await get(1), /^status: needs-review$/m)
  })

  test('BOM diabaikan saat membaca dan dipertahankan saat menyimpan', async () => {
    await put(1, `\uFEFF${cardText()}`)
    assert.equal((await find(1)).problem, '')
    await edit(1, { title: 'Baru' })
    await papan.moveCard({ number: 1, status: 'done' }, project)
    await papan.archiveCard({ number: 1, archived: true }, project)
    const text = await get(1)
    assert.ok(text.startsWith('\uFEFF---\n'))
    assert.equal(text.lastIndexOf('\uFEFF'), 0)
    assert.match(text, /- catatan lama/)
  })

  test('BOM di project.md: arsip project tetap jalan', async () => {
    const path = join(projectDir, 'project.md')
    await writeFile(path, '\uFEFF---\nname: Uji\nstatus: active\n---\nCatatan\n')
    assert.deepEqual(await papan.archiveProject(project), [])
    assert.equal(await readFile(path, 'utf8'), '\uFEFF---\nname: Uji\nstatus: archived\nprefix: UJI\n---\nCatatan\n')
  })

  test('komentar di ujung baris tidak ikut terbaca dan tetap tersimpan', async () => {
    const text = cardText({ status: 'ready # siap' }).replace('agent: codex', 'agent: codex # saya').replace('labels: [Core]', 'labels: [issue #12, c#] # dua')
    await put(1, text)
    const card = await find(1)
    assert.deepEqual([card.agent, card.status, card.labels, card.problem], ['codex', 'ready', ['issue #12', 'c#'], ''])
    await edit(1, { labels: ['satu'], status: 'done' })
    const saved = await get(1)
    for (const line of ['agent: "codex" # saya', 'status: done # siap', 'labels: [satu] # dua']) assert.ok(saved.includes(line), line)
    assert.equal((await edit(1)).agent, 'codex')
  })

  test('T-7.md bisa diedit, digeser, dan diarsipkan tanpa membuat file baru', async () => {
    await writeFile(join(tasksDir, 'T-7.md'), cardText())
    await edit(7, { title: 'Baru' })
    await papan.moveCard({ number: 7, status: 'done' }, project)
    await papan.archiveCard({ number: 7, archived: true }, project)
    assert.deepEqual(await readdir(tasksDir), ['T-7.md'])
    assert.match(await readFile(join(tasksDir, 'T-7.md'), 'utf8'), /title: "Baru"[\s\S]*status: done[\s\S]*archived: true/)
  })

  test('nomor kembar diberi penjelasan dan kedua file tidak disentuh', async () => {
    await writeFile(join(tasksDir, 'T-7.md'), cardText())
    await put(7, cardText({ title: 'Lain' }))
    const cards = await papan.listCards(project)
    assert.equal(cards.length, 2)
    for (const card of cards) assert.match(card.problem, /T-007\.md and T-7\.md have the same number/)
    await assert.rejects(papan.updateCard({ number: 7, title: 'x' }, project), { code: 'INVALID' })
    await assert.rejects(papan.moveCard({ number: 7, status: 'done' }, project), { code: 'INVALID' })
    assert.equal(await get(7), cardText({ title: 'Lain' }))
    assert.equal(await readFile(join(tasksDir, 'T-7.md'), 'utf8'), cardText())
  })
})
