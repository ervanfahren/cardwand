// Mencari URL dan path Mac di dalam teks kartu (PAP-73, aturan di DESIGN.md).
export type Link = { start: number; end: number; target: string; type: 'url' | 'path' }

// Urutan pilihan: path diapit kutip/backtick (boleh berspasi), URL, lalu path biasa.
// Path harus di awal teks atau sesudah spasi/kurung/kutip, supaya "dan/atau" dan tanggal tidak ikut.
const pattern = /(?<=(["'`])(?<![\p{L}\p{N}]["'`]))(?:~\/|\/(?![/\s]))(?:(?!\1)[^\n])+(?=\1)|(?<![\p{L}\p{N}])https?:\/\/[^\s<>"'`]+|(?<![^\s([{<"'`*])(?:~\/|\/(?![/\s*]))[^\s<>"'`]*/giu

const closers: Record<string, string> = { ')': '(', ']': '[', '}': '{' }
const count = (text: string, char: string) => text.split(char).length - 1

function trim(text: string) {
  while (text) {
    const last = text[text.length - 1]
    if ('.,;:!?*…'.includes(last) || (closers[last] && count(text, last) > count(text, closers[last]))) text = text.slice(0, -1)
    else break
  }
  return text
}

export function findLinks(text: string): Link[] {
  const links: Link[] = []
  for (const match of text.matchAll(pattern)) {
    const type = /^http/i.test(match[0]) ? 'url' : 'path'
    let target = trim(match[0])
    if (type === 'url') {
      if (!URL.canParse(target)) continue
    } else {
      // Nomor baris (`file.ts:12`) bukan bagian dari nama file.
      target = trim(target.replace(/(:\d+)+$/, ''))
      // `/help` atau `/` saja lebih mungkin perintah atau tanda baca daripada path.
      if (!(target.startsWith('~/') ? target.length > 2 : /^\/[^/]+\/[^/]/.test(target))) continue
    }
    links.push({ start: match.index, end: match.index + target.length, target, type })
  }
  return links
}
