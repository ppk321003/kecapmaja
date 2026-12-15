# Bank Dokumen setup

The Bank Dokumen page stores files in the owner's Google Drive and metadata in
the configured `Sheet1`. The browser never receives a Drive access token or
uploads directly to Google Drive. File chunks are sent through the Supabase
Edge Function and Apps Script to a Drive resumable-upload session.

The page accepts `.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx`,
`.jpg`, `.jpeg`, and `.png` files up to 150 MiB. It organizes files as
`Bank Dokumen / Jenis / Tahun / Bulan`. SPM requires its category, SPM number
and date, amount, and SP2D number and date. Other document types keep their
original Drive filename except `Lainnya`, which uses the entered title plus
the original extension. `Surat Keputusan` and `Angka Kredit` store the entered
title as the record title while preserving the original Drive filename.

All signed-in app users can browse and download active files. Only the uploader
can edit metadata, soft-delete, or restore their records. Editing metadata
does not replace or rename the Drive file.

## 1. Prepare Apps Script

Create a standalone Apps Script project under the Google account that owns (or
has Editor access to) the satker spreadsheets and output Drive folders.
Add `scripts/apps-script-bank-dokumen/Code.gs` and copy the matching
`appsscript.json` manifest. The Drive API must be enabled for the Apps Script
project's Google Cloud project.

In **Project Settings → Script properties**, add:

| Property | Value |
| --- | --- |
| `BANK_DOKUMEN_USERS_SPREADSHEET_ID` | `1kVxQHL3TPfDKJ1ZnZ_fxJECGctc1UBjU_8E--9UK938` |
| `BANK_DOKUMEN_BRIDGE_SECRET` | A randomly generated secret with at least 32 characters |

The signed-in user's satker is read from column F of the `user` sheet. The
Apps Script looks up that satker in the master `satker_config` sheet and uses:

| Column | Header | Value |
| --- | --- | --- |
| AI | `bank_dokumen` | Spreadsheet ID for the satker's document records |
| AJ | `output_bank_dokumen` | Drive folder ID or folder URL for the satker's uploaded files |

Neither cell may be blank. The folder URL may include query parameters; the
Apps Script extracts the folder ID. Each records spreadsheet must have a
`Sheet1` tab with the headers listed below. The Apps Script account must have
Editor access to every configured spreadsheet and output folder.

Use the **exact same** bridge secret in Supabase. Never put it in React code,
commit it, or send it in chat.

Deploy the Apps Script as a **Web app**, executing as **Me**. Allow access to
**Anyone** so the Supabase server can call it; every request is still checked
against the bridge secret, and app-user operations also require a short-lived
session token. Copy the deployed `/exec` URL.

The account deploying the Web App must authorize Drive, Sheets, and external
requests. It must have Editor access to `Sheet1` and the root output folder.
Do not make the Drive folder or its files public.

## 2. Configure Supabase

Set the following Edge Function secrets, using the deployed Web App URL and the
same private bridge secret:

```powershell
supabase secrets set BANK_DOKUMEN_APPS_SCRIPT_URL="https://script.google.com/macros/s/DEPLOYMENT_ID/exec" BANK_DOKUMEN_BRIDGE_SECRET="YOUR_PRIVATE_SECRET"
supabase functions deploy bank-dokumen
```

The `bank-dokumen` function has `verify_jwt = false` because the application
uses its own username/password accounts rather than Supabase Auth. It does not
trust a username supplied by the UI: login is checked by Apps Script against
the user sheet, and subsequent requests require the server-issued session
token.

## 3. Verify

1. For the user's satker, confirm columns AI and AJ of `satker_config` contain
   the records spreadsheet ID and output folder ID or URL. Confirm row 1 in that
   spreadsheet's `Sheet1` has these exact headers:

   `ID Dokumen`, `Jenis Dokumen`, `Kategori SPM`, `Nama/Judul Dokumen`,
   `Nama File Asli`, `Nomor SPM`, `Tanggal SPM`, `Nilai SPM`, `Nomor SP2D`,
   `Tanggal SP2D`, `Drive File ID`, `Drive Folder ID`, `MIME Type`,
   `Ukuran File (bytes)`, `Diunggah Oleh`, `Waktu Upload`, `Status`.
2. Log out of the web app and sign in again to create a Bank Dokumen session.
3. Upload a small test file, verify its metadata row and
   `Jenis / Tahun / Bulan` Drive path, then test download, edit, soft-delete,
   and restore with the uploading account.
4. Sign in as a different app user and confirm active-file download works but
   edit/delete/restore controls are unavailable.

Soft-deleted files remain in Drive and continue to use Drive storage. Their
Sheet status becomes `Dihapus`; restoring changes it back to `Aktif`.
