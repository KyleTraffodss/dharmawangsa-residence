# Penerimaan snapshot sumber publik

Snapshot ini mencakup perluasan kawasan, enam vila, fasilitas, kendaraan pemain dan AI, audio, serta pengaturan grafis. Bukti QA mentah, identitas internal, dan catatan operasional tidak disertakan.

## Verifikasi yang telah dilakukan

- Typecheck: exit 0.
- Suite otomatis: **179/179 lulus**, tanpa gagal, skip, cancel atau todo, exit 0.
- Build produksi: 99 modul, 5,28 detik, exit 0; peringatan ukuran chunk standar.
- Sesi fisik DEV Low pada Intel UHD D3D11: seluruh rute jalan kaki, naik mobil, manuver, keliling, kembali parkir, turun dan mencapai fasilitas lulus. Rute mobil 297,46 m, tanpa recovery.
- Rata-rata FPS per tahap: jalan 54,50; manuver 33,08; perimeter 48,84; keluar kendaraan 60,06; berjalan ke fasilitas 59,90. Rata-rata tertimbang 51,10 FPS (13.276 frame/259,82 detik).
- Production Low saat diam: 45,77 FPS (551 frame/12,0389 detik). Ini bukan benchmark produksi bergerak.
- SFX dan ambience terdengar menurut konfirmasi pemilik. Kendali volume dan mute belum diverifikasi fisik.

## Batas hasil

FPS berkendara pada build produksi, uji motor fisik, serta foto pembanding dua arah area penghubung belum terverifikasi. Foto pembanding terhambat perubahan kamera saat mengambil tangkapan layar. Hasil tidak menjamin seluruh perangkat atau bebas bug.

## Menjalankan

Dari root proyek, gunakan `npm ci`, `npm run build`, lalu `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. Buka `http://127.0.0.1:4173/`. VSync mengikuti peramban. Sajikan hanya `dist/` untuk hosting produksi; jangan sertakan bahan kerja atau catatan QA mentah.

## Pembaruan Snapshot PNG

- Typecheck: exit 0. Tes terarah: 31/31 lulus; suite penuh **184/184 lulus** (tanpa gagal, skip, cancel atau todo), exit 0. Build produksi: 100 modul, 5,21 detik, exit 0.
- Unduhan PNG fisik pada peramban Intel UHD D3D11 terverifikasi untuk F8 saat bermain dan tombol Ambil foto (PNG) dalam Mode Foto. Kedua file PNG RGB berukuran 823×407 cocok dengan kanvas, berisi variasi warna adegan, dan posisi pemain, kamera, mode serta pointer lock tetap stabil. Tidak ada pengukuran FPS baru.
- Lihat [panduan screenshot](SNAPSHOT_USAGE.md) untuk cara menggunakan fitur ini. Bukti mentah pengujian tetap tidak disertakan.
