# KarierKu PAK Bulanan

AK periode dihitung dari estimasi bulanan berdasarkan koefisien jabatan, pangkat/golongan, dan predikat kinerja. Nilai antara memakai presisi penuh dan pembulatan 3 desimal hanya dilakukan pada hasil akhir agar konsisten dengan perhitungan AK KarierKu. Nilai SKP tidak diperlukan atau dipakai dalam perhitungan baru.

Untuk sumber konversi, data Tahunan atau Semester 1 menyediakan AK Sebelumnya sebagai saldo pembuka tahun. Jika snapshot Master pada kolom M berada di tahun yang sama, bulan akrual pertama dari snapshot tersebut menjadi awal periode untuk perhitungan UI, penyimpanan, dan dokumen, termasuk ketika sumber yang dipilih adalah Tahunan atau Semester. Bulan snapshot dihitung jika tanggalnya tanggal 1 atau 2; selain itu penghitungan dimulai bulan berikutnya. Sumber Semester 2 menggunakan AK Sebelumnya dari data Semester 1 pada tahun yang sama; jika data Semester 1 atau saldo pembukanya tidak tersedia, penyimpanan ditolak dengan pesan yang jelas. Data sumber hanya dibaca dan tidak diubah.

Jika tidak ada baris konversi yang mencakup bulan yang dipilih, data `MASTER.ORGANIK` dapat menjadi sumber saldo. Kolom M (`TglPenghitunganAkTerakhir`) adalah tanggal snapshot dan kolom N (`akKumulatif`) adalah AK snapshot. Untuk tahun pertama, AK periode dihitung dari bulan akrual pertama sampai bulan pilihan; bulan yang sudah tercakup oleh snapshot tidak dapat dipilih. Untuk tahun berikutnya, periode direset ke Januari dan AK Sebelumnya memakai total akhir tahun sebelumnya. Saat membuat dokumen pada tahun berikutnya, sistem otomatis membuat dokumen akhir tahun yang belum ada secara berurutan, misalnya `Oktober 2025 - Desember 2025`, lalu membuat dokumen pilihan dengan periode `Januari 2026 - November 2026`. Backfill akhir tahun tetap memakai snapshot Master yang sama meskipun data konversi tersedia pada tahun backfill; validasi tetap menolak Master jika data konversi mencakup bulan pilihan pengguna. Snapshot dan sumber dicatat di riwayat bulanan untuk audit.

Pengguna memilih predikat kinerja; AK periode dan total kumulatif dihitung otomatis dan tidak dapat diedit. Kolom Nilai SKP tidak lagi ditampilkan atau diminta. Kolom `Nilai_SKP` lama tetap dipertahankan pada header riwayat agar rekaman terdahulu tetap kompatibel, tetapi rekaman baru mengosongkannya.

Saat menyimpan PAK bulanan, `Tanggal Lahir` dan `Jenis Kelamin` otomatis diturunkan dari NIP 18 digit; spasi pemisah pada tampilan NIP diabaikan. Delapan digit pertama harus berupa tanggal kalender yang valid, dan digit ke-15 `1` berarti `Laki-laki` sedangkan `2` berarti `Perempuan`. Jika NIP tidak valid untuk derivasi, nilai identitas dari sumber tetap digunakan. Apps Script juga menerapkan derivasi yang sama saat membuat dokumen, termasuk untuk draft lama.

`TMT Jabatan` pada PAK bulanan selalu dibaca dari `MASTER.ORGANIK` kolom Q (`tmtJabatan`), termasuk saat sumber AK yang dipilih adalah konversi. Tanggal dari Master dinormalisasi ke format ISO sebelum disimpan agar format tanggal lokal tidak menghasilkan nilai kosong di dokumen.

`TMT Pangkat` pada PAK bulanan selalu dibaca dari `MASTER.ORGANIK` kolom R (`tmtPangkat`), termasuk saat sumber AK yang dipilih adalah konversi. Tanggal dari Master dinormalisasi ke format ISO sebelum disimpan agar format tanggal lokal tidak menghasilkan nilai kosong di dokumen.

Periode berstatus `Generated` dapat dibuat ulang. Saat proses ulang dimulai, tautan dokumen lama tetap disimpan; setelah dokumen baru berhasil dibuat, riwayat mengganti tautan dengan URL dokumen terbaru. Dokumen akhir tahun yang telah berstatus `Generated` tidak dibuat ulang saat sistem melengkapi tahun-tahun yang terlewat. Edge Function mengirim revisi pembuatan unik ke Apps Script agar permintaan ulang menghasilkan file baru, sedangkan retry pada revisi yang sama tetap idempoten.

Dropdown Bulan PAK hanya menampilkan bulan yang sudah selesai. Bulan berjalan dan bulan mendatang tidak dapat dipilih; jika belum ada bulan selesai pada tahun berjalan, pilih tahun sebelumnya.

Dokumen menampilkan `Periode` dari Januari sampai bulan PAK terpilih pada setiap tahun setelah tahun akrual pertama, misalnya `Januari 2026 - November 2026`. Untuk tahun akrual pertama, periode dimulai dari bulan akrual pertama, misalnya `Oktober 2025 - Desember 2025`. Jika ada tahun sebelumnya yang belum memiliki dokumen akhir tahun, dokumen tersebut dibuat otomatis sebelum dokumen untuk tahun pilihan.

Monthly snapshots are stored separately in the `pak_bulanan` tab of the PAK spreadsheet, one row per employee and month. The tab is created on first authorized access. The `Source_Type` and `Master_Snapshot_Date` audit columns are added automatically when the existing history header is first checked after deployment. Direct access to this tab through the generic Google Sheets operation is blocked; use the KarierKu monthly PAK operation, which validates the signed session and employee's Satker.

## Google Apps Script setup

1. Update the Apps Script project with `APPS_SCRIPT_KARIERKU_GENERATE_SELECTED.gs`.
2. Run `authorizeKarierKuPakDriveAccess` once from the Apps Script editor while signed in as the owner, and approve the Google Drive and Docs permissions.
3. In Apps Script project settings, add a Script Property named `KARIERKU_PAK_GAS_TOKEN` with a strong random value. Do not commit the value.
4. Deploy a new version as a Web App, executing as the owner's account. Deploy a new version whenever the script changes; the handler validates the shared token supplied only by the Edge Function.
5. Configure the Supabase secrets:

   ```powershell
   supabase secrets set KARIERKU_PAK_APPS_SCRIPT_URL="https://script.google.com/macros/s/<deployment-id>/exec" KARIERKU_PAK_GAS_TOKEN="<same-random-value>" --project-ref yudlciokearepqzvgzxx
   ```

6. Deploy the updated Edge Function:

   ```powershell
   supabase functions deploy google-sheets --project-ref yudlciokearepqzvgzxx
   ```

The Google service account must have access to the PAK spreadsheet, master Satker configuration, and each Satker's `MASTER.ORGANIK` spreadsheet. The Apps Script owner must have access to the configured PAK template and output Drive folder.

Users must sign out and sign in again after deployment so the app issues a KarierKu session token for the monthly workflow.
