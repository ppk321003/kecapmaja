# Sitatan

Sitatan is the outgoing-letter registry under **Umum**. It is separate from the physical mail and disposition log at `/surat-disposisi`.

## Data source

- Spreadsheet: `31 - SURAT KELUAR`
- Letter rows: `DARI_WEB!A:AN`
- Archive hierarchy: `master_arsip!A:F`
- The archive `prefix` column carries OneGate's hierarchy indentation and is displayed before each classification code.
- Sitatan writes use Google Sheets `RAW` input so archive subcodes such as `001` retain leading zeros.
- Cancellation history: `status_naskah`, `alasan_pembatalan`, `dibatalkan_oleh`, and `dibatalkan_pada` in columns AB:AE.

The spreadsheet must be restricted to authorized users. The Google service account used by the `google-sheets` Supabase Edge Function also needs edit access. Do not put its credentials in frontend configuration.

When no signed Sitatan session is available and the spreadsheet is still public, the page reads it directly in read-only mode so archive choices remain visible. Saving, editing, and cancellation require the deployed Edge Function and a fresh login. Once the spreadsheet is private, reads also require the signed session.

## Numbering

Surat Perintah/Surat Tugas uses its own annual sequence. Surat Keputusan and Laporan keep independent per-type sequences. Surat Dinas, Nota Dinas/Memorandum, both Undangan types, Surat Keterangan, Surat Pengantar, Formulir Permintaan, and Serah Terima BMN / Persediaan share one annual sequence, regardless of archive classification. The selected archive classification remains part of the displayed number for archive-classified types. Before a number is appended to the Sheet, the backend reserves it under a database transaction lock, so concurrent users in the same series receive different serials. New reservations are kept in `sitatan_number_series_reservations`; older reservations remain in `sitatan_number_reservations`. Cancelled serials remain in the Sheet and are never reused. If a save fails after a reservation, that serial remains consumed.

| Jenis surat | Number format |
| --- | --- |
| Surat Keputusan | `{serial}` |
| Surat Perintah/Surat Tugas | `{B-, T-, or R-}{serial padded to 3 digits}/3210/{kode}.{subkode}/{year}` |
| Surat Dinas | `{B-, T-, or R-}{serial padded to 3 digits}/3210/{kode}.{subkode}/{year}` |
| Nota Dinas/Memorandum | `Nomor{serial}/3210/{kode}.{subkode}/{year}` |
| Surat Undangan Intern | `{B-, T-, or R-}{serial padded to 3 digits}/3210/{kode}.{subkode}/{year}` |
| Surat Undangan Ekstern | `{B-, T-, or R-}{serial padded to 3 digits}/3210/{kode}.{subkode}/{year}` |
| Surat Keterangan | `{serial padded to 3 digits}/3210/{kode}.{subkode}/{year}` |
| Surat Pengantar | `{serial padded to 3 digits}/3210/{kode}.{subkode}/{year}` |
| Laporan | `{serial padded to 3 digits}` |
| Formulir Permintaan | `B-{serial padded to 3 digits}/3210/{kode}.{subkode}/{year}` |
| Serah Terima BMN / Persediaan | `{serial padded to 3 digits}/3210/{kode}.{subkode}/{year}` |

## Surat Sisip dates

The Surat Sisip option is available for all eleven letter types. When enabled, the letter date can be selected from January 1 of the current numbering year through today; otherwise, a new letter uses today's date. Editing a non-insert letter preserves its saved date. Number reservations continue to use the current year.

## Surat Keputusan generator

Surat Keputusan keeps its official number and registry status in `DARI_WEB`; no new `DARI_WEB` columns are added. Its detailed form data is written to the configured `SuratKeputusan` generator tab so the existing Apps Script can create the document. Activity/budget/price/unit details appear first. An activity already selected in another row is excluded from that row's master choices, and duplicate activity names cannot be saved. Tentang is generated from the activity names (joined with `dan` for two names and a comma before `dan` for three or more), with the standalone word `Honor` removed, and updates when activity names change. Menimbang Kesatu and Kedua are required; both are generated from Tentang, remain editable, and preserve manual edits when the source text changes. Existing records without Menimbang Kedua are initialized with the generated clause when opened. Menimbang Ketiga and Keempat are optional and added on demand; removing either closes the gap by shifting later clauses up. Activity choices show only the activity name, and Memutuskan Kesatu is generated and saved in uppercase. Tanggal SK must be earlier than Tanggal Mulai. At least one person must be selected across Organik and Mitra Statistik, and Pembuat Daftar must be selected separately. It does not calculate honor per person.

The generator row maps the three-digit SiTaTaN number to `no_sk` (column C) as text, keeps the generator ID in B, and stores the SiTaTaN record ID in R (`id_sitatan`). Activity rows are separated with `;`, while Organik and Mitra Statistik names are separated with ` | `. P is left blank for the script to process; the script sets P to `Generated` and writes the document URL to Q (`Link`). The list shows a link to the generated document in the action column when available. The action-column download icon for Surat Keputusan exports a `.docx` directly from the Google Docs URL in Q and is disabled until that URL is available. The app only adds the R header when R1 and the rest of column R are empty. Editing a linked SK clears P and Q so the generator can process the updated details again; the script creates a new Drive copy and does not delete the previous one.

## Template downloads

- The action column offers a `.docx` download for each type with a configured Google Docs template. Formulir Permintaan displays **Gunakan BOS** instead.
- Downloads use the saved row's number and date, plus its available body, destination, date range, subject, recipient, and nature fields. Every occurrence of a supported placeholder is replaced; the source Google Doc is not modified.
- Serah Terima BMN / Persediaan stores the selected form and item rows in `DARI_WEB!AM:AN`. Its Persediaan and BMN templates use the saved party details and date; each entered item becomes one row in the output table. The Daftar Surat Keluar subject identifies BMN or Persediaan, then joins all item names/types with commas and `dan`, without including item codes.
- Serah Terima placeholders include `<<hari>>`, `<<tanggal huruf>>`, and the applicable party fields (`<<pihak1>>`, `<<jabatan1>>`, `<<nip1>>`, `<<pihak2>>`, `<<jabatan2>>`, `<<nip2>>`). Item table placeholders are expanded from the saved list. Other template placeholders are `<<Nomor>>`, `<<Tanggal>>`, `<<isi_surat>>`, `<<tempat_tujuan>>`, `<<tanggal_mulai>>`, `<<tanggal_selesai>>`, `<<perihal>>`, `<<kepada>>`, and `<<sifat>>`.
- The configured Google Docs template files must be shared with the Google service account used by the Edge Function. The function exports them through the authenticated Google Drive API; public link access is not required.

## Supabase function

Apply the database migration and deploy the updated `google-sheets` Edge Function before using Sitatan. The function issues a short-lived signed session for logged-in users belonging to Satker 3210, requires that session for reads and writes to the Sitatan spreadsheet, and reserves numbers atomically by annual series:

```powershell
supabase db push
supabase functions deploy google-sheets
```

After deployment, users should sign out and back in once to receive a Sitatan session. The session signing key is read from the Supabase Edge Function environment; it is never sent to the browser.

## Pulsa read access

The Manajemen Pulsa page reads `Sheet1!A:M` through the signed Sitatan Apps Script session. The `pulsa` module is read-only and allows only the spreadsheet ID configured for the current user's Satker in `satker_config!AB` (`pulsa_id`). Adding, editing, deleting, and approving pulsa continue through their existing Supabase Edge Function operations.

After updating `scripts/apps-script-sitatan/Code.gs`, deploy a new version to the existing Sitatan Apps Script Web App. Keep the spreadsheet private; the browser does not use public Google Sheets access for pulsa data.
The Web App URL remains configured through `VITE_SITATAN_APPS_SCRIPT_URL`. Users should sign out and back in after deployment if their saved session does not include a valid Sitatan token.
