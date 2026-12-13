import { format, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';
import { SITATAN_BAST_TYPE } from '@/lib/sitatan';
import type { SitatanRecord } from '@/lib/sitatan';
import { getSitatanBastDatePlaceholders, renderSitatanDocxTemplate } from '@/lib/sitatan-template';

function displayDate(value: string): string {
  if (!value) return '—';
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? value : format(parsed, 'd MMMM yyyy', { locale: id });
}

export async function downloadSitatanTemplate(
  record: SitatanRecord,
  spreadsheetId: string,
  sessionToken: string,
): Promise<void> {
  if (!sessionToken) throw new Error('Sesi Sitatan tidak tersedia.');
  if (!record.number || !record.date) throw new Error('Nomor dan tanggal surat harus tersedia untuk mengisi template.');

  const { data, error } = await supabase.functions.invoke<Blob>('google-sheets', {
    body: {
      operation: 'sitatan-download-template',
      spreadsheetId,
      sessionToken,
      module: 'sitatan',
      rowIndex: record.rowIndex,
      letterId: record.id,
      letterType: record.type,
    },
  });
  if (error) throw error;
  if (!(data instanceof Blob) || data.size === 0) {
    throw new Error('Template Word yang diterima kosong atau formatnya tidak sesuai.');
  }

  const placeholders: Record<string, string> = {
    Nomor: record.number,
    Tanggal: displayDate(record.date),
    isi_surat: record.body,
    tempat_tujuan: record.destination,
    tanggal_mulai: record.startDate ? displayDate(record.startDate) : '',
    tanggal_selesai: record.endDate ? displayDate(record.endDate) : '',
    perihal: record.subject,
    kepada: record.recipient,
    sifat: record.nature,
  };
  let bast: { formData: NonNullable<SitatanRecord['bastFormData']> } | undefined;
  if (record.type === SITATAN_BAST_TYPE) {
    if (!record.bastFormData) {
      throw new Error('Data formulir Serah Terima belum tersedia pada spreadsheet.');
    }
    const bastDate = getSitatanBastDatePlaceholders(record.date);
    Object.assign(placeholders, {
      hari: bastDate.hari,
      'tanggal huruf': bastDate['tanggal huruf'],
      tanggal: bastDate.tanggal,
    });
    if (record.bastFormData.formType === 'Persediaan') {
      Object.assign(placeholders, {
        pihak1: record.bastFormData.persediaan.pihak1Nama,
        jabatan1: record.bastFormData.persediaan.pihak1Jabatan,
        nip1: record.bastFormData.persediaan.pihak1Nip,
        pihak2: record.bastFormData.persediaan.pihak2Nama,
        jabatan2: record.bastFormData.persediaan.pihak2Jabatan,
        nip2: record.bastFormData.persediaan.pihak2Nip,
      });
    } else {
      Object.assign(placeholders, {
        pihak2: record.bastFormData.bmn.pihak2Nama,
        nip2: record.bastFormData.bmn.pihak2Nip,
        jabatan2: record.bastFormData.bmn.pihak2Jabatan,
      });
    }
    bast = { formData: record.bastFormData };
  }

  const documentBlob = await renderSitatanDocxTemplate(data, placeholders, bast);
  const downloadUrl = URL.createObjectURL(documentBlob);
  const link = document.createElement('a');
  const fileName = `${record.type}_${record.number}`.replace(/[<>:"/\\|?*]/g, '-');
  link.href = downloadUrl;
  link.download = `${fileName}.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}
