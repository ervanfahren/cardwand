// Ikon project otomatis (PAP-78): `npm test`.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectEmoji, projectLetter } from '../src/projectIcon.ts'

test('emoji dipilih dari kata utuh di nama project', () => {
  const cases = [['Net Worth Tracker', '💰'], ['Label Gizi', '🥗'], ['Papan Project', '📋'], ['Personal Website', '🌐'], ['amaris-web', '🌐'],
    ['Network Tools', ''], ['Email', ''], ['Tracker', ''], ['', '']]
  for (const [name, emoji] of cases) assert.equal(projectEmoji(name), emoji, name)
})

test('tanpa kata yang cocok: huruf awal, juga untuk nama aneh', () => {
  assert.deepEqual(['tracker', ' étoile', '😀 x', ''].map(projectLetter), ['T', 'É', '😀', '?'])
})
