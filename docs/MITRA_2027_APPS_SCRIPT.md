# Mitra 2027 melalui Apps Script

Mitra 2027 menggunakan Apps Script Web App untuk membaca dan memperbarui Google Sheet tanpa Edge Function Supabase. Sheet tetap privat; jangan aktifkan "Publish to web". Pengguna tetap masuk seperti biasa menggunakan username/password SIMAJA; tidak ada login Google tambahan.

## Prasyarat

- Script dijalankan oleh pemilik yang mempunyai akses ke spreadsheet Mitra 2027 dan spreadsheet pengguna.
- Apps Script memeriksa username/password pada sheet `user`, lalu memberi token sesi bertanda tangan yang berlaku 24 jam. Setiap baca/simpan memvalidasi token dan mengambil role serta Satker terbaru dari sheet; role yang dikirim browser tidak dipercaya.
- Kolom H email tidak digunakan untuk autentikasi pada pola ini. Email bukan bukti login; jangan mengandalkannya untuk membatasi akses.

## Deploy Web App

1. Buat project Google Apps Script baru dan tambahkan isi `Code.gs`, `Bridge.html`, dan `appsscript.json` dari folder `scripts/apps-script-mitra-2027`.
2. Deploy sebagai **Web app**, dijalankan sebagai pemilik deployment, dengan akses **Anyone**. Ini diperlukan karena tidak ada Google Workspace untuk pembatasan domain. Endpoint dapat dibuka publik, tetapi operasi tidak dapat membaca atau mengubah Sheet tanpa kredensial SIMAJA yang valid dan token sesi.
3. Setujui izin akses spreadsheet sebagai pemilik dan salin URL deployment yang berakhiran `/exec`.
4. Tambahkan environment variable Vercel `VITE_MITRA_2027_APPS_SCRIPT_URL` dengan URL tersebut, lalu redeploy aplikasi.
5. Untuk pengujian lokal, Apps Script mengizinkan origin `http://localhost:8080`; deployment preview Vercel perlu ditambahkan ke allowlist di `Bridge.html` bila akan digunakan.
6. Setelah mengubah `Code.gs` atau `Bridge.html`, buat versi deployment baru dan terapkan ke deployment Web App aktif. Menyimpan project saja tidak memperbarui versi yang sedang berjalan.

Autentikasi endpoint dibatasi lima percobaan gagal per username dalam 15 menit. Apps Script membatasi data PJ ke kecamatan sesuai role di sheet `user`; PPK Satker 3210 dapat melihat seluruh data. Perubahan status hanya menulis kolom AW:AY pada nomor baris sumber yang dikirim saat data dimuat.
