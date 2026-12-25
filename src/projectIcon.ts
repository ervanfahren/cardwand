// Ikon project otomatis (PAP-78): emoji dari kata di nama. Kotaknya netral, bukan berwarna.
// Baris paling atas menang bila beberapa kata cocok; `_` berarti spasi (net_worth = "net worth").
const EMOJI: [string, string][] = [
  ['📋', 'papan board kanban task todo tugas'],
  ['💰', 'net_worth tabungan savings saving finance money budget keuangan uang wallet dompet invest investment investasi'],
  ['🥗', 'gizi nutrition nutri food makanan diet recipe resep meal kitchen dapur'],
  ['🏃', 'fitness workout gym run running lari olahraga sport health kesehatan'],
  ['✈️', 'travel trip journey liburan wisata flight'],
  ['🎵', 'music musik song lagu audio podcast'],
  ['🎮', 'game gaming'],
  ['📷', 'photo foto camera kamera gallery galeri'],
  ['🎬', 'video film movie'],
  ['📚', 'book buku reading library course kursus belajar learn learning study school sekolah'],
  ['📝', 'note notes catatan blog journal jurnal writing docs'],
  ['🛒', 'shop store toko commerce belanja'],
  ['📅', 'calendar kalender schedule jadwal event'],
  ['💬', 'chat message messenger forum community komunitas'],
  ['🏠', 'home house rumah property'],
  ['🌱', 'garden plant tanaman kebun'],
  ['🐾', 'pet cat dog kucing anjing'],
  ['🤖', 'ai bot robot agent'],
  ['💼', 'portfolio portofolio career karier cv resume'],
  ['🎨', 'design desain figma art craft figcraft'],
  ['🌐', 'website web site landing page'],
]

export function projectEmoji(name: string) {
  const text = ` ${name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')} `
  const match = EMOJI.find(([, words]) => words.split(' ').some((word) => text.includes(` ${word.replace('_', ' ')} `)))
  return match?.[0] ?? ''
}

export const projectLetter = (name: string) => (Array.from(name.trim())[0] ?? '?').toUpperCase()
