// Tes kartu setup project baru dan teks yang disalin tombol Copy prompt (PAP-76).
import assert from 'node:assert/strict'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { promptIn } from '../src/prompt.ts'

const root = await mkdtemp(join(tmpdir(), 'papan-setup-'))
process.env.PAPAN_DIR = root
const papan = await import('./papan.mjs')
after(() => rm(root, { recursive: true, force: true }))

test('project baru punya kartu setup dengan prompt yang sudah terisi', async () => {
  await papan.createProject({ name: 'Tabungan $& Ku' })
  const [card] = await papan.listCards('tabungan-ku')
  assert.equal(card.problem, '')
  assert.equal(card.status, 'backlog')
  assert.equal(card.agent, 'Me')
  const prompt = promptIn(card.description)
  assert.match(prompt, /^Connect this repo to the project "Tabungan \$& Ku"/)
  assert.ok(prompt.includes(`${root}/tabungan-ku/`))
  assert.match(prompt, /8\. Finally/)
  assert.doesNotMatch(card.description, /\{\{|undefined/)
  const template = prompt.match(/Read (\S+AGENTS\.template\.md)/)[1].replace(/^~/, process.env.HOME)
  assert.ok((await stat(template)).isFile())
})

test('promptIn hanya mengambil teks sesudah baris PROMPT', () => {
  assert.equal(promptIn('langkah\n=== PROMPT ===\r\n\nisi\n- dua\n'), 'isi\n- dua')
  assert.equal(promptIn('tulis === PROMPT === di tengah kalimat'), '')
  assert.equal(promptIn('PROMPT saja'), '')
})
