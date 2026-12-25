import { useEffect, useRef, useState, type ReactNode } from 'react'

const focusable = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'

// Dialog yang sedang terbuka; hanya yang paling atas menanggapi tombol keyboard.
const open: HTMLElement[] = []

// Dialog bersama: Escape menutup, Tab tetap di dalam, fokus kembali ke pemicu setelah ditutup.
export default function Dialog({ labelledBy, returnId, side, wide, onClose, children }: { labelledBy: string; returnId?: string; side?: boolean; wide?: boolean; onClose: () => void; children: ReactNode }) {
  // Dibaca saat render pertama, sebelum autoFocus memindahkan fokus ke dalam dialog.
  const [trigger] = useState(() => document.activeElement as HTMLElement | null)
  // Pemicu di dalam dialog lain: bila dialog itu ikut tertutup, dialog itu yang mengatur fokus.
  const [nested] = useState(() => !!trigger?.closest('[role="dialog"]'))
  const box = useRef<HTMLElement>(null)
  const last = useRef<HTMLElement | null>(null)
  const latest = useRef({ onClose, returnId })
  latest.current = { onClose, returnId }

  useEffect(() => {
    const dialog = box.current!
    function onKeyDown(event: KeyboardEvent) {
      if (event.isComposing || open[open.length - 1] !== dialog) return
      if (event.key === 'Escape' && !event.repeat) latest.current.onClose()
      if (event.key !== 'Tab') return
      const items = [...dialog.querySelectorAll<HTMLElement>(focusable)]
      const first = items[0]
      const end = items[items.length - 1]
      const active = document.activeElement
      const outside = !dialog.contains(active) || active === dialog
      if (!first) event.preventDefault()
      else if (event.shiftKey && (outside || active === first)) { event.preventDefault(); end.focus() }
      else if (!event.shiftKey && (outside || active === end)) { event.preventDefault(); first.focus() }
    }
    open.push(dialog)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      open.splice(open.indexOf(dialog), 1)
      window.removeEventListener('keydown', onKeyDown)
      // Ditunda supaya layar di belakang dialog sudah selesai diperbarui.
      queueMicrotask(() => {
        if (dialog.isConnected || (nested && !trigger?.isConnected)) return
        const id = latest.current.returnId
        const target = trigger?.isConnected && trigger !== document.body ? trigger
          : (id ? document.getElementById(id) : null) ?? document.querySelector<HTMLElement>('.page-content button:not(:disabled)')
        target?.focus()
      })
    }
  }, [trigger, nested])

  // Saat menyimpan, tombol dan isian dinonaktifkan sehingga fokus hilang; kembalikan ke dalam dialog.
  useEffect(() => {
    const dialog = box.current!
    const active = document.activeElement
    if (active && active !== document.body && active !== dialog && !active.matches(':disabled')) return
    const previous = last.current
    if (previous?.isConnected && !previous.matches(':disabled')) previous.focus()
    else dialog.focus()
  })

  return <div className={side ? 'modal-backdrop side-backdrop' : 'modal-backdrop'} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { event.preventDefault(); onClose() } }}>
    <section ref={box} className={side ? 'side-panel' : wide ? 'task-modal card-modal' : 'task-modal'} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1}
      onFocus={(event) => { if (event.target !== event.currentTarget) last.current = event.target }}>
      {children}
    </section>
  </div>
}
