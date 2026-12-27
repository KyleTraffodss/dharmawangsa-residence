# Screenshot dalam Dharmawangsa Residence

Fitur Snapshot mengambil gambar PNG dari kamera game, tanpa menggunakan Windows Shift S.

## Cara memakai

- Saat bermain: tekan **F8** (tanpa tombol tambahan) atau ketuk ikon kamera di HUD.
- Dalam **Mode foto**, pilih **Ambil foto (PNG)**.
- Ketika gambar sedang diproses, tombol dinonaktifkan sementara. Setelah siap, game meminta browser mengunduh file `dharmawangsa-YYYYMMDD-HHMMSS.png`. Foto yang diambil dalam detik yang sama mendapatkan akhiran nomor.
- Buka folder **Downloads** atau lokasi unduh yang sudah diatur di browser. Notifikasi game berarti permintaan unduhan sudah dibuat; periksa file di browser atau folder unduhan untuk memastikan penyimpanan.

Gambar berasal dari frame kamera yang benar-benar dirender, tidak menyertakan HUD HTML atau desktop. Resolusi mengikuti kanvas dan pengaturan grafis saat itu, bukan resolusi khusus yang lebih tinggi. Capture hanya tersedia ketika game terlihat, fokus, dan berada pada mode bermain atau foto. Jika gagal, kembalikan fokus ke game, lalu coba lagi.

## Status verifikasi sumber

Native focused screenshot and related tests: **31/31 PASS** (snapshot-specific 5/5). Full suite **184/184 PASS** and production build succeeded. In a real visible Intel UHD D3D11 browser, F8 while playing and Ambil foto (PNG) in Mode Foto each downloaded a separate valid 823x407 PNG with matching canvas dimensions, visible color variation, unchanged camera/player position and unchanged pointer-lock/game mode. Example image visually inspected without HUD or desktop. Photo capture uses current render resolution, not a dedicated high-resolution screenshot. No new FPS measurement was made.
