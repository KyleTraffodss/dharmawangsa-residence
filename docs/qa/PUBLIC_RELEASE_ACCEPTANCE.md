# Penerimaan snapshot sumber publik

Snapshot ini mencakup 17 rumah yang dapat dijelajahi (rumah utama, enam vila inti dan sepuluh vila tetangga), 46 rumah latar dengan model interior berperabot di luar batas permainan, enam vila berarsitektur unik, 12 balkon yang dapat digunakan, gerbang mobil/pedestrian, fasilitas umum, serta kendaraan mobil dan motor yang dapat dikendarai. Interaksi nyata meliputi membuka pintu/gerbang, duduk, berbaring, lampu, TV, keran, wastafel, toilet, laci, kompor dan peralatan lain. Permukaan terkonfirmasi yang berimpit dipisahkan secara geometris, disertai regresi tabrakan dan akses. LOD dan instancing mempertahankan detail dekat; screenshot PNG tersedia lewat F8 dan tombol Mode Foto.

## Verifikasi terbaru

- Typecheck: exit 0.
- Suite otomatis: **245/245 lulus**, durasi 108,20 detik, tanpa gagal, skip, cancel atau todo, exit 0.
- Build produksi: 108 modul, 9,15 detik, exit 0; peringatan ukuran chunk standar.
- Sesi DEV Low Intel UHD dengan pekerjaan lain berjalan: motor **32,98 FPS rata-rata, 32,11 FPS bergerak**; masuk, akselerasi, rem, mundur dan turun terverifikasi. Ini sampel pendek, bukan benchmark seluruh kawasan. Pada sesi sebelumnya, SUV melaju keluar gerbang dan turun; 35,46 FPS bergerak.
- Sinyal audio digital peramban aktual terukur: mesin SUV idle 183,03 Hz dan motor 215,33 Hz; perubahan RPM, pause/resume, serta mute/unmute (RMS keluaran nol ketika bisu) terverifikasi. Suara speaker fisik belum diverifikasi.
- Delapan screenshot gameplay dari empat pasang posisi telah diperiksa. Tidak terlihat konflik permukaan pada sampel tersebut; ini bukan jaminan setiap frame/lokasi. Bukti mentah, data pribadi dan catatan operasional tidak termasuk snapshot publik.

## Batas hasil

FPS produksi ketika bergerak dan full-route pada revisi terbaru belum terverifikasi. Sebagian retest browser terhenti setelah kehilangan fokus. Tidak ada klaim bebas bug, seluruh perangkat, fotorealisme penuh, semua sudut bebas flicker, atau suara speaker aktual.

## Menjalankan

Dari root proyek, gunakan `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, lalu `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. Buka `http://127.0.0.1:4173/`. VSync mengikuti peramban. Sajikan hanya `dist/` untuk hosting produksi. Lihat [panduan screenshot](SNAPSHOT_USAGE.md).

## Pembaruan akses timur dan benturan geometri

50 pohon asli diperiksa, 45 disesuaikan termasuk koreksi lanjutan di penghubung. Regresi memeriksa jarak pohon dari jalan, rumah, dan enam vila. Akses timur kini tersambung ke jalan asli sampai simpang, dengan batas fisik dan pengujian jalan kaki, mobil serta motor. Tanaman vila tetangga dan permukaan sofa Type C diperbaiki. 252/252 tes, typecheck, serta build produksi 108 modul (5,37 detik) lulus, exit 0. Pengujian browser terbaru belum dapat diverifikasi karena kanvas tidak tersedia saat visibilitas tersembunyi. Tidak ada klaim FPS/visual baru; hasil sesi sebelumnya hanya historis.
