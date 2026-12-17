# Kalkulator KBLI melalui Apps Script

Kalkulator KBLI membaca dan menulis Google Sheets melalui Apps Script Web App, tanpa memanggil Edge Function `google-sheets` untuk data halaman ini. Spreadsheet tetap privat; jangan aktifkan "Publish to web".

## Prasyarat

- Akun yang menjalankan Apps Script memiliki akses Editor ke spreadsheet KBLI dan akses baca ke spreadsheet pengguna, konfigurasi Satker, serta Master Organik.
- Pengguna masuk dengan username/password SIMAJA. Apps Script memvalidasi kredensial pada sheet `user`, hanya mengizinkan Satker 3210, lalu menerbitkan token bertanda tangan yang berlaku 24 jam.
- Setiap operasi membaca ulang akun dan Satker dari sheet pengguna. Browser tidak mengirimkan peran atau ID spreadsheet sebagai sumber otorisasi.
- Pembaruan memakai nomor baris sumber, mengunci penulisan, memeriksa ulang kolom Y, dan menulis hanya kolom Y:AA. Data yang sudah diverifikasi tidak dapat ditimpa.

## Deploy

1. Buat project Google Apps Script baru dan tambahkan `Code.gs`, `Bridge.html`, dan `appsscript.json` dari folder `scripts/apps-script-sensus-kbli`.
2. Deploy sebagai **Web app**, dijalankan sebagai pemilik deployment, dengan akses **Anyone**. Endpoint dapat dibuka publik, tetapi operasi Sheet memerlukan kredensial SIMAJA dan token sesi yang valid.
3. Setujui izin spreadsheet sebagai pemilik. Pastikan pemilik dapat membaca Master Config dan Master Organik Satker 3210, serta mengedit spreadsheet KBLI.
4. Tambahkan environment variable `VITE_SENSUS_KBLI_APPS_SCRIPT_URL` berisi URL Web App `/exec` di `.env.local` untuk lokal dan di Vercel Production, lalu build/deploy ulang.
5. Untuk preview Vercel, tambahkan origin preview yang tepat ke `ALLOWED_PARENT_ORIGINS` di `Bridge.html`. Origin lokal yang diizinkan adalah `http://localhost:8080`.
6. Setelah mengubah file Apps Script, buat versi deployment baru dan terapkan ke Web App aktif.

Login Apps Script KBLI dijalankan saat login SIMAJA. Jika URL belum dikonfigurasi saat login, pengguna perlu masuk kembali setelah konfigurasi selesai agar token sesi dibuat.

## Pengujian

Pastikan halaman dapat memuat data dan nama verifikator. Jangan gunakan data produksi untuk uji simpan tanpa memilih dan menyetujui baris uji yang aman; endpoint menolak penyimpanan ulang pada baris yang sudah berstatus `Terverifikasi - ...`.
