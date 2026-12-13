# Administrasi Meeting

- [x] Inspect and identify existing Google Sheets access: existing service-account secrets and google-sheets function; meeting spreadsheet read and metadata returned 200. No new Google connector required under the revised request.
- [ ] Implement meeting account authorization through Supabase and reuse existing server-side Google credentials; meeting data stays in Sheets. Verify write permission during acknowledged CRUD testing (not yet tested).
- [ ] Implement meeting identity, people Excel import and activity roles, unlimited classes, Fullboard accommodation and room assignment.
- [ ] Implement non-destructive Sheets initialization and acknowledged CRUD with stable IDs.
- [ ] Implement shared-source previews and all selected Excel/PDF documents.
- [ ] Verify real Google read/write/update/delete, package rules, rooms, classes, imports and exports; document setup and results.

# SPK-BAST Audit Trail

- [x] Preserve function ownership in column B, record add/edit/delete audit in column Z, soft-delete rows, and exclude deleted rows from SPK views and reports.
- [ ] Publish the updated SPK-BAST Google Apps Script sources; deployment to the user's Google Apps Script is outside this preview workspace.

# BAPP/BAST/BAP Google Docs

- [x] Confirm DOCX download remains separate and the form only saves its spreadsheet record.
- [x] Route Google Doc creation from the Download page through a token-protected Google Apps Script Web App and keep saving the resulting link in column AK.
- [x] Add the Apps Script source for creating the converted Google Doc in the specified output folder.
- [ ] User confirmed there is no published Web App URL yet. After the user copies and publishes the provided Apps Script as their account, configure that URL and a shared token in Edge Function secrets, and save the same token as an Apps Script Script Property.
- [ ] Verify a real Google Doc appears in the output folder, opens from Download, and its link is saved in column AK; blocked on the user's Web App deployment and secret setup.

# Download Dokumen Edit Flow

- [ ] Read Daftar Hadir, KAK, Kuitansi Perjalanan Dinas, and Kuitansi Transport Lokal directly from their input sheets; Dokumen Pengadaan now records creator metadata on its input sheet.
- [ ] Add edit actions that reopen each matching form with existing data and update the same sheet row rather than appending a duplicate.
- [ ] Verify the four sheet mappings, edit hydration, row updates, and application build.