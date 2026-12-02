import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import {
  BappBastBapFormData,
  formatRupiah,
} from './bapp-bast-bap';

const DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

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

function getWordXmlText(xml: string): string {
  return Array.from(xml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g))
    .map((match) => decodeXmlText(match[1]))
    .join('');
}

function replaceFirstTextOccurrence(
  xml: string,
  search: string,
  replacement: string,
): { xml: string; replaced: boolean } {
  const textNodePattern = /<w:t\b[^>]*>[\s\S]*?<\/w:t>/g;
  const matches = Array.from(xml.matchAll(textNodePattern));
  const nodeTexts = matches.map((match) =>
    decodeXmlText(match[0].replace(/^<w:t\b[^>]*>/, '').replace(/<\/w:t>$/, '')),
  );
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

function replaceAllTextOccurrences(xml: string, search: string, replacement: string): string {
  if (!search) return xml;

  let updated = xml;
  let replacementMarker: string | null = null;
  let safeReplacement = replacement;
  if (replacement.includes(search)) {
    replacementMarker = '__DOCX_REPLACEMENT_MARKER__';
    while (updated.includes(replacementMarker) || replacement.includes(replacementMarker)) {
      replacementMarker += '_';
    }
    safeReplacement = replacement.split(search).join(replacementMarker);
  }

  while (true) {
    const result = replaceFirstTextOccurrence(updated, search, safeReplacement);
    if (!result.replaced) break;
    updated = result.xml;
  }

  if (replacementMarker) {
    while (true) {
      const result = replaceFirstTextOccurrence(updated, replacementMarker, search);
      if (!result.replaced) break;
      updated = result.xml;
    }
  }
  return updated;
}

function replaceOptionalPlaceholder(xml: string, key: string, value: string): string {
  return replaceAllTextOccurrences(xml, `<<${key}>>`, value);
}

function expandItemRows(xml: string, formData: BappBastBapFormData): string {
  let expandedTableCount = 0;
  const expandedXml = xml.replace(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g, (templateRow) => {
    if (!getWordXmlText(templateRow).includes('<<barang>>')) return templateRow;
    expandedTableCount += 1;
    return formData.items.map((item, index) => {
      let row = templateRow;
      const itemValues: Record<string, string> = {
        no: String(index + 1),
        barang: item.name.trim(),
        spesifikasi: item.specification.trim(),
        jumlah: String(item.quantity),
        'jml-barang': String(item.quantity),
        satuan: item.unit.trim(),
        harga: formatRupiah(item.unitPrice),
        'harga-item': formatRupiah(item.unitPrice),
        'total-item': formatRupiah(item.quantity * item.unitPrice),
        'total-barang': formatRupiah(item.quantity * item.unitPrice),
      };
      for (const [key, value] of Object.entries(itemValues)) {
        row = replaceOptionalPlaceholder(row, key, value);
      }
      return row;
    }).join('');
  });

  if (expandedTableCount < 2) {
    throw new Error('Baris barang pada tabel BAPP dan BAST tidak ditemukan di template.');
  }
  return expandedXml;
}

function replacePaymentComponent(xml: string, label: string, amount: string): string {
  return xml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragraph) => {
    if (!getWordXmlText(paragraph).toLocaleLowerCase('id').includes(label.toLocaleLowerCase('id'))) {
      return paragraph;
    }
    const result = replaceFirstTextOccurrence(paragraph, 'Rp0,00', amount);
    return result.xml;
  });
}

export async function renderBappBastBapTemplate(
  template: Blob,
  placeholders: Record<string, string>,
  formData: BappBastBapFormData,
): Promise<Blob> {
  const zip = new PizZip(await template.arrayBuffer());
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) throw new Error('Isi dokumen Word tidak ditemukan pada template.');

  let xml = documentFile.asText();
  xml = replaceAllTextOccurrences(
    xml,
    '<<terbilang-<<jml-barang>>',
    placeholders['terbilang-jml-barang'],
  );
  xml = replaceAllTextOccurrences(xml, '<<item>', '<<spesifikasi>>');
  xml = replaceAllTextOccurrences(xml, '<harga-item>>', '<<harga-item>>');
  xml = expandItemRows(xml, formData);
  xml = replacePaymentComponent(xml, 'Potongan / Diskon', placeholders.diskon);
  xml = replacePaymentComponent(xml, 'Ongkos kirim / layanan tambahan', placeholders.ongkos);
  zip.file('word/document.xml', xml);

  const document = new Docxtemplater(zip, {
    delimiters: { start: '<<', end: '>>' },
    linebreaks: true,
    paragraphLoop: true,
  });
  document.render(placeholders);

  const renderedZip = document.getZip();
  const renderedDocument = renderedZip.file('word/document.xml');
  if (!renderedDocument) throw new Error('Isi dokumen Word hasil render tidak ditemukan.');
  const parsedDocument = new DOMParser().parseFromString(renderedDocument.asText(), 'application/xml');
  if (parsedDocument.getElementsByTagName('parsererror').length > 0) {
    throw new Error('Struktur dokumen Word hasil render tidak valid. Periksa template BAPP/BAST/BAP.');
  }

  return renderedZip.generate({
    type: 'blob',
    mimeType: DOCX_MIME_TYPE,
  });
}
