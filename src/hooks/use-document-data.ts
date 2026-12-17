import { useQuery } from "@tanstack/react-query";
import { readSheetValues } from "@/lib/sheets-read";
import { getStoredSitatanSessionToken } from "@/lib/sitatan-apps-script";
import type { EDocumentSheetModule } from "@/lib/e-dokumen-sheets";

interface UseDocumentDataProps {
  sheetId: string;
  sheetName: string;
  module: EDocumentSheetModule;
  refetchInterval?: number | false;
}

export function useDocumentData({ sheetId, sheetName, module, refetchInterval }: UseDocumentDataProps) {
  return useQuery({
    queryKey: ["document-data", sheetId, sheetName],
    queryFn: async () => {
      // Dibaca langsung dari Google Sheets (tanpa Supabase)
      const data = await readSheetValues({
        spreadsheetId: sheetId,
        range: sheetName,
        module,
        sessionToken: getStoredSitatanSessionToken(),
        noFallback: true,
      });

      const rows = data?.values || [];
      if (rows.length <= 1) return [];

      const headers = rows[0];
      const items = rows.slice(1).map((row: any[], rowIndex: number) => {
        const obj: any = {};
        headers.forEach((header: string, index: number) => {
          obj[header] = row[index] || "";
        });
        obj.__rowNumber = rowIndex + 2;
        obj.__rawRow = [...row];

        // Fallback untuk sheet yang menyimpan tanggal pengajuan pada kolom L
        // tanpa memiliki header yang sesuai dengan key yang digunakan UI.
        const tanggalPengajuan = obj["Tanggal Pengajuan"] || obj["Tanggal pengajuan"] || row[11];
        if (tanggalPengajuan) {
          obj["Tanggal Pengajuan"] = tanggalPengajuan;
        }

        // Lembur menggunakan kolom D sebagai tanggal surat tugas lembur,
        // sedangkan header sel tersebut tidak memiliki label.
        if (sheetName === "Lembur") {
          const tanggalSuratTugasLembur = obj["Tanggal Surat Tugas Lembur"] || row[3];
          if (tanggalSuratTugasLembur) {
            obj["Tanggal Surat Tugas Lembur"] = tanggalSuratTugasLembur;
          }
        }

        // Surat Keputusan menyimpan nomor SK pada kolom C dengan header no_sk.
        if (sheetName === "SuratKeputusan") {
          const nomorSk = obj["no_sk"] || obj["Nomor SK"] || row[2];
          if (nomorSk) {
            obj["no_sk"] = nomorSk;
          }
        }

        return obj;
      });

      // Remove duplicate IDs - keep only the first occurrence
      const seenIds = new Set<string>();
      return items.filter((item: any) => {
        const id = item.Id || item.id;
        if (!id) return true; // Keep items without ID
        
        const idStr = String(id).trim();
        if (seenIds.has(idStr)) {
          return false; // Skip duplicate
        }
        
        seenIds.add(idStr);
        return true; // Keep first occurrence
      });
    },
    refetchOnWindowFocus: false,
    refetchInterval,
    staleTime: 60000,
  });
}
