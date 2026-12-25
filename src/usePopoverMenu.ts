import { useEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ToggleEvent } from 'react'

// Perilaku bersama menu `popover` bawaan browser (PAP-74, PAP-79): posisi, fokus, dan keyboard.
// `popover` berada di lapisan teratas, jadi tidak terpotong oleh wadah yang bisa digulir.
export function usePopoverMenu(measure: (trigger: DOMRect) => { width: number; height: number; left: number }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  // Posisi menu dihitung sekali saat dibuka, jadi ditutup bila layar bergeser.
  useEffect(() => {
    if (!open) return
    const close = (event: Event) => {
      // Menggulir isi menu sendiri tidak menutupnya.
      if (event.target !== menu.current) menu.current?.hidePopover()
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  function place() {
    const box = button.current!.getBoundingClientRect()
    const { width, height, left } = measure(box)
    const { clientWidth, clientHeight } = document.documentElement
    const fitWidth = Math.min(width, clientWidth - 16)
    const below = box.bottom + 4
    menu.current!.style.width = `${fitWidth}px`
    menu.current!.style.left = `${Math.max(8, Math.min(left, clientWidth - fitWidth - 8))}px`
    menu.current!.style.top = `${below + height > clientHeight ? Math.max(8, box.top - 4 - height) : below}px`
  }

  const menuProps = {
    ref: menu,
    popover: 'auto' as const,
    role: 'menu',
    onBeforeToggle: (event: ToggleEvent<HTMLDivElement>) => { if (event.newState === 'open') place() },
    onToggle: (event: ToggleEvent<HTMLDivElement>) => {
      const isOpen = event.newState === 'open'
      setOpen(isOpen)
      if (isOpen) menu.current?.querySelector('button')?.focus()
      // Klik di area kosong membuang fokus; kembalikan ke pemicu.
      else if (document.activeElement === document.body) button.current?.focus({ preventScroll: true })
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const items = [...menu.current!.querySelectorAll('button')]
        const step = event.key === 'ArrowDown' ? 1 : -1
        items[(items.indexOf(document.activeElement as HTMLButtonElement) + step + items.length) % items.length]?.focus()
      }
      // Tab menutup menu, lalu berjalan seperti biasa dari tombol pemicu.
      if (event.key === 'Tab') { button.current?.focus(); menu.current?.hidePopover() }
    },
  } satisfies HTMLAttributes<HTMLDivElement> & { ref: typeof menu }

  return { open, button, menu, menuProps }
}
