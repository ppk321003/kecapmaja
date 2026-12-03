import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganikBPS } from '@/hooks/use-database';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import {
  BAPP_BAST_BAP_HEADERS,
  BAPP_BAST_BAP_SHEET_NAME,
  BAPP_BAST_BAP_SPREADSHEET_ID,
  BappBastBapTotals,
  BappBastBapFormData,
  BappBastBapItem,
  calculateBappBastBapTotals,
  formatRupiah,
  getJakartaDate,
  numberToIndonesianWords,
  parseBappBastBapSheetRow,
} from '@/lib/bapp-bast-bap';

const PROCUREMENT_METHODS = [
  'E-Purchasing',
  'Pengadaan Langsung',
  'Penunjukan Langsung',
  'Tender Cepat',
  'Tender',
  'Seleksi',
  'Dikecualikan',
];

function createInitialFormData(): BappBastBapFormData {
  const today = getJakartaDate();
  return {
    bappDate: today,
    bastDate: today,
    bapDate: today,
    deliveryDate: today,
    invoiceDate: today,
    receiptDate: today,
    procurementMethod: '',
    packageName: '',
    deliveryOrderNumber: '',
    invoiceNumber: '',
    receiptNumber: '',
    recipientName: '',
    recipientNip: '',
    recipientTitle: '',
    bpsOfficerName: '',
    bpsOfficerNip: '',
    bpsOfficerTitle: '',
    supplierName: '',
    supplierRepresentative: '',
    supplierRepresentativeTitle: '',
    supplierIdentityNumber: '',
    supplierAddress: '',
    items: [{ name: '', specification: '', quantity: 1, unit: 'unit', unitPrice: 0 }],
    discount: 0,
    additionalCost: 0,
  };
}

function parseAmount(value: string): number {
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : 0;
}

function validateForm(form: BappBastBapFormData, productTotal: number): string | null {
  if (!form.procurementMethod || !form.packageName.trim()) {
    return 'Metode pemilihan dan nama paket wajib diisi.';
  }
  if (
    !form.bpsOfficerName.trim()
    || !form.bpsOfficerNip.trim()
    || !form.bpsOfficerTitle.trim()
  ) {
    return 'Nama, NIP, dan jabatan pejabat BPS wajib diisi.';
  }
  if (
    !form.supplierName.trim()
    || !form.supplierRepresentative.trim()
    || !form.supplierRepresentativeTitle.trim()
    || !form.supplierIdentityNumber.trim()
    || !form.supplierAddress.trim()
  ) {
    return 'Data penyedia dan penanggung jawab wajib diisi.';
  }
  if (!form.recipientName.trim() || !form.recipientTitle.trim()) {
    return 'Nama dan jabatan penerima/pemeriksa wajib diisi.';
  }
  if (!form.recipientNip.trim()) {
    return 'NIP/NIK penerima/pemeriksa wajib diisi.';
  }
  if (
    !form.deliveryOrderNumber.trim()
    || !form.invoiceNumber.trim()
    || !form.receiptNumber.trim()
  ) {
    return 'Nomor surat jalan, invoice, dan kwitansi wajib diisi.';
  }
  if (form.items.length === 0 || form.items.some((item) =>
    !item.name.trim()
    || !item.unit.trim()
    || !item.specification.trim()
    || !Number.isSafeInteger(item.quantity)
    || item.quantity <= 0
    || !Number.isSafeInteger(item.unitPrice)
    || item.unitPrice < 0,
  )) {
    return 'Lengkapi nama, spesifikasi, jumlah, satuan, dan harga tiap barang.';
  }
  if (form.discount > productTotal) {
    return 'Potongan/diskon tidak boleh melebihi harga produk.';
  }
  if (!Number.isSafeInteger(productTotal) || !Number.isSafeInteger(productTotal - form.discount + form.additionalCost)) {
    return 'Total harga melebihi nilai yang dapat diproses.';
  }
  if (
    !form.bappDate
    || !form.bastDate
    || !form.bapDate
    || !form.deliveryDate
    || !form.invoiceDate
    || !form.receiptDate
  ) {
    return 'Tanggal dokumen, pengiriman, invoice, dan kwitansi wajib diisi.';
  }
  return null;
}

async function ensureSheetHeaders(): Promise<void> {
  const { data, error } = await supabase.functions.invoke<{ values?: string[][] }>('google-sheets', {
    body: {
      operation: 'read',
      spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
      range: `${BAPP_BAST_BAP_SHEET_NAME}!A1:AK1`,
    },
  });
  if (error) throw error;

  const currentHeaders = [...(data?.values?.[0] ?? [])];
  while (currentHeaders.length > 0 && !String(currentHeaders[currentHeaders.length - 1] ?? '').trim()) {
    currentHeaders.pop();
  }
  if (currentHeaders.length === 0 || currentHeaders.every((value) => !String(value ?? '').trim())) {
    const { error: writeError } = await supabase.functions.invoke('google-sheets', {
      body: {
        operation: 'update',
        spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
        range: `${BAPP_BAST_BAP_SHEET_NAME}!A1:AK1`,
        valueInputOption: 'RAW',
        values: [[...BAPP_BAST_BAP_HEADERS]],
      },
    });
    if (writeError) throw writeError;
    return;
  }

  const matchesHeaders = (expected: readonly string[]) =>
    currentHeaders.length === expected.length
    && expected.every((header, index) => currentHeaders[index] === header);
  const withLegacyInspectionHeader = (headers: readonly string[]) => {
    const legacyHeaders = [...headers];
    legacyHeaders[28] = 'Hasil Pemeriksaan (JSON)';
    return legacyHeaders;
  };
  const updateHeaders = async (range: string, values: string[]) => {
    const { error: updateError } = await supabase.functions.invoke('google-sheets', {
      body: {
        operation: 'update',
        spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
        range,
        valueInputOption: 'RAW',
        values: [values],
      },
    });
    if (updateError) throw updateError;
  };

  const headersWithoutLink = BAPP_BAST_BAP_HEADERS.slice(0, -1);
  const headersWithoutRecipientNipAndLink = BAPP_BAST_BAP_HEADERS.slice(0, -2);
  if (matchesHeaders(withLegacyInspectionHeader(headersWithoutLink))) {
    await updateHeaders(`${BAPP_BAST_BAP_SHEET_NAME}!AC1`, [BAPP_BAST_BAP_HEADERS[28]]);
    await updateHeaders(`${BAPP_BAST_BAP_SHEET_NAME}!AK1`, [BAPP_BAST_BAP_HEADERS[36]]);
    return;
  }
  if (matchesHeaders(headersWithoutLink)) {
    await updateHeaders(`${BAPP_BAST_BAP_SHEET_NAME}!AK1`, [BAPP_BAST_BAP_HEADERS[36]]);
    return;
  }
  if (matchesHeaders(withLegacyInspectionHeader(headersWithoutRecipientNipAndLink))) {
    await updateHeaders(`${BAPP_BAST_BAP_SHEET_NAME}!AC1`, [BAPP_BAST_BAP_HEADERS[28]]);
    await updateHeaders(
      `${BAPP_BAST_BAP_SHEET_NAME}!AJ1:AK1`,
      [...BAPP_BAST_BAP_HEADERS.slice(-2)],
    );
    return;
  }
  if (matchesHeaders(headersWithoutRecipientNipAndLink)) {
    await updateHeaders(
      `${BAPP_BAST_BAP_SHEET_NAME}!AJ1:AK1`,
      [...BAPP_BAST_BAP_HEADERS.slice(-2)],
    );
    return;
  }

  if (!matchesHeaders(BAPP_BAST_BAP_HEADERS)) {
    throw new Error('Header Sheet1 tidak sesuai. Periksa header sebelum menyimpan agar data lama tidak tertimpa.');
  }
}

async function reserveDocumentNumber(documentType: 'BAPP' | 'BAST' | 'BAP', date: string): Promise<string> {
  const year = Number(date.slice(0, 4));
  const { data, error } = await supabase.functions.invoke<{ serial: number }>('google-sheets', {
    body: {
      operation: 'bapp-bast-bap-reserve-number',
      spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
      documentType,
      year,
    },
  });
  if (error) throw error;
  if (!Number.isSafeInteger(data?.serial) || data.serial < 1) {
    throw new Error(`Nomor ${documentType} tidak berhasil diperoleh.`);
  }
  return `${String(data.serial).padStart(2, '0')}/${documentType}/3210/${year}`;
}

function buildSheetRow(
  form: BappBastBapFormData,
  numbers: { bapp: string; bast: string; bap: string },
  totals: BappBastBapTotals,
  creator: string,
  existingRecord?: {
    id: string;
    createdAt: string;
    creator: string;
    legacyInspectionData: string;
    googleDocUrl: string;
  },
): string[] {
  return [
    existingRecord?.id ?? crypto.randomUUID(),
    existingRecord?.createdAt ?? new Date().toISOString(),
    existingRecord?.creator ?? creator,
    numbers.bapp,
    form.bappDate,
    numbers.bast,
    form.bastDate,
    numbers.bap,
    form.bapDate,
    form.procurementMethod,
    form.packageName.trim(),
    form.deliveryOrderNumber.trim(),
    form.invoiceNumber.trim(),
    form.invoiceDate,
    form.receiptNumber.trim(),
    form.receiptDate,
    form.deliveryDate,
    form.recipientName.trim(),
    form.recipientTitle.trim(),
    form.bpsOfficerName.trim(),
    form.bpsOfficerNip.trim(),
    form.bpsOfficerTitle.trim(),
    form.supplierName.trim(),
    form.supplierRepresentative.trim(),
    form.supplierRepresentativeTitle.trim(),
    form.supplierIdentityNumber.trim(),
    form.supplierAddress.trim(),
    JSON.stringify(form.items),
    existingRecord?.legacyInspectionData ?? '',
    String(totals.products),
    String(form.discount),
    String(form.additionalCost),
    String(totals.payment),
    totals.paymentWords,
    'Data tersimpan',
    form.recipientNip.trim(),
    existingRecord?.googleDocUrl ?? '',
  ];
}

export default function BappBastBap() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: organikList, loading: organikLoading, error: organikError } = useOrganikBPS();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const editRow = (location.state as { bappBastBapRow?: Record<string, unknown> } | null)
    ?.bappBastBapRow;
  const editRecord = useMemo(
    () => editRow ? parseBappBastBapSheetRow(editRow) : null,
    [editRow],
  );
  const editMetadata = useMemo(() => editRow ? {
    id: String(editRow.ID ?? '').trim(),
    createdAt: String(editRow['Waktu Dibuat'] ?? ''),
    creator: String(editRow['Dibuat Oleh'] ?? ''),
    legacyInspectionData: String(
      editRow['Pemeriksaan BAPP (Legacy JSON)'] ?? editRow['Hasil Pemeriksaan (JSON)'] ?? '',
    ),
    googleDocUrl: String(editRow['Link Google Doc'] ?? ''),
  } : null, [editRow]);
  const [form, setForm] = useState(() => editRecord?.form ?? createInitialFormData());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedBpsOrganikId, setSelectedBpsOrganikId] = useState('');
  const [selectedRecipientOrganikId, setSelectedRecipientOrganikId] = useState('');

  useEffect(() => {
    if (editRecord) setForm(editRecord.form);
  }, [editRecord]);

  const productTotal = useMemo(
    () => form.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [form.items],
  );
  const paymentTotal = Math.max(0, productTotal - form.discount + form.additionalCost);

  const updateForm = <K extends keyof BappBastBapFormData>(key: K, value: BappBastBapFormData[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const selectOrganik = (role: 'bps' | 'recipient', id: string) => {
    const person = organikList.find((item) => item.id === id);
    if (!person) return;
    if (role === 'bps') {
      setSelectedBpsOrganikId(id);
      setForm((current) => ({
        ...current,
        bpsOfficerName: person.name,
        bpsOfficerNip: person.nip,
        bpsOfficerTitle: person.jabatan,
      }));
      return;
    }
    setSelectedRecipientOrganikId(id);
    setForm((current) => ({
      ...current,
      recipientName: person.name,
      recipientNip: person.nip,
      recipientTitle: person.jabatan,
    }));
  };

  const updateItem = (index: number, patch: Partial<BappBastBapItem>) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
    }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationError = validateForm(form, productTotal);
    if (validationError) {
      toast({ title: 'Data belum lengkap', description: validationError, variant: 'destructive' });
      return;
    }

    setIsSubmitting(true);
    try {
      await ensureSheetHeaders();
      if (editRecord && !editMetadata?.id) {
        throw new Error('ID rekam data tidak ditemukan. Data tidak dapat diperbarui.');
      }
      const numbers = editRecord?.numbers ?? {
        bapp: await reserveDocumentNumber('BAPP', form.bappDate),
        bast: await reserveDocumentNumber('BAST', form.bastDate),
        bap: await reserveDocumentNumber('BAP', form.bapDate),
      };
      const totals = calculateBappBastBapTotals(form);
      const row = buildSheetRow(form, numbers, totals, user?.username ?? '', editMetadata ?? undefined);
      if (editRecord) {
        const { data: sheetData, error: readError } = await supabase.functions.invoke<{ values?: unknown[][] }>('google-sheets', {
          body: {
            operation: 'read',
            spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
            range: `${BAPP_BAST_BAP_SHEET_NAME}!A:AK`,
          },
        });
        if (readError) throw readError;
        const sheetRows = sheetData?.values ?? [];
        const rowIndex = sheetRows.findIndex((values, index) =>
          index > 0 && String(values[0] ?? '').trim() === editMetadata?.id,
        );
        if (rowIndex < 1) {
          throw new Error('Rekam data tidak ditemukan di Sheet1. Muat ulang daftar sebelum mengedit.');
        }

        const sheetRowNumber = rowIndex + 1;
        const { error: updateError } = await supabase.functions.invoke('google-sheets', {
          body: {
            operation: 'update',
            spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
            range: `${BAPP_BAST_BAP_SHEET_NAME}!A${sheetRowNumber}:AK${sheetRowNumber}`,
            valueInputOption: 'RAW',
            values: [row],
          },
        });
        if (updateError) throw updateError;

        await queryClient.invalidateQueries({
          queryKey: ['document-data', BAPP_BAST_BAP_SPREADSHEET_ID, BAPP_BAST_BAP_SHEET_NAME],
        });
        toast({
          title: 'Data berhasil diperbarui',
          description: `${numbers.bapp} • ${numbers.bast} • ${numbers.bap} telah diperbarui.`,
        });
        navigate('/e-dokumen/buat');
        return;
      }

      const { error: saveError } = await supabase.functions.invoke('google-sheets', {
        body: {
          operation: 'append',
          spreadsheetId: BAPP_BAST_BAP_SPREADSHEET_ID,
          range: `${BAPP_BAST_BAP_SHEET_NAME}!A:AK`,
          valueInputOption: 'RAW',
          values: [row],
        },
      });
      if (saveError) throw saveError;

      toast({
        title: 'Data berhasil disimpan',
        description: `${numbers.bapp} • ${numbers.bast} • ${numbers.bap} tersimpan. Dokumen dapat diunduh pada menu Download e-Dokumen.`,
      });
      setForm(createInitialFormData());
      setSelectedBpsOrganikId('');
      setSelectedRecipientOrganikId('');
      navigate('/e-dokumen/buat');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terjadi kesalahan saat menyimpan data.';
      console.error('[BAPP/BAST/BAP] Gagal menyimpan data:', error);
      toast({ title: 'Gagal menyimpan data', description: message, variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Layout>
      <main className="mx-auto w-full max-w-[1600px] space-y-6 p-4 md:p-6 xl:p-8">
        <header>
          <h1 className="text-2xl font-bold text-red-600">
            {editRecord ? 'Edit BAPP, BAST, dan BAP Pengadaan' : 'BAPP, BAST, dan BAP Pengadaan'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {editRecord
              ? 'Perbarui data yang tersimpan. Nomor dokumen tetap dipertahankan.'
              : 'Isi satu transaksi pengadaan untuk menyimpan data. Dokumen gabungan dapat diunduh pada menu Download e-Dokumen.'}
          </p>
        </header>
        {organikError && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            Gagal memuat master organik: {organikError}
          </p>
        )}

        <form className="space-y-6" onSubmit={(event) => void submit(event)}>
          <Card>
            <CardHeader><CardTitle>Informasi pengadaan dan tanggal</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <div className="space-y-2">
                <Label>Metode pemilihan</Label>
                <Select value={form.procurementMethod} onValueChange={(value) => updateForm('procurementMethod', value)}>
                  <SelectTrigger><SelectValue placeholder="Pilih metode" /></SelectTrigger>
                  <SelectContent>
                    {PROCUREMENT_METHODS.map((method) => <SelectItem key={method} value={method}>{method}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bapp-package">Nama paket</Label>
                <Input id="bapp-package" value={form.packageName} onChange={(event) => updateForm('packageName', event.target.value)} />
              </div>
              {([
                ['bappDate', 'Tanggal BAPP'],
                ['bastDate', 'Tanggal BAST'],
                ['bapDate', 'Tanggal BAP'],
                ['deliveryDate', 'Tanggal pengiriman'],
                ['invoiceDate', 'Tanggal invoice'],
                ['receiptDate', 'Tanggal kwitansi'],
              ] as const).map(([field, label]) => (
                <div className="space-y-2" key={field}>
                  <Label htmlFor={field}>{label}</Label>
                  <Input id={field} type="date" value={form[field]} onChange={(event) => updateForm(field, event.target.value)} />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Dokumen pendukung dan penerima/pemeriksa</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="delivery-order-number">Nomor surat jalan</Label>
                <Input id="delivery-order-number" value={form.deliveryOrderNumber} onChange={(event) => updateForm('deliveryOrderNumber', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="invoice-number">Nomor invoice</Label>
                <Input id="invoice-number" value={form.invoiceNumber} onChange={(event) => updateForm('invoiceNumber', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="receipt-number">Nomor kwitansi</Label>
                <Input id="receipt-number" value={form.receiptNumber} onChange={(event) => updateForm('receiptNumber', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="recipient-organik">Pilih penerima/pemeriksa dari master organik</Label>
                <Select
                  value={selectedRecipientOrganikId}
                  onValueChange={(id) => selectOrganik('recipient', id)}
                  disabled={organikLoading || Boolean(organikError)}
                >
                  <SelectTrigger id="recipient-organik">
                    <SelectValue placeholder={organikLoading ? 'Memuat master organik…' : 'Pilih penerima/pemeriksa'} />
                  </SelectTrigger>
                  <SelectContent>
                    {organikList.filter((person) => person.name.trim()).map((person) => (
                      <SelectItem key={person.id} value={person.id}>
                        {person.name}{person.nip ? ` — ${person.nip}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="recipient-name">Nama penerima/pemeriksa</Label>
                <Input id="recipient-name" value={form.recipientName} onChange={(event) => updateForm('recipientName', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="recipient-nip">NIP/NIK penerima/pemeriksa</Label>
                <Input id="recipient-nip" value={form.recipientNip} onChange={(event) => updateForm('recipientNip', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="recipient-title">Jabatan penerima/pemeriksa</Label>
                <Input id="recipient-title" value={form.recipientTitle} onChange={(event) => updateForm('recipientTitle', event.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Pejabat BPS dan penyedia</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="bps-organik">Pilih pejabat BPS dari master organik</Label>
                <Select
                  value={selectedBpsOrganikId}
                  onValueChange={(id) => selectOrganik('bps', id)}
                  disabled={organikLoading || Boolean(organikError)}
                >
                  <SelectTrigger id="bps-organik">
                    <SelectValue placeholder={organikLoading ? 'Memuat master organik…' : 'Pilih pejabat BPS'} />
                  </SelectTrigger>
                  <SelectContent>
                    {organikList.filter((person) => person.name.trim()).map((person) => (
                      <SelectItem key={person.id} value={person.id}>
                        {person.name}{person.nip ? ` — ${person.nip}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bps-name">Nama pejabat BPS (PIHAK KEDUA)</Label>
                <Input id="bps-name" value={form.bpsOfficerName} onChange={(event) => updateForm('bpsOfficerName', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bps-nip">NIP pejabat BPS</Label>
                <Input id="bps-nip" value={form.bpsOfficerNip} onChange={(event) => updateForm('bpsOfficerNip', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bps-title">Jabatan pejabat BPS</Label>
                <Input id="bps-title" value={form.bpsOfficerTitle} onChange={(event) => updateForm('bpsOfficerTitle', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="supplier-name">Nama penyedia</Label>
                <Input id="supplier-name" value={form.supplierName} onChange={(event) => updateForm('supplierName', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="supplier-representative">Penanggung jawab penyedia</Label>
                <Input id="supplier-representative" value={form.supplierRepresentative} onChange={(event) => updateForm('supplierRepresentative', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="supplier-representative-title">Jabatan penanggung jawab</Label>
                <Input id="supplier-representative-title" value={form.supplierRepresentativeTitle} onChange={(event) => updateForm('supplierRepresentativeTitle', event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="supplier-identity">NIK/NPWP penyedia</Label>
                <Input id="supplier-identity" value={form.supplierIdentityNumber} onChange={(event) => updateForm('supplierIdentityNumber', event.target.value)} />
              </div>
              <div className="space-y-2 md:col-span-2 xl:col-span-3">
                <Label htmlFor="supplier-address">Alamat penyedia</Label>
                <Input id="supplier-address" value={form.supplierAddress} onChange={(event) => updateForm('supplierAddress', event.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle>Daftar barang/jasa</CardTitle>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => updateForm('items', [...form.items, { name: '', specification: '', quantity: 1, unit: 'unit', unitPrice: 0 }])}
              >
                <Plus className="mr-2 h-4 w-4" /> Tambah barang
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {form.items.map((item, index) => (
                <div key={index} className="grid gap-3 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="space-y-2 lg:col-span-2">
                    <Label htmlFor={`item-name-${index}`}>Nama barang</Label>
                    <Input id={`item-name-${index}`} value={item.name} onChange={(event) => updateItem(index, { name: event.target.value })} />
                  </div>
                  <div className="space-y-2 lg:col-span-2">
                    <Label htmlFor={`item-spec-${index}`}>Spesifikasi</Label>
                    <Input id={`item-spec-${index}`} value={item.specification} onChange={(event) => updateItem(index, { specification: event.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`item-quantity-${index}`}>Jumlah</Label>
                    <Input id={`item-quantity-${index}`} type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateItem(index, { quantity: parseAmount(event.target.value) })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`item-unit-${index}`}>Satuan</Label>
                    <Input id={`item-unit-${index}`} value={item.unit} onChange={(event) => updateItem(index, { unit: event.target.value })} />
                  </div>
                  <div className="space-y-2 lg:col-span-2">
                    <Label htmlFor={`item-price-${index}`}>Harga satuan (sesuai invoice)</Label>
                    <Input id={`item-price-${index}`} type="number" min="0" step="1" value={item.unitPrice} onChange={(event) => updateItem(index, { unitPrice: parseAmount(event.target.value) })} />
                  </div>
                  <div className="flex items-end justify-between gap-2 lg:col-span-3">
                    <p className="pb-2 text-sm text-muted-foreground">
                      Subtotal: <span className="font-semibold text-foreground">{formatRupiah(item.quantity * item.unitPrice)}</span>
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus barang ${index + 1}`}
                      disabled={form.items.length === 1}
                      onClick={() => updateForm('items', form.items.filter((_, itemIndex) => itemIndex !== index))}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Rincian pembayaran</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <div className="space-y-2">
                <Label>Total harga produk (nilai invoice)</Label>
                <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{formatRupiah(productTotal)}</div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="discount">Potongan/diskon</Label>
                <Input id="discount" type="number" min="0" step="1" value={form.discount} onChange={(event) => updateForm('discount', parseAmount(event.target.value))} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="additional-cost">Ongkos kirim/layanan tambahan</Label>
                <Input id="additional-cost" type="number" min="0" step="1" value={form.additionalCost} onChange={(event) => updateForm('additionalCost', parseAmount(event.target.value))} />
              </div>
              <div className="space-y-2">
                <Label>Total pembayaran</Label>
                <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm font-semibold">
                  {formatRupiah(paymentTotal)} ({numberToIndonesianWords(paymentTotal)} rupiah)
                </div>
              </div>
              <p className="text-xs text-muted-foreground sm:col-span-2">
                Total dihitung dari jumlah × harga satuan sesuai invoice, dikurangi diskon dan ditambah ongkos/layanan. Pajak mengikuti nilai pada invoice.
              </p>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? (editRecord ? 'Memperbarui…' : 'Menyimpan…')
                : (editRecord ? 'Perbarui BAPP, BAST, BAP' : 'Simpan BAPP, BAST, BAP')}
            </Button>
          </div>
        </form>
      </main>
    </Layout>
  );
}
