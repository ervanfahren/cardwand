import { useEffect, useRef } from 'react'

// Jalankan `task` berulang selama tab terlihat; putaran baru menunggu yang lama selesai.
export function usePoll(task: () => Promise<unknown>, ms = 1500) {
  const latest = useRef(task)
  latest.current = task
  useEffect(() => {
    let timer = 0
    let stopped = false
    async function tick() {
      if (!document.hidden) await latest.current().catch(() => {})
      if (!stopped) timer = window.setTimeout(tick, ms)
    }
    timer = window.setTimeout(tick, ms)
    return () => { stopped = true; clearTimeout(timer) }
  }, [ms])
}
