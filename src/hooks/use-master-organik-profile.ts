import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useSatkerConfigContext } from "@/contexts/SatkerConfigContext";
import { readSheetValues } from "@/lib/sheets-read";
import { findMasterOrganikProfile } from "@/lib/master-organik";

export const DEFAULT_MASTER_ORGANIK_SHEET_ID = "1Sj1r_LrYmiUi9ABtjABHGC2bp5GqhVXcjBD9mGCvvtM";

export function useMasterOrganikProfile(enabled = true) {
  const { user } = useAuth();
  const satkerContext = useSatkerConfigContext();
  const configuredSheetId = satkerContext?.getUserSatkerSheetId("masterorganik") ?? "";
  const spreadsheetId = configuredSheetId || (
    user?.satker === "3210" ? DEFAULT_MASTER_ORGANIK_SHEET_ID : ""
  );
  const isConfigLoading = Boolean(satkerContext?.isLoading);
  const query = useQuery({
    queryKey: ["master-organik-profile", spreadsheetId, user?.username],
    enabled: enabled && !isConfigLoading && Boolean(spreadsheetId) && Boolean(user?.username),
    queryFn: async () => {
      if (!spreadsheetId || !user?.username) {
        throw new Error("Sheet Master Organik atau identitas akun tidak tersedia.");
      }

      const [identity, education, photoAndEmail] = await Promise.all([
        readSheetValues({ spreadsheetId, range: "MASTER.ORGANIK!A:I" }),
        readSheetValues({ spreadsheetId, range: "MASTER.ORGANIK!S:S" }),
        readSheetValues({ spreadsheetId, range: "MASTER.ORGANIK!V:W" }),
      ]);

      return findMasterOrganikProfile(
        identity.values,
        education.values,
        photoAndEmail.values,
        user.username,
      );
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return {
    ...query,
    spreadsheetAvailable: Boolean(spreadsheetId),
    isConfigLoading,
  };
}
