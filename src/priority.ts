// Layar hanya menawarkan High dan Normal. Kartu `low` tampil sebagai Normal dan tetap `low` saat disimpan.
export const cardPriority = (choice: string, previous?: string) =>
  choice === 'High' ? 'high' : previous === 'low' ? 'low' : 'medium'
