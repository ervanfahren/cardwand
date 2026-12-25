import { createContext, useContext, type ReactNode } from 'react'
import { findLinks, type Link } from './links.ts'

// Membuka path di Finder; disediakan dialog kartu supaya pesan gagalnya tampil di sana.
export const RevealContext = createContext<(path: string) => void>(() => {})

function TextLink({ link }: { link: Link }) {
  const reveal = useContext(RevealContext)
  if (link.type === 'url') return <a className="text-link" href={link.target} target="_blank" rel="noopener noreferrer">{link.target}</a>
  return <a className="text-link" href="#" title="Show in Finder" onClick={(event) => { event.preventDefault(); reveal(link.target) }}>{link.target}</a>
}

// Teks apa adanya, dengan URL dan path yang bisa diklik.
export function LinkedText({ text }: { text: string }) {
  const parts: ReactNode[] = []
  let from = 0
  for (const link of findLinks(text)) {
    parts.push(text.slice(from, link.start), <TextLink key={link.start} link={link} />)
    from = link.end
  }
  return <>{parts}{text.slice(from)}</>
}

export function LinkList({ text }: { text: string }) {
  const links = [...new Map(findLinks(text).map((link) => [link.target, link])).values()]
  if (!links.length) return null
  return <div className="link-list">
    <h3 id="description-links">Links</h3>
    <ul aria-labelledby="description-links">{links.map((link) => <li key={link.target}><TextLink link={link} /></li>)}</ul>
  </div>
}
