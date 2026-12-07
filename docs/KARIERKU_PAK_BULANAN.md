# KarierKu PAK Bulanan

PAK bulanan uses an existing semester/tahunan row as its source. Semester AK is divided by 6 and annual AK by 12. AK Sebelumnya includes the prorated months before the selected month within that source period; cumulative AK and the related assessment fields are recalculated. Predikat, Nilai SKP, and the current month's AK can be edited. The source row is not changed.

Monthly snapshots are stored separately in the `pak_bulanan` tab of the PAK spreadsheet, one row per employee and month. The tab is created on first authorized access. Direct access to this tab through the generic Google Sheets operation is blocked; use the KarierKu monthly PAK operation, which validates the signed session and employee's Satker.

## Google Apps Script setup

1. Update the Apps Script project with `APPS_SCRIPT_KARIERKU_GENERATE_SELECTED.gs`.
2. Run `authorizeKarierKuPakDriveAccess` once from the Apps Script editor while signed in as the owner, and approve the Google Drive and Docs permissions.
3. In Apps Script project settings, add a Script Property named `KARIERKU_PAK_GAS_TOKEN` with a strong random value. Do not commit the value.
4. Deploy a new version as a Web App, executing as the owner's account. Allow the Web App to be called by anyone; the handler validates the shared token supplied only by the Edge Function.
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
