# Dharmawangsa Residence

Jelajahi rumah dua lantai dan kawasan hunian dengan enam vila, gerbang dan jalan penghubung, clubhouse, parkir, taman, serta kolam komunal dari sudut pandang orang pertama. Di **Eksplorasi**, buka gerbang, coba peralatan rumah, berenang, atau ubah waktu dan cuaca. Di **Mode kreatif**, atur posisi dan warna 40 perabot di 12 zona. Kedua mode memakai simpanan terpisah.

**Snapshot sumber publik dari perluasan kawasan Dharmawangsa Residence.** Proyek dapat dijalankan sebagai aplikasi web statis tanpa akun gim, kunci API, atau koneksi ke situs asal. Denah dan ukuran dalam simulasi bukan gambar kerja.

## Menjalankan salinan bersih

Acuan arsip: **Node.js 24.24.0 dan npm 11.21.3**. Salinan pengembangan diperiksa dengan Node.js 26.13.1 dan npm 12.2.2 di Windows. Gunakan direktori kerja yang dapat ditulis. Perbaikan portabilitas guard subprocess C08 mengganti pencocokan pemisah POSIX literal dengan pemeriksaan jalur native; suite penuh terbaru lulus 179/179. Vite meminta Node `^20.19.0 || >=22.12.0`, tetapi itu bukan jaminan bahwa seluruh pengujian berjalan di Node 20. Pengujian juga memakai dukungan TypeScript bawaan Node dan Web Storage eksperimental.

Dari akar proyek yang berisi [package.json](package.json) dan [package-lock.json](package-lock.json), jalankan perintah berikut berurutan. Berhenti jika satu langkah gagal.

```sh
node --version
npm --version
npm ci --include=dev --ignore-scripts --no-audit --no-fund
npm run typecheck
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Buka `http://127.0.0.1:4173/`. Hentikan pratinjau dengan Ctrl+C. Jangan buka `index.html` langsung dari sistem berkas. Instalasi memerlukan akses ke registri npm yang diizinkan atau cache lengkap. Untuk menjalankan gim tidak diperlukan Blender, Python, basis data server, berkas `.env`, atau bahan referensi pemilik.

- **Saat menyunting kode:** jalankan `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort` di salinan kerja. Server pengembangan membaca sumber. Pratinjau hanya menyajikan hasil terbaru di `dist/`, jadi jalankan kembali `npm run build` setelah menyunting. Port 5173 dan 4173 tidak berbagi simpanan.
- **Tampilan:** gunakan peramban dengan JavaScript dan WebGL 2 untuk tampilan penuh. Jika muncul **Mode kompatibilitas 3D**, gim memakai Canvas dengan pencahayaan dan material yang lebih sederhana. Periksa akselerasi grafis peramban bila ingin mencoba WebGL.

## Kontrol dan percobaan pertama

Pilih **Mulai bermain** atau **Lanjutkan**. Bidik gerbang dari dekat, lalu tekan **E**. Bila ada beberapa aksi, pilih dulu dengan roda tetikus atau tombol `[` dan `]`.

| Tujuan | Kontrol bawaan |
| --- | --- |
| Bergerak, berlari, merunduk | WASD, tahan Shift kiri, tahan C |
| Melihat | Tetikus atau panah. Q dan R untuk menoleh kiri dan kanan |
| Melompat, naik di air, menyelam | Spasi untuk melompat atau naik, C untuk menyelam |
| Aksi terpilih, periksa, aksi lain | E, F, X |
| Putar, letakkan, lempar barang yang dibawa | V, G, T. Shift + roda tetikus mengubah jarak bawa |
| Denah, jeda | Tab, Esc. Denah menunjukkan posisi tanpa memindahkan pemain |
| Masuk/keluar mobil atau motor | Dekati kendaraan, E; hentikan kendaraan sebelum turun |
| Mengemudi dan rem | W/S maju/mundur, A/D membelok, Spasi rem tangan. H klakson (jika tidak dipetakan ke aksi lain). |

Di layar sentuh, geser tuas kiri untuk berjalan, usap sisi kanan untuk menoleh, lalu ketuk aksi yang muncul. Untuk mencoba tata letaknya, buka **Pengaturan → Selalu tampilkan kontrol sentuh → Terapkan**. Menu [Kontrol](src/ui/bindings.ts) menyediakan pemetaan ulang tombol. Di **Pengaturan** tersedia ukuran teks, sudut pandang, sensitivitas, opsi mengurangi gerakan, dan volume. Pilihan kualitas grafis muncul di jalur WebGL: Otomatis, Rendah (Low), Sedang, Tinggi (High), Ultra. Pada Rendah, vila dan clubhouse jauh beralih ke proxy dengan hysteresis batas 26–34 m; kendaraan jauh juga memakai LOD. Tinggi/Ultra mempertahankan detail bangunan penuh. Ini culling/LOD visual, bukan streaming aset dari disk; collision tetap mengikuti geometri native. Pengaturan audio menyediakan volume master, efek dan ambience, Bisukan semua, serta Musik latar opsional.

**Mode kreatif.** Pilih mode dari menu awal atau jeda. Sesi baru dimulai menghadap bangku. Berdiri dengan tangan kosong, bidik perabot, pilih **Tata**, lalu:

1. Geser dengan WASD atau tuas. Tekan **V** untuk memutar 15° dan **X** untuk berganti antara Asli, Giok, Terakota, dan Nila.
2. Pilih **Taruh** (E) untuk menerapkan atau **Batal** (G) untuk membuang usulan. **Asal** (F) langsung mengembalikan perabot terpilih ke kondisi awal bila posisinya aman. Letakkan di ruang dan lantai asal, jauh dari lintasan pintu, tepi, pemain, dan benda lain.
3. Setelah selesai menata, gunakan **Urungkan/Ulangi** atau Ctrl+Z dan Ctrl+Shift+Z. Riwayat menyimpan hingga 40 perubahan selama sesi, tidak ikut diekspor.
4. Pilih **Jeda kreatif → Simpanan → Simpan sekarang**. Muat ulang, buka **Mode kreatif** dan periksa posisi serta warna. Pilih **Kembali ke eksplorasi** untuk kembali ke sesi biasa.

Jika tetikus tidak terkunci, klik pemandangan atau gunakan panah. Dalam **Jeda → Waktu dan cuaca**, pilih waktu serta cuaca lalu tekan **Terapkan**. **Mode foto** menyimpan tampilan tanpa antarmuka sebagai PNG.

Bila tersangkut, **Kembali ke gerbang** mencoba memindahkan pemain ke titik aman tanpa mereset rumah. **Atur ulang mode kreatif** menghapus progres kreatif setelah konfirmasi. Unduh cadangan sebelum mencoba reset atau memulai permainan baru.

## Simpanan lokal dan privasi

- Progres disimpan berkala saat bermain dan saat menjeda. Untuk berpindah perangkat atau menutup sesi penting, gunakan **Simpanan → Simpan sekarang**, tunggu konfirmasi, lalu pilih **Unduh cadangan** di masing-masing mode.
- Eksplorasi memakai slot `main` dan berkas `dharmawangsa-simpanan.json`. Kreatif memakai slot `creative` dan berkas `dharmawangsa-kreatif.json`. **Buka cadangan** hanya menerima berkas untuk mode yang sama. Impor mengganti keadaan saat ini dan dapat membawa pengaturan dari berkas. Batas: 640.000 byte UTF-8 dan 2.500 entri objek.
- [SaveStore](src/game/save.ts) memakai IndexedDB `dharmawangsa-residence`, object store `residence`, dan dapat beralih ke `localStorage` jika basis data tak tersedia. Preferensi dan pemetaan tombol memakai `dharmawangsa.settings.v1` dan `dharmawangsa.keys.1`. Pengaturan dan tombol berlaku di kedua mode untuk profil dan alamat yang sama.
- Tidak ada sinkronisasi akun. Perubahan protokol, nama host, port, atau profil bisa membuat progres tampak hilang. Mode privat, kuota, dan pembersihan data peramban dapat menghilangkan simpanan. Coba alamat serta profil lama sebelum memilih **Permainan baru**.
- Simpan sendiri berkas JSON dan foto PNG hasil ekspor. Jangan masukkan simpanan pribadi, foto, rekaman pengguna, referensi pemilik, atau kredensial ke repositori maupun folder `public/`.

## Peta kode

| Lokasi | Peran |
| --- | --- |
| [index.html](index.html), [src/main.ts](src/main.ts) | Titik masuk aplikasi. Merakit sesi, input, siklus gambar, audio, jeda saat fokus hilang, serta antrean simpan per slot. |
| [Kontrak](src/contract.ts), [dunia](src/world/), [perakit dunia](src/world/index.ts) | `buildWorld()` menyatukan arsitektur, interior dan lanskap. Identitas entitas menghubungkan gambar, interaksi dan simpanan. |
| [Mesin](src/game/), [siklus simulasi](src/game/index.ts), [editor](src/game/creative.ts) | `makeGame()` membentuk sesi. Simulasi biasa berjalan dengan langkah 1/60 detik, maksimal delapan langkah per panggilan. Ini bukan pengukuran FPS. |
| [Benda bergerak](src/game/carry.ts) | `@dimforge/rapier3d-compat` 0.19.3 menangani benda lepas. Jika WebAssembly gagal dimuat, tersedia jalur kinematik yang lebih sederhana. |
| [WebGL](src/render.ts), [Canvas](src/software.ts), [material](src/art/) | Three.js 0.180.0 (r180), material dan cahaya. Mode Canvas menghitung kedalaman di CPU. |
| [Antarmuka](src/ui/), [layar](src/screen.css), [editor](src/creative.css), [audio](src/ui/audio.ts) | Menu, HUD, kontrol sentuh, pengaturan, dan pemutaran suara dengan Web Audio. |
| [Modul seni](art/), [aset statis](public/) | `art/` berisi kode yang ikut dikompilasi. Vite menyalin isi `public/` ke hasil build, termasuk dua GLB. |
| [Pengujian](tests/), [alat ukur](scripts/) | Uji simulasi, pemulihan data, aset dan kontrak layar. Pengukur interval tidak menggantikan uji kinerja perangkat. |
| [Konfigurasi TypeScript](tsconfig.json) | TypeScript 5.9.3, mode strict, target ES2023. `npm run typecheck` menjalankan `tsc --noEmit` secara terpisah dari Vite 7.3.8. Tipe Three.js memakai `@types/three` 0.180.0. |

**Jangan menyalin dua GLB saja.** [Arsitektur](src/world/architecture.ts) mengimpor [cache atap](art/architecture/hip-cache.ts). [Interior](src/art/interior.ts) memakai modul TypeScript, termasuk [modul ruang privat](art/interior/private.ts) dan [perakit furnitur](art/interior/joinery.ts) yang membaca [data kit](art/interior/kit.json). Canvas memerlukan [raster interior](art/interior/fallback-raster.ts).

Jika mengubah entitas, pertahankan ID lama. Periksa bentuk, jangkauan aksi, penghalang serta pemulihan simpanan bersama-sama. Setelah mengubah editor, uji juga benda di atas meja dan posisi pemain setelah memuat ulang.

## Pengujian dan batas bukti

`npm test` menjalankan `node --experimental-strip-types --test tests/*.test.*`. Pertahankan instalasi npm sesuai lockfile: uji viewport juga memakai PostCSS 8.5.35, dependensi transitif Vite. Direktori `tests/` harus dapat ditulis karena satu uji membuat penyimpanan lokal sementara dalam proses Node terpisah. Biarkan `V2_CREATIVE_EVIDENCE` tidak disetel. Pemeriksaan khusus kit referensi privat tidak aktif di arsip ini. Jangan membuat manifes kosong untuk mengaktifkannya.

Untuk mengisolasi masalah setelah instalasi, jalankan kelompok terkait:

```sh
node --experimental-strip-types --test tests/core-boundaries.test.mjs tests/core-residence.test.mjs
node --experimental-strip-types --test tests/creative-runtime.test.mjs tests/v2-creative-audit.test.mjs tests/v2-release.test.mjs
node --experimental-strip-types --test tests/mobile-viewport.test.mjs
```

- **Kreatif:** [uji tata ruang](tests/creative-runtime.test.mjs) memeriksa 40 perabot dalam satu tata letak. Kasus C12 dalam [audit editor](tests/v2-creative-audit.test.mjs) menguji perpindahan, putaran, warna, pemulihan, pembatalan dan pengulangan untuk setiap benda secara terpisah. Cocokkan jumlah benda dan zona pada keluaran diagnostik.
- **Data uji:** [katalog skenario](tests/qa/seed.json), [contoh v1](tests/v2-creative-audit-legacy.json) dan [kumpulan simpanan v1](tests/v2-release-v1-snapshots.json.gz) adalah data uji, bukan profil pengguna. Simpanan contoh berasal dari skenario permainan terkendali, tanpa menyalin progres pemain. Pertahankan byte aslinya. Jangan mengganti contoh dengan simpanan pribadi atau membuat ulang data lama menggunakan versi baru.
- **Sentuh:** [uji viewport](tests/mobile-viewport.test.mjs) memeriksa agar bidang usap tetap transparan ketika ditekan, HUD dan kanvas berbagi tinggi layar dinamis, serta kanvas tersembunyi tidak menimpa tampilan. Pengujian ini memakai simulasi peristiwa masukan, bukan peramban di ponsel. Di ponsel, tahan tuas sambil mengusap, putar layar, pindah aplikasi, lalu kembali dan periksa jeda serta kendali.
- **Pemeriksaan tambahan, bila tersedia:** hanya jika `tests/v2-release-build.mjs`, `ASSET_REGISTER.csv` dan `docs/qa/production.json` ikut disertakan, jalankan `node tests/v2-release-build.mjs --offline` setelah membangun `dist/` dan menyiapkan cache npm lengkap. Alat ini membuat salinan sementara, mengulang instalasi, pemeriksaan tipe, uji, dan build lalu membandingkan SHA-256 hasilnya dengan build lokal. Data produksi lama dipakai untuk membandingkan ukuran saja. Jangan gunakan `--write` saat memeriksa arsip.

Pemeriksaan terkini: typecheck exit 0, 179/179 uji otomatis lulus, production build exit 0. Pada satu sesi fisik DEV Low dengan Intel UHD, rute berjalan, berkendara, parkir, turun dan mencapai fasilitas selesai; rata-rata tertimbang seluruh sesi 51,10 FPS. Production Low diam terukur 45,77 FPS. FPS bergerak produksi, uji fisik motor dan pembandingan foto dua arah belum terverifikasi. Data ini bukan jaminan performa atau bebas bug pada perangkat lain. Pemilik mengonfirmasi SFX/ambience terdengar; kendali volume belum diverifikasi fisik. Lihat [ringkasan penerimaan](docs/qa/PUBLIC_RELEASE_ACCEPTANCE.md). Mode foto tidak menyediakan kamera orbit atau terbang bebas.

## Asal aset dan pengerjaan ulang

- Pertahankan [pemberitahuan](public/licenses/NOTICES.txt), [MIT untuk Three.js](public/licenses/three-MIT.txt) dan [Apache 2.0 untuk Rapier](public/licenses/rapier-Apache-2.0.txt). Pemberitahuan mencantumkan tujuh koleksi tekstur Poly Haven dengan lisensi CC0. **Lisensi tersebut tidak mencakup seluruh proyek.** Tinjau asal, metadata dan hak setiap berkas sebelum mengubah akses atau penggunaan.
- Audio pengembangan menambahkan SFX dan ambience prosedural, mesin kendaraan, klakson, rem, benturan, serta musik ambient orisinal opsional; pemilik mengonfirmasi keluaran SFX dan ambience terdengar; kendali volume belum diverifikasi fisik. Tiga bank lokal arsip memuat 52 penanda suara: [foley](public/assets/audio/foley.json), [home](public/assets/audio/home.json), dan [garden](public/assets/audio/garden.json). Kredit proyek menyebut suara orisinal. Ini bukan konfirmasi hak secara independen. Pemutaran dimulai setelah interaksi. Bila suara tidak terdengar, periksa volume, dukungan FLAC dan respons JSON serta FLAC di `assets/audio/`.
- **Blender bersifat opsional.** Gunakan salinan terpisah bila pemilik mengizinkan penyuntingan model. Bila disertakan, berkas `art/architecture/residence.blend`, `art/interior/furniture.blend` dan `art/environment/Taman-Senja.blend` adalah salinan kerja dengan metadata jalur lokal dibersihkan, bukan render baru. Acuan pembukaan: Blender 4.3.2, tanpa skrip otomatis. Jangan menimpa aset arsip ketika mengekspor atau membangun ulang.
- Jika bahan tekstur sumber turut disimpan, dua JPEG linen juga memakai salinan dengan metadata dibersihkan. Sidik SHA-256 salinan yang dibersihkan berbeda dari berkas asli. Jangan memakai daftar hash lama untuk memverifikasi salinan itu. Hal ini terpisah dari tekstur WebP yang dipakai gim.
- Pembuatan ulang peta material membutuhkan templat `asset-register-template.csv` yang tidak terlacak di sumber v3. Jangan menggantinya dengan berkas kosong. Gunakan tekstur siap pakai untuk build aplikasi. Kehadiran model atau skrip tidak membuktikan semua masukan produksi seni tersedia, berizin, atau dapat diregenerasi identik.

## Jika kelak diperlukan hosting privat

1. Hanya setelah ada izin terpisah, siapkan tujuan baru dengan autentikasi yang membatasi akses ke pemilik, termasuk untuk setiap aset. `private: true` di npm dan `noindex` di HTML tidak membatasi siapa yang bisa membuka situs.
2. Bangun dari salinan terverifikasi. Sajikan **hanya isi `dist/`** di akar origin HTTPS tersendiri. Gunakan `index.html` sebagai titik masuk. Pertahankan nama, huruf besar-kecil, aset, dan direktori lisensi. Jangan sajikan folder sumber atau pengujian. Jangan gunakan server pengembangan atau Vite Preview sebagai server produksi.
3. Pastikan aset JavaScript, CSS, WebP, GLB, JSON dan FLAC menerima tipe konten yang sesuai, bukan HTML pengganti. Uji akses tanpa autentikasi harus ditolak. Setelah masuk, periksa pembukaan, gerak, suara, perubahan perabot, penyimpanan dan muat ulang.
4. Jangan gunakan ulang identitas, konfigurasi, atau kredensial situs lama. Jangan aktifkan penerbitan otomatis dari arsip. Tidak ada langkah di atas yang memerlukan perubahan pada situs asal.

## Identitas sumber

| Identitas sumber | Nilai |
| --- | --- |
| Versi situs asal | v3 |
| Commit sumber | `14ec987323a3caf4dee5d93d77df70512bfc08f1` |
| Git tree sumber | `2486def86c361f6e6395c5aa248c861c61772891` |
| Inventaris sumber sebelum pengemasan arsip | 337 berkas terlacak |
| SHA-256 `package-lock.json` | `fdb6fc7a4321cc3e9b64e1bc84fe45b32af637a9e994b54692ead46543c080dc` |

Identitas ini merujuk ke sumber asal, bukan commit arsip atau jumlah berkas di salinan ini. Snapshot ini menyertakan sumber dan aset proyek yang disetujui untuk publikasi; bukti QA mentah serta catatan operasional privat tidak disertakan. Arsip memilih kode, aset aplikasi dan pengujian agar dapat dipakai tanpa identitas hosting, bahan referensi pribadi, atau catatan sesi. Versi paket npm tetap `0.1.0` dan format simpanan tetap v1. Nama uji berawalan `v2-` berasal dari tahap pengembangan yang masih relevan di v3.
