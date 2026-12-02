/**
 * Creates a Google Docs copy of the generated BAPP/BAST/BAP DOCX.
 *
 * Setup before deploying this script as a Web App:
 * 1. Enable the Advanced Google service "Drive API" (v3) in Apps Script.
 * 2. Add Script Property BAPP_BAST_BAP_GAS_TOKEN with the shared token configured
 *    in the Lovable Edge Function secret of the same name.
 * 3. Deploy as a Web App, execute as the deploying account, and allow access to
 *    anyone. The shared token protects the endpoint from unauthorized requests.
 */
const BAPP_BAST_BAP_OUTPUT_FOLDER_ID = '1AizjRWCIM7wLRUmDuWQEH3fCL4UHwwq3';
const BAPP_BAST_BAP_DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const BAPP_BAST_BAP_GOOGLE_DOC_MIME_TYPE = 'application/vnd.google-apps.document';
const BAPP_BAST_BAP_MAX_DOCX_BYTES = 2_000_000;

function doPost(event) {
  try {
    const body = event && event.postData && event.postData.contents
      ? JSON.parse(event.postData.contents)
      : null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return bappBastBapJson_({ error: 'Permintaan pembuatan dokumen tidak valid.' });
    }

    const expectedToken = PropertiesService.getScriptProperties().getProperty('BAPP_BAST_BAP_GAS_TOKEN');
    if (!expectedToken || typeof body.token !== 'string' || body.token !== expectedToken) {
      return bappBastBapJson_({ error: 'Akses tidak sah ke layanan pembuatan Google Doc.' });
    }

    if (
      typeof body.fileName !== 'string'
      || !body.fileName.trim()
      || typeof body.docxBase64 !== 'string'
      || !body.docxBase64
      || body.docxBase64.length > 3_000_000
      || body.docxBase64.length % 4 !== 0
      || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.docxBase64)
    ) {
      return bappBastBapJson_({ error: 'Data file DOCX tidak valid.' });
    }

    const docxBytes = Utilities.base64Decode(body.docxBase64);
    if (!docxBytes.length || docxBytes.length > BAPP_BAST_BAP_MAX_DOCX_BYTES) {
      return bappBastBapJson_({ error: 'Ukuran file DOCX melewati batas unggahan.' });
    }

    const docName = body.fileName.trim().replace(/\.docx$/i, '').slice(0, 180);
    const docxBlob = Utilities.newBlob(docxBytes, BAPP_BAST_BAP_DOCX_MIME_TYPE, `${docName}.docx`);
    const createdFile = Drive.Files.create(
      {
        name: docName,
        mimeType: BAPP_BAST_BAP_GOOGLE_DOC_MIME_TYPE,
        parents: [BAPP_BAST_BAP_OUTPUT_FOLDER_ID],
      },
      docxBlob,
      {
        supportsAllDrives: true,
        fields: 'id,name,mimeType,webViewLink',
      },
    );

    if (!createdFile || !createdFile.id) {
      return bappBastBapJson_({ error: 'Google Drive tidak mengembalikan ID dokumen hasil.' });
    }

    return bappBastBapJson_({
      id: createdFile.id,
      name: createdFile.name || docName,
      webViewLink: createdFile.webViewLink || `https://docs.google.com/document/d/${createdFile.id}/edit`,
    });
  } catch (error) {
    console.error('[BAPP/BAST/BAP] Google Doc creation failed:', error);
    return bappBastBapJson_({
      error: error && error.message ? String(error.message) : 'Google Doc tidak dapat dibuat.',
    });
  }
}

function bappBastBapJson_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}