// Deteksi tautan di teks kartu (PAP-73): `npm test`.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findLinks } from '../src/links.ts'

const targets = (text) => findLinks(text).map((link) => link.target)

test('URL dan path dikenali, tanpa tanda baca penutup', () => {
  const cases = [
    ['Buka https://example.com/a?b=1#c.', ['https://example.com/a?b=1#c']],
    ['(lihat http://localhost:5173/x), lalu', ['http://localhost:5173/x']],
    ['https://en.wikipedia.org/wiki/A_(b)!', ['https://en.wikipedia.org/wiki/A_(b)']],
    ['[dok](https://example.com) dan **https://a.test**', ['https://example.com', 'https://a.test']],
    ['File: ~/Projects/_papan/PANDUAN.md.', ['~/Projects/_papan/PANDUAN.md']],
    ['Di /Users/me/Projects: rapikan', ['/Users/me/Projects']],
    ['`~/Library/Application Support/Papan/settings.json`', ['~/Library/Application Support/Papan/settings.json']],
    ['"/Users/me/My Folder" sudah ada', ['/Users/me/My Folder']],
    ['(~/a/b.ts:12:3)', ['~/a/b.ts']],
    ['- /Users/me/a\r\n- https://a.test/b\r\n', ['/Users/me/a', 'https://a.test/b']],
  ]
  for (const [text, expected] of cases) assert.deepEqual(targets(text), expected, text)
})

test('bukan tautan', () => {
  for (const text of [
    'dan/atau', 'server/api/cards', 'GET-/api/cards', '23/12/2026', '2026/12/23', '1 / 2', 'a // komentar', '/* blok */',
    'ketik /help', '~/', '/', 'http://', 'file:///Users/me/a', "it's /help isn't", 'www.example.com',
  ]) assert.deepEqual(targets(text), [], text)
})

test('posisi menunjuk tepat ke teks tautan', () => {
  const text = 'a ~/x, b https://a.test.'
  assert.deepEqual(findLinks(text).map((link) => [text.slice(link.start, link.end), link.type]), [['~/x', 'path'], ['https://a.test', 'url']])
})
