# Sitatan Apps Script deployment

The Sitatan page uses this owner-run Apps Script Web App for authentication,
spreadsheet access, number reservations, and Word template downloads. It does
not send Sitatan requests through the Supabase `google-sheets` Edge Function.

1. Create a standalone Apps Script project under the Google account that owns
   or can access the configured Sitatan sheets and template documents.
2. Add `Code.gs` and `Bridge.html` from this folder to the project.
3. Deploy as a Web App with **Execute as me** and access available to users of
   the application. Authorize the requested Sheets and Drive access.
4. Configure `VITE_SITATAN_APPS_SCRIPT_URL` with the deployed URL ending in
   `/exec` in local `.env.development.local` and Vercel Production.
5. Redeploy the application and have users sign out and sign in again so their
   session token is issued by the Apps Script Web App.

The script validates every session against the user and Satker sheets, limits
each session to that Satker's configured Sitatan and SK sheets, and allows
read-only access to the shared SK master sheet. Template files and spreadsheets
must be accessible to the Google account that deploys the Web App.

The 2026 number-reservation high-water marks are carried forward from the
existing reservation tables: general 25, Laporan 2, Surat Keputusan 42, and
Surat Perintah/Surat Tugas 5 for Satker 3210. New reservations are persisted
in Apps Script properties and are never reused after a save failure.
