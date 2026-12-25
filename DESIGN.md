# Aturan Desain

Agent: baca file ini sebelum membuat atau mengubah tampilan. Jika ada hal yang belum diisi, tanyakan pemilik, jangan mengarang.
Ubah keputusan desain di file ini dulu, baru ubah kodenya.

Bagian **[Awal]** diisi sebelum irisan tipis. Bagian **[Lengkapi]** menyusul saat desain matang.

## 1. Arah [Awal]
- Produk dan pengguna: papan Kanban dan memori bersama lokal, untuk pemilik dan AI agent.
- Kesan yang diinginkan (3 kata): clean, minimalis, jelas.
- Referensi: perpaduan Linear dan Notion.
- Tautan Figma:

## 2. Warna [Awal]
Mode terang dan gelap, mengikuti pengaturan Mac.

| Peran | Nilai | Dipakai untuk |
|---|---|---|
| Utama | Terang `#252524`; gelap `#efefeb` | tombol utama, tautan |
| Latar | Terang `#f6f6f5`; gelap `#171716` | halaman |
| Permukaan | Terang `#ffffff`; gelap `#222221` | kartu, panel |
| Teks | Terang `#252524`; gelap `#eeeeee` | isi |
| Teks redup | Terang `#696965`; gelap `#aaa9a4` | keterangan |
| Garis | Terang `#e8e8e5`; gelap `#343431` | pembatas |
| Garis isian | Terang `#8a8a85`; gelap `#75756f` | tepi kolom isian, select, pencarian, pilihan prioritas (kontras minimal 3:1; PAP-28) |
| Sukses / Peringatan / Bahaya | Terang `#4c8a68` / `#b7833e` / `#a6514a`; gelap `#7ab68e` / `#d4a15c` / `#dc8279`, selalu disertai teks atau ikon | status |

### Ikon aplikasi di Dock (disetujui 2026-12-25)
- Papan kanban hitam dengan tongkat ungu (lambang AI agent). Sumber: `design/launcher-icon/3b-tongkat-ungu.svg`. Ungu hanya untuk ikon ini, tidak dipakai di dalam aplikasi.
- Semua objek tetap di dalam bingkai, dan `.icns` tanpa versi 16/32 px. Bila tidak, macOS 27 mengurungnya di kotak abu-abu.

## 3. Huruf [Awal]
- Jenis huruf: Inter Variable, dibundel lokal dari rilis resmi agar tetap bekerja tanpa internet; lisensi ada di `public/fonts/OFL.txt`.
| Peran | Ukuran / tinggi baris | Tebal |
|---|---|---|
| Judul | 26 px / 32 px | 600 |
| Subjudul | 20 px / 26 px | 600 |
| Isi | 16 px / 22 px | 400 |
| Keterangan | 14 px / 18 px | 400 |

## 4. Tombol dan form [Awal]
- Semua tombol: tinggi minimal 44 px, teks 14 px tebal 600, sudut 6 px.
- Utama: isi warna Utama, teks berlawanan. Satu per layar atau dialog.
- Sekunder: latar Permukaan, garis tipis, teks biasa.
- Bahaya: latar Permukaan, garis dan teks warna Bahaya, selalu dengan kata yang menjelaskan tindakannya.
- Nonaktif: tampak pudar.
- Sudut membulat: 4–8 px
- Pilihan prioritas: tombol pilihan yang langsung terlihat (bukan dropdown), di bawah deskripsi. High merah, Normal biru, selalu dengan titik dan teks.
- Input: label selalu terlihat, pesan error di bawah kolom.

## 5. Nada tulisan [Awal]
- Bahasa: Inggris (teks di dalam aplikasi)
- Sapaan: you
- Gaya (santai / formal): santai
- Contoh tombol: "Add task"
- Contoh pesan error (sebutkan masalah dan cara memperbaikinya): "Couldn't save the file. Check that the _papan folder still exists, then try again."

## 6. Jarak dan tata letak [Awal]
- Skala jarak: 4, 8, 12, 16, 24, 32 px.
- Lebar maksimum konten: memenuhi lebar jendela untuk papan Kanban; halaman panduan/memori dibatasi sekitar 960 px agar nyaman dibaca.
- Utamakan desktop karena aplikasi lokal dirancang untuk Mac; pada jendela sempit, papan dapat digulir mendatar dan navigasi tetap bisa dipakai.

### Navigasi (disetujui 2026-12-23, PAP-38)
- Sidebar hanya berisi nama aplikasi, Home, daftar project, dan "Add project".
- Ikon project (sidebar dan Home, PAP-78): kotak netral seperti sebelum PAP-77 (latar Permukaan, garis `--line-strong`, teks redup). Emoji dipilih otomatis dari kata di nama project dan digambar lebih kecil dari huruf awal (12 px di sidebar, 13 px di Home). Bila tidak ada kata yang cocok, huruf awal 14 px. Di layar sempit sidebar hanya menampilkan ikon; nama tetap ada di Home dan untuk pembaca layar. Daftar kata ada di `src/projectIcon.ts`.
- Tidak ada bar atas, breadcrumb, profil, akun, atau setting.
- Board, Guide & memory, dan Archive dibuka lewat tab di bawah judul project.
- Di kanan tab Archive ada tombol titik tiga ("Project options") yang membuka dialog konfirmasi untuk mengarsipkan seluruh project (disetujui 2026-12-23). Project terarsip disembunyikan; dipulihkan lewat `status: active` di `project.md`.
- Di atas kolom Board: pencarian, lalu filter "All" dan "Needs attention" (Needs review, In progress, To do prioritas tinggi).
- Home tetap sebagai overview.

## 7. Komponen [Awal]
Pakai ulang komponen di daftar ini sebelum membuat baru.
| Nama | Fungsi | Varian | Lokasi file |
|---|---|---|---|
| Button | Tindakan | utama, sekunder, bahaya | `src/App.tsx` |
| Text field | Input teks | normal, fokus, error, nonaktif | `src/App.tsx` |
| Task card | Ringkasan tugas | standar, bermasalah | `src/App.tsx` |
| Status badge | Status tugas | tiap kolom, bermasalah | `src/App.tsx` |
| Empty state | Penjelasan layar kosong dan tindakan | tanpa project, tanpa tugas, folder data hilang | `src/App.tsx`, `src/States.tsx` |
| Skeleton | Kerangka saat loading | daftar, papan | `src/States.tsx` |

### Toast (pesan konfirmasi singkat, disetujui lewat PAP-47)
- Posisi: tengah atas jendela, 24 px dari atas.
- Latar: warna Sukses dicampur ke Permukaan (terang 16%, gelap 28%) dengan garis warna Sukses, bukan hitam. Teks tetap warna Teks.

### Efek kartu yang sedang dikerjakan (PAP-46)
- Hanya kartu berstatus In progress yang punya agent (isian `agent` tidak kosong) dan tidak bermasalah.
- Garis tepi 2 px warna biru status, dengan kilau yang berputar mengelilingi kartu (3 detik per putaran). Cukup CSS.
- Efek hanya di garis tepi, tidak menutupi teks. Hilang begitu status berubah.
- "Reduce motion" aktif: garis biru penuh, diam.

### Menu kolom Done (PAP-74)
- "Archive all Done" tidak punya tombol sendiri di judul project, supaya tidak terpencet tanpa sengaja.
- Di kepala kolom Done saja: tombol ikon titik tiga (label "Done column options") tepat di kiri "+", ukuran 44 x 44 px dan redup seperti "+". Tampil hanya bila ada kartu Done yang tidak bermasalah, tidak terpengaruh pencarian atau filter.
- Menu kecil berisi satu tindakan "Archive all Done" (tinggi 44 px, teks 14 px), yang membuka dialog konfirmasi.
- Menu memakai `popover` bawaan browser supaya tidak terpotong papan: Escape, klik di luar, Tab, gulir, atau ubah ukuran jendela menutupnya; fokus kembali ke tombol titik tiga.
- Setelah semua kartu Done diarsipkan, fokus pindah ke "+" kolom Done.

### Kartu ringkasan Home (PAP-79)
- Tugas yang cocok ada di lebih dari satu project: klik membuka menu pilihan project (hanya yang jumlahnya di atas 0, dengan jumlah tugasnya). Memilih satu membuka board project itu.
- Menu memakai `popover` bawaan browser seperti menu kolom Done, selebar kartu, tiap baris 44 px dan teks 14 px. Panah atas/bawah berpindah baris; Escape menutup dan fokus kembali ke kartu.
- Hanya di satu project: langsung dibuka.
- Tidak ada: kartu hanya menampilkan angka 0, tidak bisa diklik (tanpa panah dan efek hover).

### Dialog kartu (Add task dan Edit task, PAP-73)
- Lebar maksimum 880 px. Dialog lain tetap 480 px.
- Avatar "Assigned to": logo untuk agent yang dikenal; "Me" (pemilik) dan nama lain tampil sebagai huruf pertama. Nama lain yang sudah ada di kartu tetap bisa dibuka dan disimpan.
- Dua kolom: kiri isi (Title, Description, lalu "Definition of done" dan "Result notes" saat edit); kanan 264 px untuk Status, Priority, Assigned to, Labels, dan tanggal.
- Jendela 760 px ke bawah: satu kolom, isi lebih dulu.
- Kepala (nomor, judul, Close) dan baris tombol selalu terlihat; hanya bagian tengah yang digulir. Pesan gagal simpan atau gagal membuka tautan tampil di atas tombol.
- Form kartu baru ringkas: hanya Title, Description, dan pengaturan. Kalimat pengantar hanya di form kartu baru.

### Tautan di dialog kartu (PAP-73)
- Dikenali: URL `http`/`https`, dan path Mac yang diawali `~/` atau `/` (minimal dua tingkat, misalnya `/Users/nama`). Path berisi spasi harus diapit backtick atau tanda kutip. Tanda baca penutup kalimat tidak ikut.
- Di bawah Description: daftar "Links" berisi tautan yang terdeteksi, diperbarui saat mengetik, tersembunyi bila tidak ada. Tiap baris tinggi minimal 44 px.
- Di "Definition of done" dan "Result notes": tautan aktif di dalam teks (tautan di tengah kalimat tidak diberi tinggi 44 px).
- Tampilan: warna Utama, bergaris bawah.
- URL terbuka di tab baru. Path hanya ditampilkan di Finder, tidak dibuka atau dijalankan, dan hanya yang ada di dalam folder home.

### Tombol Copy prompt (PAP-76)
- Muncul di antara Description dan "Links" hanya bila deskripsi memuat baris `=== PROMPT ===` (minimal tiga tanda sama dengan di tiap sisi). Menyalin semua teks sesudah baris itu.
- Tombol sekunder; hasil salin tampil sebagai teks redup di sampingnya.
- Kartu pertama tiap project baru memakainya; isinya dari `templates/setup-card.template.md`.

### Bagian baca saja di dialog kartu (PAP-53)
- "Definition of done" dan "Result notes" tampil di bawah Description, sebagai teks apa adanya (bukan kolom isian).
- Tinggi maksimum 240 px per bagian, lebihnya digulir. Bila kosong: "Nothing written yet."
- Tidak tampil di form kartu baru.

### Tanggal di dialog kartu (PAP-70)
- Di kolom kanan, paling bawah, teks redup 14 px: "Created YYYY-MM-DD" dan "Last updated YYYY-MM-DD". Tanggal saja, tanpa jam.
- Isian yang kosong di file tidak ditampilkan. Tidak tampil di form kartu baru.

### Konflik simpan di dialog kartu (PAP-57)
- Panel menampilkan versi tersimpan terbaru; ketikan tetap di form.
- Panel ada di paling atas bagian yang digulir, dan langsung terlihat saat konflik.
- Tombol utama menjadi "Save my version": menimpa versi di panel dengan seluruh isi form. Bila file berubah lagi, ditolak lagi.
- "Use latest version" (sekunder, di panel) selalu bertanya dulu, lalu mengisi ulang form.

### Tombol bantuan dan panel samping (PAP-71)
- Tombol ikon "?" (sekunder, 44 x 44 px, label "Help") di kanan "Add task"; tetap ada di semua tab project walau "Add task" tidak tampil.
- Panel samping terbuka dari kanan, lebar maksimum 640 px, setinggi jendela. Kepala panel tetap, isi digulir.
- Isinya `docs/help.md` apa adanya (bahasa Inggris); tautan tampil sebagai teks. Memakai `src/Dialog.tsx` dengan `side`, kode di `src/HelpPanel.tsx`.

### Folder dan file yang dilewati (PAP-62)
- Pemberitahuan bergaya peringatan (sama dengan peringatan cadangan) di atas semua layar, tanpa tombol tutup; hilang sendiri setelah diperbaiki.
- Menyebut tiap folder atau file beserta sebabnya. Daftar tinggi maksimum 96 px, lebihnya digulir.
- Nama berawalan `.` atau `_` sengaja disembunyikan dan tidak disebut.

## 8. Kondisi layar [Awal]
Setiap keadaan memberi tahu apa yang terjadi dan tindakan berikutnya. Saat menyimpan gagal, teks yang belum tersimpan tetap dipertahankan.

| Layar | Kosong | Loading | Error / koneksi | Berhasil |
|---|---|---|---|---|
| Home | "Add your first project" dengan tombol tambah project | Tampilkan kerangka daftar, bukan layar kosong | Jika `_papan` tidak ada, jelaskan folder yang dicari dan tampilkan tindakan untuk membuka/memilih folder | Tampilkan daftar project dan ringkasan tugas yang perlu perhatian |
| Board | "No tasks yet" dengan tombol tambah tugas | Pertahankan judul project dan tampilkan kerangka kolom/kartu | Kartu dengan format keliru tetap muncul bertanda masalah; jika server lokal putus, tampilkan status koneksi dan tombol coba lagi | Kartu dan kolom tampil; perubahan agent muncul otomatis |
| Task editor | Form baru dengan judul sebagai isian wajib | Tombol simpan menunjukkan proses; cegah klik ganda | Jika file berubah, tahan simpan, tampilkan versi terbaru dan pertahankan draf; jika gagal tulis, beri coba lagi | Konfirmasi singkat; tampilkan kartu yang tersimpan |
| Guide / memory | Jelaskan bahwa belum ada isi dan berikan tindakan untuk menulis | Tampilkan kerangka teks | Konflik atau gagal tulis mengikuti aturan editor kartu; draf tetap ada | Tampilkan isi file terbaru |
| Project form | Nama project wajib; tombol simpan nonaktif jika kosong | Tampilkan proses simpan dan cegah klik ganda | Nama duplikat atau kegagalan simpan dijelaskan di bawah kolom yang terkait | Kembali ke Home dan buka project baru |
| Archive | "Nothing archived" tanpa tindakan tambahan | Tampilkan kerangka daftar arsip | Jika pemulihan gagal, jelaskan dan beri coba lagi | Tampilkan daftar arsip dan tindakan pulihkan |

## 9. Aksesibilitas [Awal]
- Kontras teks minimal 4,5:1 (teks besar 3:1); cek nilai warna saat implementasi.
- Area klik/sentuh minimal 44 x 44 px.
- Semua tindakan bisa dipakai dengan keyboard dan fokus terlihat.
- Informasi status tidak hanya disampaikan lewat warna; gunakan teks atau ikon yang punya label.
- Form memakai label yang terlihat; pesan validasi dan error ditempatkan dekat kolom terkait.
- Setelah dialog dibuka, fokus masuk ke dialog; setelah ditutup, fokus kembali ke pemicu.
- Dialog memakai `src/Dialog.tsx`: Escape menutup dan Tab tidak keluar dari dialog.

## 10. Penerapan
- Nilai warna, huruf, dan jarak disimpan di pengaturan tema Tailwind. Jangan menulis nilai langsung di komponen.
