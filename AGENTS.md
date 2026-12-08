SPK-BAST soft-delete and audit history belong in Sheet1 column Z so column T remains workflow status and column B retains function ownership.
BAPP/BAST/BAP Google Docs are created by a Google Apps Script Web App running as the owner's account, because the service account has no personal Drive storage quota.
Shared helpers for e-document editing keep the source sheet row number with loaded records and update that same row, so edits never append duplicates.
PWA installability stays manifest-only unless offline use is requested, avoiding unnecessary service-worker caching and preview issues.