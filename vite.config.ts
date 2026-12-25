import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { papanApi } from './server/papan.mjs'

export default defineConfig({
  plugins: [react(), tailwindcss(), papanApi()],
  // Tanpa WebSocket, halaman tidak memuat ulang sendiri saat server menyala lagi, sehingga ketikan
  // di form tidak hilang (BUG-10). Akibatnya perubahan kode baru tampil setelah halaman dimuat ulang.
  server: { host: '127.0.0.1', ws: false, forwardConsole: false },
})
