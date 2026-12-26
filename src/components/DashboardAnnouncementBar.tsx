import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  AnnouncementTicker,
  type AnnouncementColorScheme,
  type DashboardAnnouncement,
  type DashboardAnnouncementSettings,
} from "@/components/DashboardAnnouncementTicker";
import { isAnnouncementActiveOnDate } from "@/lib/dashboard-announcement-schedule";
import { useJakartaDateKey } from "@/hooks/use-jakarta-date-key";

interface AnnouncementResponse {
  announcements?: DashboardAnnouncement[];
  settings?: DashboardAnnouncementSettings;
  error?: string;
}

export function DashboardAnnouncementBar({
  showAllAnnouncements,
}: {
  showAllAnnouncements: boolean;
}) {
  const [announcements, setAnnouncements] = useState<DashboardAnnouncement[]>([]);
  const [colorScheme, setColorScheme] = useState<AnnouncementColorScheme>("theme");
  const dateKey = useJakartaDateKey();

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
      setColorScheme(data?.settings?.color_scheme ?? "theme");
    }).catch((error: unknown) => {
      if (mounted) {
        console.error("[DashboardAnnouncementBar] Gagal memuat pengumuman:", error);
      }
    });

    const applyUpdatedSettings = (event: Event) => {
      const scheme = (event as CustomEvent<{ color_scheme?: string }>).detail?.color_scheme;
      if (scheme === "theme" || scheme === "yellow" || scheme === "red") {
        setColorScheme(scheme);
      }
    };
    window.addEventListener("dashboard-announcement-settings-changed", applyUpdatedSettings);

    return () => {
      mounted = false;
      window.removeEventListener("dashboard-announcement-settings-changed", applyUpdatedSettings);
    };
  }, []);

  const visibleAnnouncements = useMemo(
    () => announcements.filter((announcement) =>
      isAnnouncementActiveOnDate(announcement, dateKey)
      && (showAllAnnouncements || announcement.icon_key === "alert")
    ),
    [announcements, dateKey, showAllAnnouncements],
  );

  return (
    <AnnouncementTicker
      announcements={visibleAnnouncements}
      colorScheme={showAllAnnouncements ? colorScheme : "red"}
    />
  );
}
