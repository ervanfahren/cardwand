// Teks sesudah baris "=== PROMPT ===" di deskripsi kartu bisa disalin dengan satu klik (PAP-76).
export function promptIn(text: string) {
  return text.match(/^={3,} *PROMPT *={3,} *\r?\n([\s\S]*)$/m)?.[1].trim() ?? ''
}
