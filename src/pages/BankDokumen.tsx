import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileUp,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { useSatkerConfigContext } from '@/contexts/SatkerConfigContext';
import { DEFAULT_MASTER_ORGANIK_SHEET_ID } from '@/hooks/use-master-organik-profile';
import { formatNumberWithSeparator } from '@/lib/formatNumber';
import { normalizeIdentity, usernameFromEmail } from '@/lib/master-organik';
import {
  BANK_DOKUMEN_ACCEPT,
  BANK_DOKUMEN_MAX_FILE_SIZE,
  BANK_DOKUMEN_SPM_CATEGORIES,
  BANK_DOKUMEN_TYPES,
  BankDokumenRecord,
  BankDokumenSPMFields,
  BankDokumenType,
  downloadBankDokumen,
  editBankDokumenMetadata,
  getBankDokumenPreviewUrl,
  listBankDokumen,
  setBankDokumenDeleted,
  uploadBankDokumen,
} from '@/services/bankDokumenService';
import { fetchMasterOrganikNames } from '@/services/masterOrganikService';

type SortField = 'title' | 'category' | 'tanggalSP2D' | 'nilaiSPM' | 'uploadedAt';
type SortDirection = 'asc' | 'desc';

const EMPTY_SPM: BankDokumenSPMFields = {
  category: 'UP',
  nomorSPM: '',
  tanggalSPM: '',
  nilaiSPM: '',
  nomorSP2D: '',
  tanggalSP2D: '',
};

const selectClassName = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

function formatFileSize(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatMoney(value: string | number): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatIndonesianDate(value: string, includeTime = false): string {
  if (!value) return '-';

  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const formattedDate = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  if (!includeTime || !match?.[4] || !match[5]) return formattedDate;
  return `${formattedDate}, ${match[4]}:${match[5]}`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Terjadi kesalahan. Silakan coba lagi.';
}

function getUploaderDisplayName(record: BankDokumenRecord, names?: Map<string, string>): string {
  const username = usernameFromEmail(record.uploader) || normalizeIdentity(record.uploader);
  return names?.get(username) || record.uploader;
}

function getRecordCategory(record: BankDokumenRecord): string {
  return record.documentType === 'SPM' ? record.spmCategory : record.documentType;
}

function recordMatchesSearch(record: BankDokumenRecord, search: string, uploaderName: string): boolean {
  const query = search.trim().toLowerCase();
  if (!query) return true;
  return [
    record.title,
    record.originalFileName,
    record.documentType,
    record.spmCategory,
    record.nomorSPM,
    record.nomorSP2D,
    record.uploader,
    uploaderName,
  ].some((value) => String(value || '').toLowerCase().includes(query));
}

export default function BankDokumen() {
  const { user } = useAuth();
  const { toast } = useToast();
  const satkerContext = useSatkerConfigContext();
  const sessionToken = user?.bankDokumenSessionToken;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const masterOrganikSheetId = satkerContext?.getUserSatkerSheetId('masterorganik')
    || (user?.satker === '3210' ? DEFAULT_MASTER_ORGANIK_SHEET_ID : '');
  const masterOrganikNamesQuery = useQuery({
    queryKey: ['bank-dokumen-master-organik', masterOrganikSheetId],
    enabled: Boolean(masterOrganikSheetId),
    queryFn: () => fetchMasterOrganikNames(masterOrganikSheetId),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const masterOrganikNames = masterOrganikNamesQuery.data;

  const [records, setRecords] = useState<BankDokumenRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [documentType, setDocumentType] = useState<BankDokumenType>('Surat Keputusan');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [spm, setSpm] = useState<BankDokumenSPMFields>(EMPTY_SPM);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [busyDocumentId, setBusyDocumentId] = useState('');
  const [editingRecord, setEditingRecord] = useState<BankDokumenRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSPM, setEditSPM] = useState<BankDokumenSPMFields>(EMPTY_SPM);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<BankDokumenRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [sortField, setSortField] = useState<SortField>('uploadedAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const loadRecords = useCallback(async () => {
    if (!sessionToken) return;
    setIsLoading(true);
    setLoadError('');
    try {
      setRecords(await listBankDokumen(sessionToken));
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const visibleRecords = useMemo(() => records
    .filter((record) => showDeleted || record.status !== 'Dihapus')
    .filter((record) => categoryFilter === 'all' || getRecordCategory(record) === categoryFilter)
    .filter((record) => recordMatchesSearch(
      record,
      search,
      getUploaderDisplayName(record, masterOrganikNames),
    )), [records, categoryFilter, search, showDeleted, masterOrganikNames]);
  const categoryOptions = useMemo(
    () => [...new Set(records.map(getRecordCategory).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right, 'id', { sensitivity: 'base' })),
    [records],
  );
  const sortedRecords = useMemo(() => {
    const direction = sortDirection === 'asc' ? 1 : -1;
    return [...visibleRecords].sort((first, second) => {
      let firstValue: string | number;
      let secondValue: string | number;
      switch (sortField) {
        case 'title':
          firstValue = first.title;
          secondValue = second.title;
          break;
        case 'category':
          firstValue = getRecordCategory(first);
          secondValue = getRecordCategory(second);
          break;
        case 'tanggalSP2D':
          firstValue = first.tanggalSP2D;
          secondValue = second.tanggalSP2D;
          break;
        case 'nilaiSPM':
          firstValue = Number(first.nilaiSPM) || 0;
          secondValue = Number(second.nilaiSPM) || 0;
          break;
        case 'uploadedAt':
          firstValue = first.uploadedAt;
          secondValue = second.uploadedAt;
          break;
        default:
          return 0;
      }
      if (typeof firstValue === 'number' && typeof secondValue === 'number') {
        return (firstValue - secondValue) * direction;
      }
      return String(firstValue).localeCompare(String(secondValue), 'id', {
        numeric: true,
        sensitivity: 'base',
      }) * direction;
    });
  }, [visibleRecords, sortDirection, sortField]);
  const pageCount = Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  const safePage = Math.min(currentPage, pageCount);
  const pageRecords = useMemo(
    () => sortedRecords.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sortedRecords, safePage, pageSize],
  );
  const pageStart = sortedRecords.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const pageEnd = Math.min(safePage * pageSize, sortedRecords.length);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, categoryFilter, showDeleted, sortField, sortDirection, pageSize]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, pageCount));
  }, [pageCount]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] || null;
    setUploadError('');
    if (file && file.size > BANK_DOKUMEN_MAX_FILE_SIZE) {
      setSelectedFile(null);
      setUploadError('Ukuran file maksimal 150 MB.');
      event.target.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sessionToken || !selectedFile) return;
    if (documentType !== 'SPM' && !title.trim()) {
      setUploadError(`Nama/judul berkas wajib diisi untuk jenis ${documentType}.`);
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setUploadError('');
    let fileUploadedToDrive = false;
    try {
      const record = await uploadBankDokumen(
        sessionToken,
        selectedFile,
        {
          documentType,
          title: documentType !== 'SPM' ? title.trim() : undefined,
          spm: documentType === 'SPM' ? { ...spm, nilaiSPM: Number(spm.nilaiSPM) } : undefined,
        },
        (progress) => {
          setUploadProgress(progress);
          if (progress === 100) fileUploadedToDrive = true;
        },
      );
      setSelectedFile(null);
      setTitle('');
      setSpm(EMPTY_SPM);
      if (fileInputRef.current) fileInputRef.current.value = '';
      toast({
        title: 'Upload berhasil',
        description: `${record.title} sudah direkam di Bank Dokumen.`,
      });
      await loadRecords();
    } catch (error) {
      const message = getErrorMessage(error);
      setUploadError(fileUploadedToDrive
        ? `${message} File mungkin sudah ada di Drive tetapi belum tercatat. Jangan unggah ulang dulu; minta administrator memeriksa Sheet.`
        : message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleView = async (record: BankDokumenRecord) => {
    if (!sessionToken) return;
    const previewWindow = window.open('', '_blank');
    if (!previewWindow) {
      toast({
        title: 'Pratinjau diblokir',
        description: 'Izinkan pop-up untuk situs ini, lalu coba buka dokumen kembali.',
        variant: 'destructive',
      });
      return;
    }
    previewWindow.opener = null;
    setBusyDocumentId(record.documentId);
    try {
      const previewUrl = await getBankDokumenPreviewUrl(sessionToken, record.documentId);
      previewWindow.location.replace(previewUrl);
    } catch (error) {
      previewWindow.close();
      toast({ title: 'Tidak dapat membuka dokumen', description: getErrorMessage(error), variant: 'destructive' });
    } finally {
      setBusyDocumentId('');
    }
  };

  const handleDelete = (record: BankDokumenRecord) => {
    setDeletingRecord(record);
  };

  const handleConfirmDelete = async () => {
    if (!sessionToken || !deletingRecord) return;
    const record = deletingRecord;
    setIsDeleting(true);
    setBusyDocumentId(record.documentId);
    try {
      await setBankDokumenDeleted(sessionToken, record.documentId, false);
      setDeletingRecord(null);
      toast({ title: 'Dokumen dihapus', description: 'Dokumen disembunyikan dan dapat dipulihkan.' });
      await loadRecords();
    } catch (error) {
      toast({ title: 'Tidak dapat menghapus dokumen', description: getErrorMessage(error), variant: 'destructive' });
    } finally {
      setBusyDocumentId('');
      setIsDeleting(false);
    }
  };

  const handleRestore = async (record: BankDokumenRecord) => {
    if (!sessionToken) return;
    setBusyDocumentId(record.documentId);
    try {
      await setBankDokumenDeleted(sessionToken, record.documentId, true);
      toast({ title: 'Dokumen dipulihkan', description: 'Dokumen kembali tampil di daftar aktif.' });
      await loadRecords();
    } catch (error) {
      toast({ title: 'Tidak dapat memulihkan dokumen', description: getErrorMessage(error), variant: 'destructive' });
    } finally {
      setBusyDocumentId('');
    }
  };

  const openEditDialog = (record: BankDokumenRecord) => {
    setEditingRecord(record);
    setEditTitle(record.title);
    setEditSPM({
      category: record.spmCategory || 'UP',
      nomorSPM: record.nomorSPM || '',
      tanggalSPM: record.tanggalSPM || '',
      nilaiSPM: Number(record.nilaiSPM) || 0,
      nomorSP2D: record.nomorSP2D || '',
      tanggalSP2D: record.tanggalSP2D || '',
    });
  };

  const handleSaveEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sessionToken || !editingRecord) return;
    setIsSavingEdit(true);
    try {
      await editBankDokumenMetadata(
        sessionToken,
        editingRecord.documentId,
        {
          title: editTitle.trim(),
          ...(editingRecord.documentType === 'SPM'
            ? {
                spmCategory: editSPM.category,
                nomorSPM: editSPM.nomorSPM.trim(),
                tanggalSPM: editSPM.tanggalSPM,
                nilaiSPM: Number(editSPM.nilaiSPM),
                nomorSP2D: editSPM.nomorSP2D.trim(),
                tanggalSP2D: editSPM.tanggalSP2D,
              }
            : {}),
        },
      );
      setEditingRecord(null);
      toast({ title: 'Metadata diperbarui', description: 'File di Drive tidak diubah.' });
      await loadRecords();
    } catch (error) {
      toast({ title: 'Tidak dapat menyimpan perubahan', description: getErrorMessage(error), variant: 'destructive' });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((current) => current === 'asc' ? 'desc' : 'asc');
      return;
    }
    setSortField(field);
    setSortDirection('asc');
  };
  const renderSortHeader = (field: SortField, label: string) => (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-left font-medium hover:text-foreground"
      onClick={() => toggleSort(field)}
      aria-label={`Urutkan berdasarkan ${label}`}
    >
      {label}
      {sortField === field
        ? sortDirection === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />
        : <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />}
    </button>
  );

  if (!sessionToken) {
    const sessionPending = Boolean(user?.bankDokumenSessionPending);
    return (
      <div className="space-y-6 p-4 md:p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bank Dokumen</h1>
          <p className="text-muted-foreground">
            Sarana unggah dan penyimpanan berkas organisasi secara terstruktur serta mudah diakses.
          </p>
        </div>
        <Card>
          <CardContent className="py-6">
            <p className="font-medium">
              {sessionPending ? 'Menyiapkan sesi Bank Dokumen...' : 'Sesi Bank Dokumen belum tersedia.'}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {sessionPending
                ? 'Anda sudah masuk. Fitur ini akan siap setelah koneksi selesai.'
                : user?.bankDokumenSessionError || 'Silakan keluar lalu masuk kembali. Jika masalah berlanjut, hubungi administrator.'}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Bank Dokumen</h1>
        <p className="text-muted-foreground">
          Sarana unggah dan penyimpanan berkas organisasi secara terstruktur serta mudah diakses.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileUp className="h-5 w-5" />
            Unggah Dokumen
          </CardTitle>
          <CardDescription>
            PDF, Office, atau gambar; maksimal 150 MB.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpload} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="bank-doc-type">Jenis dokumen</Label>
                <select
                  id="bank-doc-type"
                  className={selectClassName}
                  value={documentType}
                  disabled={isUploading}
                  onChange={(event) => {
                    setDocumentType(event.target.value as BankDokumenType);
                    setTitle('');
                    setUploadError('');
                  }}
                >
                  {BANK_DOKUMEN_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </div>
              {documentType !== 'SPM' && (
                <div className="space-y-2">
                  <Label htmlFor="bank-doc-title">Nama/judul berkas</Label>
                  <Input
                    id="bank-doc-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Masukkan nama/judul berkas"
                    maxLength={180}
                    required
                    disabled={isUploading}
                  />
                </div>
              )}
            </div>

            {documentType === 'SPM' && (
              <div className="rounded-lg border p-4">
                <h3 className="mb-4 font-medium">Data SPM dan SP2D</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="spm-category">Kategori SPM</Label>
                    <select
                      id="spm-category"
                      className={selectClassName}
                      value={spm.category}
                      disabled={isUploading}
                      onChange={(event) => setSpm((current) => ({ ...current, category: event.target.value }))}
                    >
                      {BANK_DOKUMEN_SPM_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="nomor-spm">Nomor SPM</Label>
                    <Input id="nomor-spm" value={spm.nomorSPM} onChange={(event) => setSpm((current) => ({ ...current, nomorSPM: event.target.value }))} required disabled={isUploading} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tanggal-spm">Tanggal SPM</Label>
                    <Input id="tanggal-spm" type="date" value={spm.tanggalSPM} onChange={(event) => setSpm((current) => ({ ...current, tanggalSPM: event.target.value }))} required disabled={isUploading} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="nilai-spm">Nilai SPM (Rp)</Label>
                    <Input id="nilai-spm" type="text" inputMode="numeric" value={formatNumberWithSeparator(spm.nilaiSPM)} onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, '');
                      setSpm((current) => ({ ...current, nilaiSPM: digits ? Number(digits) : '' }));
                    }} required disabled={isUploading} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="nomor-sp2d">Nomor SP2D</Label>
                    <Input id="nomor-sp2d" value={spm.nomorSP2D} onChange={(event) => setSpm((current) => ({ ...current, nomorSP2D: event.target.value }))} required disabled={isUploading} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tanggal-sp2d">Tanggal SP2D</Label>
                    <Input id="tanggal-sp2d" type="date" value={spm.tanggalSP2D} onChange={(event) => setSpm((current) => ({ ...current, tanggalSP2D: event.target.value }))} required disabled={isUploading} />
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="bank-doc-file">Pilih file</Label>
              <Input
                ref={fileInputRef}
                id="bank-doc-file"
                type="file"
                accept={BANK_DOKUMEN_ACCEPT}
                onChange={handleFileChange}
                required
                disabled={isUploading}
              />
              {selectedFile && (
                <p className="text-sm text-muted-foreground">
                  {selectedFile.name} · {formatFileSize(selectedFile.size)}
                </p>
              )}
            </div>

            {isUploading && (
              <div className="space-y-2" aria-live="polite">
                <div className="flex justify-between text-sm">
                  <span>{uploadProgress === 100 ? 'Mencatat metadata...' : 'Mengunggah ke Google Drive...'}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-primary transition-all" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            )}

            {uploadError && <p role="alert" className="text-sm text-destructive">{uploadError}</p>}

            <Button type="submit" disabled={isUploading || !selectedFile}>
              {isUploading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Mengunggah...</> : 'Unggah Dokumen'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Daftar Dokumen</CardTitle>
          <CardDescription>
            Buka dokumen aktif di browser. Metadata dan file hanya dapat dikelola oleh pengunggahnya.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, kategori, nomor SPM/SP2D, atau pengunggah"
                className="pl-9"
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-full sm:w-[190px]" aria-label="Filter kategori">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua kategori</SelectItem>
                {categoryOptions.map((category) => (
                  <SelectItem key={category} value={category}>{category}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={showDeleted} onChange={(event) => setShowDeleted(event.target.checked)} />
              Tampilkan dokumen yang saya hapus
            </label>
            <Button type="button" variant="outline" onClick={() => void loadRecords()} disabled={isLoading}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Muat ulang'}
            </Button>
          </div>

          {loadError && (
            <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              Gagal memuat dokumen: {loadError}
            </div>
          )}
          {masterOrganikNamesQuery.error && (
            <div role="alert" className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-amber-800">
              Nama pengunggah belum dapat dicocokkan; username ditampilkan. {getErrorMessage(masterOrganikNamesQuery.error)}
            </div>
          )}

          {isLoading && records.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Memuat dokumen...
            </div>
          ) : sortedRecords.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {search ? 'Tidak ada dokumen yang cocok dengan pencarian.' : 'Belum ada dokumen untuk ditampilkan.'}
            </p>
          ) : (
            <div className="mx-auto w-full max-w-[1600px] overflow-x-auto rounded-md border">
              <table className="w-full min-w-[1200px] table-fixed text-sm">
                <colgroup>
                  <col className="w-[32%]" />
                  <col className="w-[12%]" />
                  <col className="w-[13%]" />
                  <col className="w-[12%]" />
                  <col className="w-[18%]" />
                  <col className="w-[13%]" />
                </colgroup>
                <thead className="bg-muted/50 text-left [&_th]:px-2 [&_th]:py-2.5">
                  <tr>
                    <th>{renderSortHeader('title', 'SPM / Dokumen')}</th>
                    <th>{renderSortHeader('category', 'Kategori')}</th>
                    <th>{renderSortHeader('tanggalSP2D', 'SP2D')}</th>
                    <th>{renderSortHeader('nilaiSPM', 'Nilai SPM')}</th>
                    <th>{renderSortHeader('uploadedAt', 'Diunggah / Pengunggah')}</th>
                    <th className="text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y [&_td]:px-2 [&_td]:py-2.5">
                  {pageRecords.map((record) => {
                    const currentUsername = normalizeIdentity(user?.username);
                    const isUploader = normalizeIdentity(record.uploader) === currentUsername
                      || usernameFromEmail(record.uploader) === currentUsername;
                    const uploaderName = getUploaderDisplayName(record, masterOrganikNames);
                    const isBusy = busyDocumentId === record.documentId;
                    return (
                      <tr key={record.documentId} className={record.status === 'Dihapus' ? 'bg-muted/30 text-muted-foreground' : ''}>
                        <td className="max-w-0">
                          <div className="truncate font-medium text-foreground" title={record.title}>{record.title}</div>
                          {record.documentType === 'SPM' ? (
                            <div className="mt-1 text-xs text-muted-foreground">
                              Nomor SPM {record.nomorSPM || '-'} · {record.tanggalSPM || '-'}
                            </div>
                          ) : (
                            <div className="truncate text-xs text-muted-foreground" title={record.originalFileName}>{record.originalFileName}</div>
                          )}
                        </td>
                        <td className="break-words">
                          {record.documentType === 'SPM' ? record.spmCategory || '-' : record.documentType}
                        </td>
                        <td className="whitespace-nowrap">
                          {record.documentType === 'SPM' ? (
                            <>
                              <div className="font-medium">Nomor {record.nomorSP2D || '-'}</div>
                              <div className="mt-1 text-xs text-muted-foreground">{formatIndonesianDate(record.tanggalSP2D)}</div>
                            </>
                          ) : '-'}
                        </td>
                        <td className="whitespace-nowrap">
                          {record.documentType === 'SPM' ? formatMoney(record.nilaiSPM) : '-'}
                        </td>
                        <td className="min-w-0">
                          <div className="whitespace-nowrap">{formatIndonesianDate(record.uploadedAt, true)}</div>
                          <div className="mt-1 truncate text-xs text-muted-foreground" title={uploaderName}>{uploaderName}</div>
                        </td>
                        <td>
                          <div className="flex justify-end gap-1">
                            {record.status === 'Aktif' ? (
                              <>
                                <Button type="button" size="sm" variant="outline" title="Lihat dokumen" aria-label={`Lihat ${record.title}`} onClick={() => void handleView(record)} disabled={isBusy}>
                                  {isBusy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Eye className="mr-1 h-4 w-4" />}
                                  Lihat
                                </Button>
                                {isUploader && (
                                  <>
                                    <Button type="button" size="icon" variant="ghost" title="Edit metadata" aria-label={`Edit ${record.title}`} onClick={() => openEditDialog(record)} disabled={isBusy}>
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button type="button" size="icon" variant="ghost" title="Hapus" aria-label={`Hapus ${record.title}`} onClick={() => handleDelete(record)} disabled={isBusy}>
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </>
                                )}
                              </>
                            ) : isUploader ? (
                              <Button type="button" size="sm" variant="outline" onClick={() => void handleRestore(record)} disabled={isBusy}>
                                {isBusy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-1 h-4 w-4" />}
                                Pulihkan
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {(!isLoading || records.length > 0) && (
            <div className="flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Select
                  value={String(pageSize)}
                  onValueChange={(value) => {
                    setPageSize(Number(value));
                    setCurrentPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-[132px]" aria-label="Jumlah dokumen per halaman">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10 / halaman</SelectItem>
                    <SelectItem value="20">20 / halaman</SelectItem>
                    <SelectItem value="50">50 / halaman</SelectItem>
                  </SelectContent>
                </Select>
                <span className="text-sm text-muted-foreground">
                  Menampilkan {pageStart}–{pageEnd} dari {sortedRecords.length} dokumen
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
                  disabled={safePage <= 1}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Sebelumnya
                </Button>
                <span className="whitespace-nowrap text-sm text-muted-foreground">
                  Halaman {safePage} dari {pageCount}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(Math.min(pageCount, safePage + 1))}
                  disabled={safePage >= pageCount}
                >
                  Selanjutnya
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editingRecord} onOpenChange={(open) => { if (!open && !isSavingEdit) setEditingRecord(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit metadata dokumen</DialogTitle>
            <DialogDescription>
              Perubahan hanya berlaku pada Sheet. File yang tersimpan di Google Drive tidak diganti.
            </DialogDescription>
          </DialogHeader>
          {editingRecord && (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-document-title">Nama/judul dokumen</Label>
                <Input id="edit-document-title" value={editTitle} onChange={(event) => setEditTitle(event.target.value)} maxLength={180} required disabled={isSavingEdit} />
              </div>
              {editingRecord.documentType === 'SPM' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="edit-spm-category">Kategori SPM</Label>
                    <select id="edit-spm-category" className={selectClassName} value={editSPM.category} onChange={(event) => setEditSPM((current) => ({ ...current, category: event.target.value }))} disabled={isSavingEdit}>
                      {BANK_DOKUMEN_SPM_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-spm-number">Nomor SPM</Label>
                    <Input id="edit-spm-number" value={editSPM.nomorSPM} onChange={(event) => setEditSPM((current) => ({ ...current, nomorSPM: event.target.value }))} required disabled={isSavingEdit} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-spm-date">Tanggal SPM</Label>
                    <Input id="edit-spm-date" type="date" value={editSPM.tanggalSPM} onChange={(event) => setEditSPM((current) => ({ ...current, tanggalSPM: event.target.value }))} required disabled={isSavingEdit} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-spm-value">Nilai SPM (Rp)</Label>
                    <Input id="edit-spm-value" type="text" inputMode="numeric" value={formatNumberWithSeparator(editSPM.nilaiSPM)} onChange={(event) => {
                      const digits = event.target.value.replace(/\D/g, '');
                      setEditSPM((current) => ({ ...current, nilaiSPM: digits ? Number(digits) : '' }));
                    }} required disabled={isSavingEdit} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-sp2d-number">Nomor SP2D</Label>
                    <Input id="edit-sp2d-number" value={editSPM.nomorSP2D} onChange={(event) => setEditSPM((current) => ({ ...current, nomorSP2D: event.target.value }))} required disabled={isSavingEdit} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="edit-sp2d-date">Tanggal SP2D</Label>
                    <Input id="edit-sp2d-date" type="date" value={editSPM.tanggalSP2D} onChange={(event) => setEditSPM((current) => ({ ...current, tanggalSP2D: event.target.value }))} required disabled={isSavingEdit} />
                  </div>
                </div>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditingRecord(null)} disabled={isSavingEdit}>Batal</Button>
                <Button type="submit" disabled={isSavingEdit}>
                  {isSavingEdit && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Simpan metadata
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deletingRecord}
        onOpenChange={(open) => { if (!open && !isDeleting) setDeletingRecord(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus dokumen?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingRecord
                ? `"${deletingRecord.title}" akan disembunyikan dari daftar aktif. File tetap tersimpan di Google Drive dan dapat dipulihkan.`
                : 'Dokumen akan disembunyikan dari daftar aktif.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmDelete();
              }}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
