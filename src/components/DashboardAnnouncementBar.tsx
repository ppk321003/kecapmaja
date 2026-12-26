import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  AnnouncementTicker,
  type DashboardAnnouncement,
} from "@/components/DashboardAnnouncementTicker";

interface AnnouncementResponse {
  announcements?: DashboardAnnouncement[];
  error?: string;
}

export function DashboardAnnouncementBar({
  showAllAnnouncements,
}: {
  showAllAnnouncements: boolean;
}) {
  const [announcements, setAnnouncements] = useState<DashboardAnnouncement[]>([]);

  useEffect(() => {
    let mounted = true;
    void supabase.functions.invoke<AnnouncementResponse>("dashboard-announcements", {
      body: { action: "list" },
    }).then(({ data, error }) => {
      if (!mounted) return;
      if (error) {
        console.error("[DashboardAnnouncementBar] Gagal memuat pengumuman:", error);
        return;
      }
      if (data?.error) {
        console.error("[DashboardAnnouncementBar] Gagal memuat pengumuman:", data.error);
        return;
      }
      setAnnouncements(data?.announcements ?? []);
    }).catch((error: unknown) => {
      if (mounted) {
        console.error("[DashboardAnnouncementBar] Gagal memuat pengumuman:", error);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  const activeAnnouncements = useMemo(
    () => announcements.filter((announcement) =>
      announcement.is_active
      && (showAllAnnouncements || announcement.icon_key === "alert")
    ),
    [announcements, showAllAnnouncements],
  );

  return <AnnouncementTicker announcements={activeAnnouncements} />;
}
