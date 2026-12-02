import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import type { SitatanBastFormData } from './sitatan';

export const DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function decodeXmlText(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceFirstTextOccurrence(
  xml: string,
  search: string,
  replacement: string,
): { xml: string; replaced: boolean } {
  const textNodePattern = /<w:t\b[^>]*>[\s\S]*?<\/w:t>/g;
  const matches = Array.from(xml.matchAll(textNodePattern));
  const nodeTexts = matches.map((match) => {
    const text = match[0]
      .replace(/^<w:t\b[^>]*>/, '')
      .replace(/<\/w:t>$/, '');
    return decodeXmlText(text);
  });
  const fullText = nodeTexts.join('');
  const searchStart = fullText.indexOf(search);
  if (searchStart < 0) return { xml, replaced: false };

  const searchEnd = searchStart + search.length;
  let textOffset = 0;
  let replacementInserted = false;
  const updatedNodes = nodeTexts.map((text) => {
    const nodeStart = textOffset;
    const nodeEnd = nodeStart + text.length;
    textOffset = nodeEnd;
    const overlapStart = Math.max(searchStart, nodeStart);
    const overlapEnd = Math.min(searchEnd, nodeEnd);
    if (overlapStart >= overlapEnd) return text;

    const before = text.slice(0, overlapStart - nodeStart);
    const after = text.slice(overlapEnd - nodeStart);
    const insert = replacementInserted ? '' : replacement;
    replacementInserted = true;
    return `${before}${insert}${after}`;
  });

  let nodeIndex = 0;
  const updatedXml = xml.replace(textNodePattern, (node) => {
    const updatedText = updatedNodes[nodeIndex];
    nodeIndex += 1;
    if (updatedText === nodeTexts[nodeIndex - 1]) return node;
    const openingTag = node.match(/^<w:t\b[^>]*>/)?.[0] ?? '<w:t>';
    return `${openingTag}${escapeXmlText(updatedText)}</w:t>`;
  });
  return { xml: updatedXml, replaced: true };
}

function getWordXmlText(xml: string): string {
  return Array.from(xml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g))
    .map((match) => decodeXmlText(match[1]))
    .join('');
}

function makeBastRows(formData: SitatanBastFormData): Array<Record<string, string>> {
  if (formData.formType === 'Persediaan') {
    return formData.persediaan.items.map((item, index) => ({
      no: String(index + 1),
      barang: item.namaBarang,
      kode: item.kodeBarang,
      satuan: item.satuan,
      vol: item.volume,
    }));
  }
  return formData.bmn.items.map((item, index) => ({
    no: String(index + 1),
    jenis: item.jenisBarang,
    merk: item.merk,
    type: item.type,
    tahun: item.tahunPerolehan,
    nup: item.nup,
  }));
}

function expandBastTableRows(xml: string, formData: SitatanBastFormData): string {
  const rowMatches = Array.from(xml.matchAll(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g));
  const templateRow = rowMatches.find((match) => getWordXmlText(match[0]).includes('<<no>>'));
  if (!templateRow || templateRow.index === undefined) {
    throw new Error('Baris data barang tidak ditemukan pada tabel template Serah Terima.');
  }

  const values = makeBastRows(formData);
  const replacements = values.map((row) => {
    let updatedRow = templateRow[0];
    for (const [key, value] of Object.entries(row)) {
      const result = replaceFirstTextOccurrence(updatedRow, `<<${key}>>`, value);
      if (!result.replaced) {
        throw new Error(`Placeholder <<${key}>> tidak ditemukan pada baris tabel template.`);
      }
      updatedRow = result.xml;
    }
    return updatedRow;
  });

  const end = templateRow.index + templateRow[0].length;
  return `${xml.slice(0, templateRow.index)}${replacements.join('')}${xml.slice(end)}`;
}

function numberInIndonesian(value: number): string {
  const words = [
    'nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam',
    'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas',
  ];
  if (value <= 11) return words[value];
  if (value < 20) return `${numberInIndonesian(value - 10)} belas`;
  if (value < 100) {
    const tens = Math.floor(value / 10);
    const remainder = value % 10;
    return `${numberInIndonesian(tens)} puluh${remainder ? ` ${numberInIndonesian(remainder)}` : ''}`;
  }
  if (value < 200) {
    const remainder = value - 100;
    return `seratus${remainder ? ` ${numberInIndonesian(remainder)}` : ''}`;
  }
  if (value < 1000) {
    const hundreds = Math.floor(value / 100);
    const remainder = value % 100;
    return `${numberInIndonesian(hundreds)} ratus${remainder ? ` ${numberInIndonesian(remainder)}` : ''}`;
  }
  if (value < 2000) {
    const remainder = value - 1000;
    return `seribu${remainder ? ` ${numberInIndonesian(remainder)}` : ''}`;
  }
  if (value < 10000) {
    const thousands = Math.floor(value / 1000);
    const remainder = value % 1000;
    return `${numberInIndonesian(thousands)} ribu${remainder ? ` ${numberInIndonesian(remainder)}` : ''}`;
  }
  throw new Error('Tahun surat di luar rentang yang didukung oleh template.');
}

function parseSitatanDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error('Tanggal Serah Terima tidak valid.');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new Error('Tanggal Serah Terima tidak valid.');
  }
  return date;
}

export function getSitatanBastDatePlaceholders(value: string): {
  hari: string;
  'tanggal huruf': string;
  tanggal: string;
} {
  const date = parseSitatanDate(value);
  const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'Asia/Jakarta' }).format(date);
  const day = Number(new Intl.DateTimeFormat('id-ID', { day: 'numeric', timeZone: 'Asia/Jakarta' }).format(date));
  const month = new Intl.DateTimeFormat('id-ID', { month: 'long', timeZone: 'Asia/Jakarta' }).format(date).toLowerCase();
  const year = Number(new Intl.DateTimeFormat('id-ID', { year: 'numeric', timeZone: 'Asia/Jakarta' }).format(date));
  const wordDate = `${numberInIndonesian(day)} bulan ${month} tahun ${numberInIndonesian(year)}`;

  return {
    hari: weekday.charAt(0).toLocaleUpperCase('id') + weekday.slice(1),
    'tanggal huruf': wordDate,
    tanggal: new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(date),
  };
}

export function expandSitatanBastTableXml(
  xml: string,
  formData: SitatanBastFormData,
): string {
  return expandBastTableRows(xml, formData);
}

export async function renderSitatanDocxTemplate(
  template: Blob,
  placeholders: Record<string, string>,
  bast?: { formData: SitatanBastFormData },
): Promise<Blob> {
  const zip = new PizZip(await template.arrayBuffer());
  if (bast) {
    const documentFile = zip.file('word/document.xml');
    if (!documentFile) throw new Error('Berkas isi template Word tidak ditemukan.');
    zip.file('word/document.xml', expandSitatanBastTableXml(documentFile.asText(), bast.formData));
  }
  const document = new Docxtemplater(zip, {
    delimiters: { start: '<<', end: '>>' },
    linebreaks: true,
    paragraphLoop: true,
  });

  document.render(placeholders);

  return document.getZip().generate({
    type: 'blob',
    mimeType: DOCX_MIME_TYPE,
  });
}
