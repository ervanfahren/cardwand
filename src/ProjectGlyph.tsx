import { projectEmoji, projectLetter } from './projectIcon.ts'

// Hiasan saja: nama project selalu tertulis di sebelahnya.
export function ProjectGlyph({ name, large = false }: { name: string; large?: boolean }) {
  const emoji = projectEmoji(name)
  return <span aria-hidden="true" className={`project-glyph${emoji ? ' glyph-emoji' : ''}${large ? ' large-glyph' : ''}`}>{emoji || projectLetter(name)}</span>
}
