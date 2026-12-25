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

Autentikasi endpoint dibatasi lima percobaan gagal per username dalam 15 menit. Apps Script membatasi data PJ ke kecamatan sesuai role di sheet `user`; PPK dan Administrator Satker 3210 dapat melihat dan mengubah seluruh data. Role lain Satker 3210 dapat melihat seluruh data, tetapi tidak dapat mengubah status atau posisi mitra. Perubahan status hanya menulis kolom AW:AY pada nomor baris sumber yang dikirim saat data dimuat.

## Tab Undangan

Tab `Undangan` membaca tabel pada sheet `Undangan` berdasarkan nama header, sehingga urutan kolom dapat berubah. Header `Kecamatan` wajib tersedia. Tabel menampilkan No, ID Undangan, Nama Lengkap, Kecamatan, Formasi Posisi, Status Undangan, Batas Respon, dan Waktu Keputusan; tersedia filter kecamatan dan status. Nilai kecamatan kosong ditampilkan sebagai `-` pada filter dan monitoring. Email tetap dibaca untuk otorisasi PJ Kecamatan, tetapi tidak ditampilkan. Waktu pembaruan ditampilkan dari nilai di sebelah label `Waktu Ekspor` pada ringkasan sheet. Untuk PJ Kecamatan, email kandidat dicocokkan dengan `GABUNG-2026`; nama digunakan untuk membedakan jika email muncul di beberapa kecamatan. Undangan hanya ditampilkan jika kecamatan hasil pencocokan termasuk wilayah yang diizinkan atau belum dapat dipastikan dan dinormalisasi sebagai `-`. PPK, Administrator, dan role lain yang berwenang membaca Satker 3210 dapat melihat seluruh daftar; role lain tidak dapat mengubah data penawaran.

Tab `Monitoring Undangan` merangkum total undangan per kecamatan, jumlah untuk setiap status `DIBATALKAN SATKER`, `DITERIMA (LOLOS)`, `DITOLAK KANDIDAT`, dan `MENUNGGU RESPON`, serta progres dalam persentase dan progress bar. Progres dihitung dari `(DIBATALKAN SATKER + DITERIMA (LOLOS)) / Total Undangan`. Kolom tabel dapat diurutkan; urutan awal berdasarkan progres tertinggi. Data mengikuti batas kecamatan yang sama dengan tab `Undangan`; PPK dan Administrator Satker 3210 dapat melihat seluruh daftar.

Setelah mengubah Apps Script untuk menambahkan pembacaan sheet Undangan, buat versi deployment baru dan terapkan pada Web App aktif agar tab menerima data.

## Filter eligible

Sheet `GABUNG-2026` berfungsi sebagai sumber detail data. Tab Penawaran Mitra 2027 menampilkan seluruh baris dan memberi label `Eligible` atau `Tidak Eligible`, sehingga PJ dapat meninjau serta mengoreksi status penawaran lama.

- Kecocokan utama memakai email (kolom V di `GABUNG-2026` dan kolom J di `Eligible`), setelah spasi tepi dihapus dan huruf diseragamkan.
- Jika email tidak cocok, fallback memakai nama lengkap, kecamatan, dan desa.
- Kode administrasi di depan nama desa, misalnya `(013)`, diabaikan saat fallback lokasi.
- Baris Eligible yang belum cocok dengan data GABUNG-2026 ditampilkan terpisah sebagai `Perlu cek manual`, beserta nama, lokasi, dan nomor baris Eligible; baris tersebut tidak otomatis dianggap eligible.
- Proses validasi dilakukan di Apps Script pada saat menyimpan status `Ditawarkan`, sehingga daftar Eligible tetap menjadi allowlist meskipun browser dipanggil langsung.
