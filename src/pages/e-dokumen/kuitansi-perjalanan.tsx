import { generateNextDocumentId, getNextSequenceNumberFromSheet, monthlyPrefix } from "@/utils/document-id";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Layout } from "@/components/Layout";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { Calendar as CalendarIcon, Plus, Trash2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { usePrograms, useKegiatan, useKRO, useRO, useKomponen, useAkun, useOrganikBPS } from "@/hooks/use-database";
import { toast } from "@/hooks/use-toast";
import { KomponenSelect } from "@/components/KomponenSelect";
import { KegiatanSelect } from "@/components/KegiatanSelect";
import { KROSelect } from "@/components/KROSelect";
import { ROSelect } from "@/components/ROSelect";
import { AkunSelect } from "@/components/AkunSelect";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useSatkerConfigContext } from "@/contexts/SatkerConfigContext";
import { useMasterOrganikProfile } from "@/hooks/use-master-organik-profile";
import { formatNumberWithSeparator, parseFormattedNumber } from "@/lib/formatNumber";
import { findOptionIdByName, getDocumentEditState, includeStoredOptions, parseSheetDate, resolveDatabaseCodeByName, sheetRowRange } from "@/lib/e-dokumen-edit";

// Interface for kecamatan details
interface KecamatanDetail {
  id: string;
  nama: string;
  tanggalBerangkat: Date | undefined;
  tanggalKembali: Date | undefined;
}

// Schema validation
const formSchema = z.object({
  jenisPerjalanan: z.string().min(1, "Jenis perjalanan harus dipilih"),
  nomorSuratTugas: z.string().min(1, "Nomor surat tugas harus diisi"),
  tanggalSuratTugas: z.date({
    required_error: "Tanggal surat tugas harus dipilih"
  }),
  namaPelaksana: z.string().min(1, "Nama pelaksana harus dipilih"),
  tujuanPerjalanan: z.string().min(1, "Tujuan perjalanan harus diisi"),
  program: z.string().min(1, "Program harus dipilih"),
  kegiatan: z.string().min(1, "Kegiatan harus dipilih"),
  kro: z.string().min(1, "KRO harus dipilih"),
  ro: z.string().min(1, "RO harus dipilih"),
  komponen: z.string().min(1, "Komponen harus dipilih"),
  akun: z.string().min(1, "Akun harus dipilih"),
  tanggalPengajuan: z.date({
    required_error: "Tanggal pengajuan harus dipilih"
  }),
  kabupatenKota: z.string().optional(),
  namaTempatTujuan: z.string().optional(),
  tanggalBerangkat: z.date().optional(),
  tanggalKembali: z.date().optional(),
  biayaTransport: z.string().optional(),
  biayaBBM: z.string().optional(),
  biayaPenginapan: z.string().optional()
});

type FormValues = z.infer<typeof formSchema>;

const DEFAULT_VALUES: Partial<FormValues> = {
  jenisPerjalanan: "Dalam Kota",
  nomorSuratTugas: "",
  tanggalSuratTugas: undefined,
  namaPelaksana: "",
  tujuanPerjalanan: "",
  program: "",
  kegiatan: "",
  kro: "",
  ro: "",
  komponen: "",
  akun: "",
  tanggalPengajuan: undefined,
  kabupatenKota: "",
  namaTempatTujuan: "",
  tanggalBerangkat: undefined,
  tanggalKembali: undefined,
  biayaTransport: "",
  biayaBBM: "",
  biayaPenginapan: ""
};

// Kecamatan options
const kecamatanOptions = ["Lemahsugih", "Bantarujeg", "Malausma", "Cikijing", "Cingambul", "Talaga", "Banjaran", "Argapura", "Maja", "Majalengka", "Cigasong", "Sukahaji", "Sindang", "Rajagaluh", "Sindangwangi", "Leuwimunding", "Palasah", "Jatiwangi", "Dawuan", "Kasokandel", "Panyingkiran", "Kadipaten", "Kertajati", "Jatitujuh", "Ligung", "Sumberjaya"];

// Constants
const DEFAULT_TARGET_SPREADSHEET_ID = "10Rc_YT8xv_gOnuuRWAQyVEkxfgTOWiTH5lQt3guNAa0"; // Fallback for satker 3210
const DEFAULT_ORGANIK_SHEET_ID = "1Sj1r_LrYmiUi9ABtjABHGC2bp5GqhVXcjBD9mGCvvtM";
const CREATOR_HEADERS = ["Pembuat Daftar", "Username Pembuat"] as const;

const getTargetSheetId = (dynamicId: string | null) => dynamicId || DEFAULT_TARGET_SPREADSHEET_ID;

const ensureCreatorHeaders = async (targetSheetId: string): Promise<void> => {
  const { data, error } = await supabase.functions.invoke<{ values?: string[][] }>("google-sheets", {
    body: {
      spreadsheetId: targetSheetId,
      operation: "read",
      range: "KuitansiPerjalananDinas!BB1:BC1",
    },
  });
  if (error) throw error;

  const currentHeaders = data?.values?.[0] ?? [];
  if (CREATOR_HEADERS.every((header, index) => currentHeaders[index] === header)) return;
  if (currentHeaders.some((header) => String(header ?? "").trim())) {
    throw new Error("Kolom metadata pembuat Kuitansi Perjalanan Dinas sudah digunakan dengan header lain.");
  }

  const { error: writeError } = await supabase.functions.invoke("google-sheets", {
    body: {
      spreadsheetId: targetSheetId,
      operation: "update",
      range: "KuitansiPerjalananDinas!BB1:BC1",
      valueInputOption: "RAW",
      values: [CREATOR_HEADERS],
    },
  });
  if (writeError) throw writeError;
};

// Custom hook untuk submit data
const useSubmitKuitansiToSheets = (targetSheetId: string) => {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitData = async (data: any[], rowNumber?: number) => {
    setIsSubmitting(true);
    try {
      console.log('📤 Submitting kuitansi data to sheets:', data);
      
      const { data: result, error } = await supabase.functions.invoke("google-sheets", {
        body: {
          spreadsheetId: targetSheetId,
          operation: rowNumber ? "update" : "append",
          range: rowNumber
            ? sheetRowRange("KuitansiPerjalananDinas", rowNumber, data.length)
            : "KuitansiPerjalananDinas!A:BC",
          values: [data]
        }
      });

      if (error) {
        console.error('❌ Error submitting kuitansi:', error);
        throw error;
      }

      console.log('✅ Kuitansi submission successful:', result);
      return result;
    } catch (error) {
      console.error('❌ Submission error:', error);
      throw error;
    } finally {
      setIsSubmitting(false);
    }
  };

  return { submitData, isSubmitting };
};

// Format tanggal Indonesia
const formatTanggalIndonesia = (date: Date | null): string => {
  if (!date) return "";
  
  const day = date.getDate();
  const month = date.toLocaleDateString('id-ID', { month: 'long' });
  const year = date.getFullYear();
  
  return `${day} ${month} ${year}`;
};

// Nomor urut berikutnya (terpusat, selalu melanjutkan data yang sudah ada)
const getNextSequenceNumber = async (targetId: string = DEFAULT_TARGET_SPREADSHEET_ID): Promise<number> => {
  return getNextSequenceNumberFromSheet({
    spreadsheetId: targetId,
    sheetName: 'KuitansiPerjalananDinas',
    column: 'A',
  });
};

// Generate ID kuitansi (kui-yymmNNN) dari kolom B
const generateKuitansiId = async (targetId: string = DEFAULT_TARGET_SPREADSHEET_ID): Promise<string> => {
  return generateNextDocumentId({
    spreadsheetId: targetId,
    sheetName: 'KuitansiPerjalananDinas',
    prefix: monthlyPrefix('kui'),
    column: 'B',
  });
};

const KuitansiPerjalananDinas = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: masterProfile } = useMasterOrganikProfile();
  const location = useLocation();
  const editState = useMemo(() => getDocumentEditState(location.state), [location.state]);
  const editApplied = useRef(false);
  const satkerContext = useSatkerConfigContext();
  const targetSheetId = getTargetSheetId(satkerContext?.getUserSatkerSheetId('kuiperjadin'));
  const [kecamatanDetails, setKecamatanDetails] = useState<KecamatanDetail[]>([]);
  const [isLuarKota, setIsLuarKota] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Gunakan hook untuk submit data
  const { submitData, isSubmitting: isSubmitLoading } = useSubmitKuitansiToSheets(targetSheetId);

  // Initialize form
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: DEFAULT_VALUES
  });

  // Watch form values
  const watchedProgram = form.watch("program");
  const watchedKegiatan = form.watch("kegiatan");
  const watchedKRO = form.watch("kro");
  const watchedJenisPerjalanan = form.watch("jenisPerjalanan");

  // Watch for changes in jenisPerjalanan
  useEffect(() => {
    const luarKota = watchedJenisPerjalanan === "Luar Kota";
    setIsLuarKota(luarKota);
    
    // Reset kecamatan details jika beralih ke Luar Kota
    if (luarKota && kecamatanDetails.length > 0) {
      setKecamatanDetails([]);
    }
  }, [watchedJenisPerjalanan, kecamatanDetails.length]);

  // Data fetching hooks
  const { data: programList = [] } = usePrograms();
  const { data: kegiatanList = [] } = useKegiatan(watchedProgram || null);
  const { data: kroList = [] } = useKRO(watchedKegiatan || null);
  const { data: roList = [] } = useRO(watchedKRO || null);
  const { data: komponenList = [] } = useKomponen();
  const { data: akunList = [] } = useAkun();
  const { data: organikData = [], loading: loadingOrganik } = useOrganikBPS();
  const organikList = useMemo(
    () => includeStoredOptions(organikData, editState?.values[4] ? [editState.values[4]] : [], 'legacy-organik'),
    [organikData, editState],
  );

// GANTI bagian name mappings dengan yang ini:

// Create name mappings dengan format yang benar (hanya nama tanpa kode)
const programsMap = Object.fromEntries((programList || []).map(item => {
  const nameOnly = item.name.split(' - ')[1] || item.name; // Ambil bagian setelah " - "
  return [item.id, nameOnly];
}));

const kegiatanMap = Object.fromEntries((kegiatanList || []).map(item => {
  const nameOnly = item.name.split(' - ')[1] || item.name;
  return [item.id, nameOnly];
}));

const kroMap = Object.fromEntries((kroList || []).map(item => {
  const nameOnly = item.name.split(' - ')[1] || item.name;
  return [item.id, nameOnly];
}));

const roMap = Object.fromEntries((roList || []).map(item => {
  const nameOnly = item.name.split(' - ')[1] || item.name;
  return [item.id, nameOnly];
}));

const komponenMap = Object.fromEntries((komponenList || []).map(item => {
  const nameOnly = item.name.split(' - ')[1] || item.name;
  return [item.id, nameOnly];
}));

const akunMap = Object.fromEntries((akunList || []).map(item => {
  const nameOnly = item.name.split(' - ')[1] || item.name;
  return [item.id, nameOnly];
}));

  useEffect(() => {
    if (!editState || editApplied.current || loadingOrganik) return;
    let cancelled = false;
    const values = editState.values;
    void Promise.all([
      resolveDatabaseCodeByName('program', values[11], 2),
      resolveDatabaseCodeByName('kegiatan', values[12], 3),
      resolveDatabaseCodeByName('kro', values[13], 3),
      resolveDatabaseCodeByName('ro', values[14], 3),
      resolveDatabaseCodeByName('komponen', values[15], 2),
      resolveDatabaseCodeByName('akun', values[16], 2),
    ]).then(([program, kegiatan, kro, ro, komponen, akun]) => {
      if (cancelled) return;
      const details: KecamatanDetail[] = Array.from({ length: 10 }, (_, index) => {
        const offset = 21 + index * 3;
        return {
          id: `edit-kecamatan-${index + 1}`,
          nama: String(values[offset] ?? ''),
          tanggalBerangkat: parseSheetDate(values[offset + 1]) ?? undefined,
          tanggalKembali: parseSheetDate(values[offset + 2]) ?? undefined,
        };
      }).filter((detail) => detail.nama || detail.tanggalBerangkat || detail.tanggalKembali);
      form.reset({
        ...DEFAULT_VALUES,
        jenisPerjalanan: String(values[20] ?? 'Dalam Kota'),
        nomorSuratTugas: String(values[2] ?? ''),
        tanggalSuratTugas: parseSheetDate(values[3]) ?? undefined,
        namaPelaksana: String(values[4] ?? ''),
        tujuanPerjalanan: String(values[5] ?? ''),
        kabupatenKota: String(values[6] ?? ''),
        namaTempatTujuan: String(values[7] ?? ''),
        tanggalBerangkat: parseSheetDate(values[8]) ?? undefined,
        tanggalKembali: parseSheetDate(values[9]) ?? undefined,
        tanggalPengajuan: parseSheetDate(values[10]) ?? undefined,
        program,
        kegiatan,
        kro,
        ro,
        komponen,
        akun,
        biayaTransport: String(values[17] ?? ''),
        biayaBBM: String(values[18] ?? ''),
        biayaPenginapan: String(values[19] ?? ''),
      });
      setKecamatanDetails(details);
      editApplied.current = true;
    }).catch((error) => {
      console.error('Gagal memuat kuitansi perjalanan untuk diedit:', error);
      toast({ variant: 'destructive', title: 'Gagal membuka data', description: 'Data kuitansi lama tidak dapat dimuat ke formulir.' });
    });
    return () => { cancelled = true; };
  }, [editState, loadingOrganik, form, toast]);

  // Helper functions
  const formatDateForSheets = (date: Date | undefined): string => {
    if (!date) return "";
    return format(date, "yyyy-MM-dd");
  };

  const formatCurrency = (value: string | undefined): number => {
    if (!value) return 0;
    const numericValue = value.replace(/[^\d]/g, "");
    return parseInt(numericValue) || 0;
  };

  // Fungsi untuk generate array kecamatan sesuai urutan header
  const generateKecamatanArray = (details: KecamatanDetail[]) => {
    const arr = [];
    
    // Generate untuk 10 kecamatan sesuai header
    for (let i = 0; i < 10; i++) {
      const detail = details[i];
      arr.push(
        detail?.nama || "",
        formatDateForSheets(detail?.tanggalBerangkat) || "",
        formatDateForSheets(detail?.tanggalKembali) || ""
      );
    }
    
    return arr;
  };

  // Function to add a new kecamatan detail
  const addKecamatanDetail = () => {
    if (kecamatanDetails.length >= 10) {
      toast({
        variant: "destructive",
        title: "Batas maksimal",
        description: "Maksimal 10 kecamatan dapat ditambahkan"
      });
      return;
    }
    
    setKecamatanDetails(prev => [...prev, {
      id: Math.random().toString(36).substr(2, 9),
      nama: "",
      tanggalBerangkat: undefined,
      tanggalKembali: undefined
    }]);
  };

  // Function to remove a kecamatan detail
  const removeKecamatanDetail = (id: string) => {
    setKecamatanDetails(prev => prev.filter(detail => detail.id !== id));
  };

  // Function to update a kecamatan detail
  const updateKecamatanDetail = (id: string, field: string, value: any) => {
    setKecamatanDetails(prev => prev.map(detail => 
      detail.id === id ? { ...detail, [field]: value } : detail
    ));
  };

  // Form submission handler
  const onSubmit = async (values: FormValues) => {
    try {
      setIsSubmitting(true);

      // Validasi tambahan untuk Dalam Kota
      if (!isLuarKota && kecamatanDetails.length === 0) {
        toast({
          variant: "destructive",
          title: "Validasi gagal",
          description: "Minimal 1 kecamatan harus ditambahkan untuk perjalanan dalam kota"
        });
        setIsSubmitting(false);
        return;
      }

      // Validasi data kecamatan untuk Dalam Kota
      if (!isLuarKota) {
        for (let i = 0; i < kecamatanDetails.length; i++) {
          const detail = kecamatanDetails[i];
          if (!detail.nama || !detail.tanggalBerangkat || !detail.tanggalKembali) {
            toast({
              variant: "destructive",
              title: "Validasi gagal",
              description: `Data kecamatan ${i + 1} belum lengkap. Semua field harus diisi`
            });
            setIsSubmitting(false);
            return;
          }

          if (detail.tanggalBerangkat && detail.tanggalKembali && detail.tanggalBerangkat > detail.tanggalKembali) {
            toast({
              variant: "destructive",
              title: "Validasi tanggal gagal",
              description: `Tanggal kembali harus setelah tanggal berangkat untuk kecamatan ${i + 1}`
            });
            setIsSubmitting(false);
            return;
          }
        }
      }

      // Validasi untuk Luar Kota
      if (isLuarKota) {
        if (!values.kabupatenKota || !values.namaTempatTujuan || !values.tanggalBerangkat || !values.tanggalKembali) {
          toast({
            variant: "destructive",
            title: "Validasi gagal",
            description: "Semua field khusus Luar Kota harus diisi"
          });
          setIsSubmitting(false);
          return;
        }

        if (values.tanggalBerangkat && values.tanggalKembali && values.tanggalBerangkat > values.tanggalKembali) {
          toast({
            variant: "destructive",
            title: "Validasi tanggal gagal",
            description: "Tanggal kembali harus setelah tanggal berangkat"
          });
          setIsSubmitting(false);
          return;
        }
      }

      // Generate nomor urut baru dan ID kuitansi
      const sequenceNumber = editState
        ? Number(editState.values[0]) || 0
        : await getNextSequenceNumber(targetSheetId);
      const kuitansiId = editState
        ? String(editState.values[1] ?? '')
        : await generateKuitansiId(targetSheetId);
      
      // TRANSFORM DATA KE ARRAY SESUAI URUTAN HEADER SPREADSHEET
      const satkerConfig = satkerContext?.getUserSatkerConfig();
      
      const rowData = [
        sequenceNumber, // Kolom 1: No (urut)
        kuitansiId, // Kolom 2: id (kui-yymmxxx)
        values.nomorSuratTugas, // Kolom 4: Nomor Surat Tugas
        formatTanggalIndonesia(values.tanggalSuratTugas), // Kolom 5: Tanggal Surat Tugas
        values.namaPelaksana, // Kolom 6: Pelaksana Perjalanan Dinas
        values.tujuanPerjalanan, // Kolom 7: Tujuan Pelaksanaan Perjalanan Dinas
        values.kabupatenKota || "", // Kolom 8: Kab/Kota Tujuan
        values.namaTempatTujuan || "", // Kolom 9: Nama Tempat Tujuan
        formatTanggalIndonesia(values.tanggalBerangkat), // Kolom 10: Tanggal Berangkat
        formatTanggalIndonesia(values.tanggalKembali), // Kolom 11: Tanggal Kembali
        formatTanggalIndonesia(values.tanggalPengajuan), // Kolom 12: Tanggal Pengajuan
        programsMap[values.program] || values.program, // Kolom 13: Program (hanya nama)
        kegiatanMap[values.kegiatan] || values.kegiatan, // Kolom 14: Kegiatan (hanya nama)
        kroMap[values.kro] || values.kro, // Kolom 15: KRO (hanya nama)
        roMap[values.ro] || values.ro, // Kolom 16: RO (hanya nama)
        komponenMap[values.komponen] || values.komponen, // Kolom 17: Komponen (hanya nama)
        akunMap[values.akun] || values.akun, // Kolom 18: Akun (hanya nama)
        formatCurrency(values.biayaTransport), // Kolom 19: Biaya Transport Kab/Kota Tujuan (PP)
        formatCurrency(values.biayaBBM), // Kolom 20: Biaya Pembelian BBM/Tol (PP)
        formatCurrency(values.biayaPenginapan), // Kolom 21: Biaya Penginapan/Hotel
        values.jenisPerjalanan, // Kolom 22: Jenis Perjalanan Dinas
        // Kolom 23-52: 30 fields untuk kecamatan (10 kecamatan × 3 field)
        ...generateKecamatanArray(kecamatanDetails),
        "", // Kolom 53: Status
        "", // Kolom 54: Link
        editState ? String(editState.values[53] ?? "") : masterProfile?.name || "",
        editState ? String(editState.values[54] ?? "") : user?.username || "",
      ];

      console.log('📋 Final kuitansi data array:', rowData);
      console.log('🔢 Total columns:', rowData.length);
      console.log('🆔 Kuitansi ID:', kuitansiId);

      // SUBMIT DATA
      await ensureCreatorHeaders(targetSheetId);
      await submitData(rowData, editState?.rowNumber);

      toast({
        title: editState ? "Perubahan tersimpan" : "Berhasil",
        description: `Data kuitansi perjalanan dinas berhasil ${editState ? 'diperbarui' : 'disimpan'} (ID: ${kuitansiId})`
      });
      navigate("/e-dokumen/buat");

    } catch (error: any) {
      console.error("Error submitting form:", error);
      toast({
        variant: "destructive",
        title: "Gagal menyimpan data",
        description: error.message || "Terjadi kesalahan saat menyimpan form"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = isSubmitting || isSubmitLoading;

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-orange-600">Kuitansi Perjalanan Dinas</h1>
          <p className="text-sm text-muted-foreground">
            Formulir Kuitansi Perjalanan Dinas
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <Card>
              <CardContent className="p-6 space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Jenis Perjalanan Dinas */}
                  <FormField 
                    control={form.control} 
                    name="jenisPerjalanan" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Jenis Perjalanan Dinas</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Pilih jenis perjalanan dinas" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Dalam Kota">Dalam Kota</SelectItem>
                            <SelectItem value="Luar Kota">Luar Kota</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Nomor Surat Tugas */}
                  <FormField 
                    control={form.control} 
                    name="nomorSuratTugas" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nomor Surat Tugas</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Masukkan nomor surat tugas" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Tanggal Surat Tugas */}
                  <FormField 
                    control={form.control} 
                    name="tanggalSuratTugas" 
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Tanggal Surat Tugas</FormLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button 
                                variant="outline" 
                                className={cn("w-full pl-3 text-left font-normal", !field.value && "text-muted-foreground")}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {field.value ? format(field.value, "PPP") : <span>Pilih tanggal</span>}
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar 
                              mode="single" 
                              selected={field.value} 
                              onSelect={field.onChange} 
                              initialFocus 
                            />
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Nama Pelaksana Perjalanan Dinas */}
                  <FormField 
                    control={form.control} 
                    name="namaPelaksana" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nama Pelaksana</FormLabel>
                        <Select 
                          onValueChange={field.onChange} 
                          value={field.value}
                          disabled={loadingOrganik}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder={loadingOrganik ? "Memuat data..." : "Pilih pelaksana"} />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {organikList.map(organik => (
                              <SelectItem key={organik.nip} value={organik.name}>
                                {organik.name} - {organik.jabatan}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Tujuan Pelaksanaan Perjalanan Dinas */}
                  <FormField 
                    control={form.control} 
                    name="tujuanPerjalanan" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tujuan Pelaksanaan</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Masukkan tujuan pelaksanaan" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Program */}
                  <FormField 
                    control={form.control} 
                    name="program" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Program</FormLabel>
                        <Select 
                          onValueChange={(value) => {
                            field.onChange(value);
                            form.setValue("kegiatan", "");
                            form.setValue("kro", "");
                            form.setValue("ro", "");
                          }} 
                          value={field.value}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Pilih program" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {programList.map(program => {
                              const displayName = program.name.split(' - ')[1] || program.name;
                              return (
                                <SelectItem key={program.id} value={program.id}>
                                  {displayName}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Kegiatan */}
                  <FormField 
                    control={form.control} 
                    name="kegiatan" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Kegiatan</FormLabel>
                        <KegiatanSelect 
                          value={field.value} 
                          onValueChange={(value) => {
                            field.onChange(value);
                            form.setValue("kro", "");
                            form.setValue("ro", "");
                          }} 
                          programId={watchedProgram} 
                        />
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* KRO */}
                  <FormField 
                    control={form.control} 
                    name="kro" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>KRO</FormLabel>
                        <KROSelect 
                          value={field.value} 
                          onValueChange={(value) => {
                            field.onChange(value);
                            form.setValue("ro", "");
                          }} 
                          kegiatanId={watchedKegiatan} 
                        />
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* RO */}
                  <FormField 
                    control={form.control} 
                    name="ro" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>RO</FormLabel>
                        <ROSelect 
                          value={field.value} 
                          onValueChange={field.onChange} 
                          kroId={watchedKRO} 
                        />
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Komponen */}
                  <FormField 
                    control={form.control} 
                    name="komponen" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Komponen</FormLabel>
                        <KomponenSelect 
                          value={field.value} 
                          onValueChange={field.onChange} 
                        />
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Akun */}
                  <FormField 
                    control={form.control} 
                    name="akun" 
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Akun</FormLabel>
                        <AkunSelect 
                          value={field.value} 
                          onValueChange={field.onChange} 
                        />
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Tanggal Pengajuan */}
                  <FormField 
                    control={form.control} 
                    name="tanggalPengajuan" 
                    render={({ field }) => (
                      <FormItem className="flex flex-col">
                        <FormLabel>Tanggal Pengajuan</FormLabel>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button 
                                variant="outline" 
                                className={cn("w-full pl-3 text-left font-normal", !field.value && "text-muted-foreground")}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {field.value ? format(field.value, "PPP") : <span>Pilih tanggal</span>}
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar 
                              mode="single" 
                              selected={field.value} 
                              onSelect={field.onChange} 
                              initialFocus 
                            />
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )} 
                  />

                  {/* Fields for Luar Kota */}
                  {isLuarKota && (
                    <>
                      {/* Kabupaten/Kota Tujuan */}
                      <FormField 
                        control={form.control} 
                        name="kabupatenKota" 
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Kabupaten/Kota Tujuan *</FormLabel>
                            <FormControl>
                              <Input {...field} placeholder="Masukkan kabupaten/kota tujuan" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} 
                      />

                      {/* Nama Tempat Tujuan */}
                      <FormField 
                        control={form.control} 
                        name="namaTempatTujuan" 
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Nama Tempat Tujuan *</FormLabel>
                            <FormControl>
                              <Input {...field} placeholder="Masukkan nama tempat tujuan" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} 
                      />

                      {/* Tanggal Berangkat */}
                      <FormField 
                        control={form.control} 
                        name="tanggalBerangkat" 
                        render={({ field }) => (
                          <FormItem className="flex flex-col">
                            <FormLabel>Tanggal Berangkat *</FormLabel>
                            <Popover>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button 
                                    variant="outline" 
                                    className={cn("w-full pl-3 text-left font-normal", !field.value && "text-muted-foreground")}
                                  >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {field.value ? format(field.value, "PPP") : <span>Pilih tanggal</span>}
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-0" align="start">
                                <Calendar 
                                  mode="single" 
                                  selected={field.value} 
                                  onSelect={field.onChange} 
                                  initialFocus 
                                />
                              </PopoverContent>
                            </Popover>
                            <FormMessage />
                          </FormItem>
                        )} 
                      />

                      {/* Tanggal Kembali */}
                      <FormField 
                        control={form.control} 
                        name="tanggalKembali" 
                        render={({ field }) => (
                          <FormItem className="flex flex-col">
                            <FormLabel>Tanggal Kembali *</FormLabel>
                            <Popover>
                              <PopoverTrigger asChild>
                                <FormControl>
                                  <Button 
                                    variant="outline" 
                                    className={cn("w-full pl-3 text-left font-normal", !field.value && "text-muted-foreground")}
                                  >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {field.value ? format(field.value, "PPP") : <span>Pilih tanggal</span>}
                                  </Button>
                                </FormControl>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-0" align="start">
                                <Calendar 
                                  mode="single" 
                                  selected={field.value} 
                                  onSelect={field.onChange} 
                                  initialFocus 
                                />
                              </PopoverContent>
                            </Popover>
                            <FormMessage />
                          </FormItem>
                        )} 
                      />

                      {/* Biaya Transport */}
                      <FormField 
                        control={form.control} 
                        name="biayaTransport" 
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Biaya Transport Kab/Kota Tujuan (PP)</FormLabel>
                            <FormControl>
                              <Input 
                                type="text" 
                                placeholder="0" 
                                value={formatNumberWithSeparator(field.value || "")}
                                onChange={(e) => {
                                  const value = parseFormattedNumber(e.target.value);
                                  field.onChange(value);
                                }}
                                className="text-right"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} 
                      />

                      {/* Biaya BBM/Tol */}
                      <FormField 
                        control={form.control} 
                        name="biayaBBM" 
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Biaya Pembelian BBM/Tol (PP)</FormLabel>
                            <FormControl>
                              <Input 
                                type="text" 
                                placeholder="0" 
                                value={formatNumberWithSeparator(field.value || "")}
                                onChange={(e) => {
                                  const value = parseFormattedNumber(e.target.value);
                                  field.onChange(value);
                                }}
                                className="text-right"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} 
                      />

                      {/* Biaya Penginapan/Hotel */}
                      <FormField 
                        control={form.control} 
                        name="biayaPenginapan" 
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Biaya Penginapan/Hotel</FormLabel>
                            <FormControl>
                              <Input 
                                type="text" 
                                placeholder="0" 
                                value={formatNumberWithSeparator(field.value || "")}
                                onChange={(e) => {
                                  const value = parseFormattedNumber(e.target.value);
                                  field.onChange(value);
                                }}
                                className="text-right"
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} 
                      />
                    </>
                  )}
                </div>

                {/* Kecamatan Details Section (for "Dalam Kota") */}
                {!isLuarKota && (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center">
                      <h3 className="text-lg font-medium">Detail Kecamatan</h3>
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        onClick={addKecamatanDetail}
                        disabled={kecamatanDetails.length >= 10}
                      >
                        <Plus className="h-4 w-4 mr-2" /> 
                        Tambah Kecamatan
                      </Button>
                    </div>

                    {kecamatanDetails.length > 0 ? (
                      <div className="space-y-4">
                        {kecamatanDetails.map((detail, index) => (
                          <Card key={detail.id} className="overflow-hidden">
                            <CardContent className="p-4 space-y-4">
                              <div className="flex justify-between items-center">
                                <h4 className="font-medium text-base">
                                  Kecamatan (terjauh) {index + 1}
                                </h4>
                                <Button 
                                  variant="ghost" 
                                  size="icon" 
                                  onClick={() => removeKecamatanDetail(detail.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                              
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-2">
                                  <Label>Nama Kecamatan *</Label>
                                  <Select 
                                    value={detail.nama} 
                                    onValueChange={(value) => updateKecamatanDetail(detail.id, 'nama', value)}
                                  >
                                    <SelectTrigger>
                                      <SelectValue placeholder="Pilih kecamatan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {kecamatanOptions.map(kec => (
                                        <SelectItem key={kec} value={kec}>
                                          {kec}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                
                                <div className="space-y-2">
                                  <Label>Tanggal Berangkat *</Label>
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button 
                                        variant="outline" 
                                        className={cn("w-full pl-3 text-left font-normal", !detail.tanggalBerangkat && "text-muted-foreground")}
                                      >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {detail.tanggalBerangkat ? format(detail.tanggalBerangkat, "PPP") : <span>Pilih tanggal</span>}
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                      <Calendar 
                                        mode="single" 
                                        selected={detail.tanggalBerangkat} 
                                        onSelect={(date) => updateKecamatanDetail(detail.id, 'tanggalBerangkat', date)} 
                                        initialFocus 
                                      />
                                    </PopoverContent>
                                  </Popover>
                                </div>
                                
                                <div className="space-y-2">
                                  <Label>Tanggal Kembali *</Label>
                                  <Popover>
                                    <PopoverTrigger asChild>
                                      <Button 
                                        variant="outline" 
                                        className={cn("w-full pl-3 text-left font-normal", !detail.tanggalKembali && "text-muted-foreground")}
                                      >
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {detail.tanggalKembali ? format(detail.tanggalKembali, "PPP") : <span>Pilih tanggal</span>}
                                      </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                      <Calendar 
                                        mode="single" 
                                        selected={detail.tanggalKembali} 
                                        onSelect={(date) => updateKecamatanDetail(detail.id, 'tanggalKembali', date)} 
                                        initialFocus 
                                      />
                                    </PopoverContent>
                                  </Popover>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    ) : (
                      <div className="border border-dashed rounded-lg p-6 flex flex-col items-center justify-center text-center text-muted-foreground">
                        <p>Belum ada data kecamatan</p>
                        <p className="text-sm">Klik tombol di atas untuk menambahkan data kecamatan</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Submit Buttons */}
                <div className="flex space-x-4 pt-4">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => navigate("/e-dokumen/buat")}
                  disabled={isLoading}
                >
                  Batal
                </Button>
                <Button 
                  type="submit" 
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    "Simpan Dokumen"
                  )}
                </Button>
              </div>
              </CardContent>
            </Card>
          </form>
        </Form>
      </div>
    </Layout>
  );
};

export default KuitansiPerjalananDinas;