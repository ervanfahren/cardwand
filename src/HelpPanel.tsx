import type { ReactNode } from 'react'
import guide from '../docs/help.md?raw'
import Dialog from './Dialog.tsx'

// Penampil Markdown seperlunya untuk panduan bantuan: judul, paragraf, daftar, tabel,
// blok kode, kutipan, tebal, miring, dan kode. Tautan tampil sebagai teks karena menunjuk
// file di repo yang tidak bisa dibuka dari aplikasi.
function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*.+?\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)]*\))/).map((part, key) => {
    if (part.startsWith('`') && part.length > 1) return <code key={key}>{part.slice(1, -1)}</code>
    if (part.startsWith('**') && part.length > 4) return <strong key={key}>{inline(part.slice(2, -2))}</strong>
    if (part.startsWith('*') && part.length > 2) return <em key={key}>{inline(part.slice(1, -1))}</em>
    const link = /^\[([^\]]+)\]\([^)]*\)$/.exec(part)
    return link ? link[1] : part
  })
}

const listItem = /^(-|\d+\.) +/
const startsBlock = (line: string) => /^(#{1,6} |\s*```|>|\|)/.test(line) || listItem.test(line)
const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim())

function blocks(lines: string[]): ReactNode[] {
  const out: ReactNode[] = []
  let at = 0
  // Ambil baris berurutan selama syaratnya terpenuhi.
  const take = (match: (line: string) => boolean) => {
    const from = at
    while (at < lines.length && match(lines[at])) at++
    return lines.slice(from, at)
  }
  while (at < lines.length) {
    const line = lines[at]
    const key = at
    const heading = /^(#{1,6}) +(.*)/.exec(line)
    if (!line.trim()) at++
    else if (heading) {
      const Tag = heading[1].length > 2 ? 'h4' : 'h3'
      out.push(<Tag key={key}>{inline(heading[2])}</Tag>)
      at++
    } else if (/^\s*```/.test(line)) {
      const indent = line.indexOf('`')
      at++
      const code = take((next) => !/^\s*```/.test(next))
      at++
      out.push(<pre key={key}><code>{code.map((next) => next.slice(indent)).join('\n')}</code></pre>)
    } else if (line.startsWith('>')) {
      out.push(<blockquote key={key}>{blocks(take((next) => next.startsWith('>')).map((next) => next.replace(/^> ?/, '')))}</blockquote>)
    } else if (line.startsWith('|')) {
      const [head, , ...rows] = take((next) => next.startsWith('|')).map(cells)
      out.push(<table key={key}>
        <thead><tr>{head.map((cell, i) => <th key={i} scope="col">{inline(cell)}</th>)}</tr></thead>
        <tbody>{rows.map((row, r) => <tr key={r}>{row.map((cell, i) => <td key={i}>{inline(cell)}</td>)}</tr>)}</tbody>
      </table>)
    } else if (listItem.test(line)) {
      const ordered = /^\d/.test(line)
      const items: ReactNode[] = []
      while (at < lines.length && listItem.test(lines[at]) && /^\d/.test(lines[at]) === ordered) {
        const marker = listItem.exec(lines[at])![0]
        const first = lines[at++].slice(marker.length)
        // Baris menjorok milik butir ini (lanjutan, daftar di dalam, atau blok kode).
        const rest = take((next) => next.startsWith('  '))
        const indent = Math.min(...rest.map((next) => next.search(/\S|$/)))
        const nested = rest.map((next) => next.slice(indent))
        items.push(<li key={at}>{inline(first)}{blocks(nested)}</li>)
      }
      out.push(ordered ? <ol key={key} start={parseInt(line, 10)}>{items}</ol> : <ul key={key}>{items}</ul>)
    } else {
      at++
      const text = [line, ...take((next) => !!next.trim() && !startsBlock(next))]
      out.push(<p key={key}>{inline(text.join(' '))}</p>)
    }
  }
  return out
}

const content = blocks(guide.split(/\r?\n/))

export default function HelpPanel({ returnId, onClose }: { returnId: string; onClose: () => void }) {
  return <Dialog side labelledBy="help-title" returnId={returnId} onClose={onClose}>
    <div className="side-panel-header">
      <h2 id="help-title">Help</h2>
      <button type="button" className="icon-button" onClick={onClose} aria-label="Close" autoFocus>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
    </div>
    {/* Bisa difokus supaya bisa digulir dengan keyboard. */}
    <div className="side-panel-body" tabIndex={0} role="region" aria-label="Help guide">{content}</div>
  </Dialog>
}
