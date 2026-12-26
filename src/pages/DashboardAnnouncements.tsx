import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  AnnouncementIcon,
  AnnouncementTicker,
  type DashboardAnnouncement,
} from "@/components/DashboardAnnouncementTicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Edit2, Eye, Plus, RefreshCw, Trash2 } from "lucide-react";

interface AnnouncementResponse {
  announcements?: DashboardAnnouncement[];
  announcement?: DashboardAnnouncement;
  deleted?: boolean;
  error?: string;
}

interface AnnouncementDraft {
  id?: string;
  message: string;
  icon_key: string;
  is_active: boolean;
  sort_order: number;
}

const iconOptions = [
  { value: "info", label: "Informasi" },
  { value: "megaphone", label: "Pengumuman" },
  { value: "bell", label: "Notifikasi" },
  { value: "alert", label: "Peringatan" },
  { value: "calendar", label: "Tanggal" },
  { value: "sparkles", label: "Sorotan" },
  { value: "check", label: "Selesai" },
];

const emptyDraft = (): AnnouncementDraft => ({
  message: "",
  icon_key: "info",
  is_active: true,
  sort_order: 0,
});

export default function DashboardAnnouncements() {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<DashboardAnnouncement[]>([]);
  const [draft, setDraft] = useState<AnnouncementDraft>(emptyDraft);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [updatingAnnouncementId, setUpdatingAnnouncementId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const sortedAnnouncements = useMemo(
    () => [...announcements].sort((left, right) =>
      left.sort_order - right.sort_order
      || (left.created_at ?? "").localeCompare(right.created_at ?? "")
    ),
    [announcements],
  );

  const loadAnnouncements = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke<AnnouncementResponse>(
      "dashboard-announcements",
      { body: { action: "list" } },
    );
    if (error) {
      toast.error("Pengumuman tidak dapat dimuat.", { description: error.message });
      setLoading(false);
      return;
    }
    if (data?.error) {
      toast.error("Pengumuman tidak dapat dimuat.", { description: data.error });
      setLoading(false);
      return;
    }
    setAnnouncements(data?.announcements ?? []);
    setLoading(false);
  };

  useEffect(() => {
    void loadAnnouncements();
  }, []);

  const resetDraft = () => {
    setDraft({
      ...emptyDraft(),
      sort_order: announcements.length,
    });
  };

  const handleSave = async () => {
    if (!draft.message.trim()) {
      toast.error("Tuliskan isi pengumuman terlebih dahulu.");
      return;
    }
    if (!user?.sitatanEdgeSessionToken) {
      toast.error("Sesi Administrator tidak tersedia. Silakan keluar lalu masuk kembali.");
      return;
    }

    setSaving(true);
    const announcement = draft.id
      ? draft
      : { ...draft, sort_order: announcements.length };
    const { data, error } = await supabase.functions.invoke<AnnouncementResponse>(
      "dashboard-announcements",
      {
        body: {
          action: "save",
          sessionToken: user.sitatanEdgeSessionToken,
          announcement,
        },
      },
    );
    setSaving(false);

    if (error) {
      toast.error("Pengumuman gagal disimpan.", { description: error.message });
      return;
    }
    if (data?.error || !data?.announcement) {
      toast.error("Pengumuman gagal disimpan.", {
        description: data?.error ?? "Respons penyimpanan tidak valid.",
      });
      return;
    }

    setAnnouncements((current) => {
      const exists = current.some((item) => item.id === data.announcement?.id);
      return exists
        ? current.map((item) => item.id === data.announcement?.id ? data.announcement! : item)
        : [...current, data.announcement!];
    });
    toast.success("Pengumuman berhasil disimpan.");
    resetDraft();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Hapus pengumuman ini?")) return;
    if (!user?.sitatanEdgeSessionToken) {
      toast.error("Sesi Administrator tidak tersedia. Silakan keluar lalu masuk kembali.");
      return;
    }

    const { data, error } = await supabase.functions.invoke<AnnouncementResponse>(
      "dashboard-announcements",
      {
        body: {
          action: "delete",
          sessionToken: user.sitatanEdgeSessionToken,
          announcement: { id },
        },
      },
    );
    if (error || data?.error || !data?.deleted) {
      toast.error("Pengumuman gagal dihapus.", {
        description: error?.message ?? data?.error ?? "Respons penghapusan tidak valid.",
      });
      return;
    }
    setAnnouncements((current) => current.filter((item) => item.id !== id));
    toast.success("Pengumuman berhasil dihapus.");
  };

  const handleToggleActive = async (
    announcement: DashboardAnnouncement,
    isActive: boolean,
  ) => {
    if (isActive === announcement.is_active) return;
    if (!user?.sitatanEdgeSessionToken) {
      toast.error("Sesi Administrator tidak tersedia. Silakan keluar lalu masuk kembali.");
      return;
    }

    setUpdatingAnnouncementId(announcement.id);
    try {
      const { data, error } = await supabase.functions.invoke<AnnouncementResponse>(
        "dashboard-announcements",
        {
          body: {
            action: "save",
            sessionToken: user.sitatanEdgeSessionToken,
            announcement: {
              id: announcement.id,
              message: announcement.message,
              icon_key: announcement.icon_key,
              is_active: isActive,
              sort_order: announcement.sort_order,
            },
          },
        },
      );

      if (error || data?.error || !data?.announcement) {
        toast.error("Status pengumuman gagal diperbarui.", {
          description: error?.message ?? data?.error ?? "Respons penyimpanan tidak valid.",
        });
        return;
      }

      const updatedAnnouncement = data.announcement;
      setAnnouncements((current) => current.map((item) =>
        item.id === updatedAnnouncement.id ? updatedAnnouncement : item
      ));
      setDraft((current) => current.id === updatedAnnouncement.id
        ? { ...current, is_active: updatedAnnouncement.is_active }
        : current
      );
      toast.success(
        updatedAnnouncement.is_active
          ? "Pengumuman diaktifkan."
          : "Pengumuman dinonaktifkan.",
      );
    } catch (error) {
      toast.error("Status pengumuman gagal diperbarui.", {
        description: error instanceof Error ? error.message : "Coba lagi.",
      });
    } finally {
      setUpdatingAnnouncementId(null);
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= sortedAnnouncements.length) return;
    if (!user?.sitatanEdgeSessionToken) {
      toast.error("Sesi Administrator tidak tersedia. Silakan keluar lalu masuk kembali.");
      return;
    }

    const reordered = [...sortedAnnouncements];
    [reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]];
    setReordering(true);

    try {
      const responses = await Promise.all(reordered.map((announcement, sortOrder) =>
        supabase.functions.invoke<AnnouncementResponse>("dashboard-announcements", {
          body: {
            action: "save",
            sessionToken: user.sitatanEdgeSessionToken,
            announcement: {
              id: announcement.id,
              message: announcement.message,
              icon_key: announcement.icon_key,
              is_active: announcement.is_active,
              sort_order: sortOrder,
            },
          },
        })
      ));

      const failed = responses.find(({ data, error }) => error || data?.error);
      if (failed) {
        throw new Error(failed.error?.message ?? failed.data?.error ?? "Urutan gagal disimpan.");
      }

      setAnnouncements(reordered.map((announcement, sortOrder) => ({
        ...announcement,
        sort_order: sortOrder,
      })));
      toast.success("Urutan pengumuman diperbarui.");
    } catch (error) {
      toast.error("Urutan pengumuman gagal disimpan.", {
        description: error instanceof Error ? error.message : "Coba lagi.",
      });
    } finally {
      setReordering(false);
    }
  };

  const editAnnouncement = (announcement: DashboardAnnouncement) => {
    setDraft({
      id: announcement.id,
      message: announcement.message,
      icon_key: announcement.icon_key,
      is_active: announcement.is_active,
      sort_order: announcement.sort_order,
    });
  };

  const previewAnnouncements = useMemo(
    () => {
      const activeAnnouncements = sortedAnnouncements.filter(
        (announcement) => announcement.is_active,
      );
      if (!draft.message.trim()) return activeAnnouncements;

      const previewDraft: DashboardAnnouncement = {
        id: draft.id ?? "preview-draft",
        message: draft.message,
        icon_key: draft.icon_key,
        is_active: true,
        sort_order: draft.id ? draft.sort_order : sortedAnnouncements.length,
      };

      return draft.id
        ? activeAnnouncements.map((announcement) =>
          announcement.id === draft.id ? previewDraft : announcement
        )
        : [...activeAnnouncements, previewDraft];
    },
    [draft, sortedAnnouncements],
  );

  return (
    <div className="min-w-0 max-w-full overflow-x-hidden space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pengumuman Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Kelola pengumuman yang bergantian pada baris pemberitahuan dashboard.
        </p>
      </div>

      {previewOpen && previewAnnouncements.length > 0 && (
        <div className="w-full max-w-full overflow-hidden">
          <AnnouncementTicker
            announcements={previewAnnouncements}
          />
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{draft.id ? "Edit Pengumuman" : "Tambah Pengumuman"}</CardTitle>
          <CardDescription>
            Isi maksimal 500 karakter. Pengumuman baru aktif secara default; statusnya dapat diubah dari daftar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="announcement-message">Isi pengumuman</Label>
            <Textarea
              id="announcement-message"
              value={draft.message}
              onChange={(event) => setDraft((current) => ({
                ...current,
                message: event.target.value,
              }))}
              maxLength={500}
              rows={3}
              placeholder="Contoh: Jadwal layanan akan berubah..."
            />
            <p className="text-xs text-muted-foreground">{draft.message.length}/500 karakter</p>
          </div>

          <div className="space-y-2">
              <Label>Icon</Label>
              <Select
                value={draft.icon_key}
                onValueChange={(value) => setDraft((current) => ({
                  ...current,
                  icon_key: value,
                }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {iconOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <span className="flex items-center gap-2">
                        <AnnouncementIcon iconKey={option.value} />
                        {option.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void handleSave()} disabled={saving}>
              {saving ? "Menyimpan..." : draft.id ? "Simpan Perubahan" : "Tambah Pengumuman"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewOpen((current) => !current)}
            >
              <Eye className="mr-2 h-4 w-4" />
              {previewOpen ? "Tutup Preview" : "Jalankan Preview"}
            </Button>
            {draft.id && (
              <Button type="button" variant="ghost" onClick={resetDraft}>
                Batal Edit
              </Button>
            )}
          </div>

        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Daftar Pengumuman</CardTitle>
            <CardDescription>
              Atur pengumuman mana yang tampil di dashboard dengan sakelar pada setiap baris.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={resetDraft}>
              <Plus className="mr-2 h-4 w-4" />
              Baru
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadAnnouncements()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Muat Ulang
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Memuat pengumuman...</p>
          ) : sortedAnnouncements.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada pengumuman.</p>
          ) : (
            <div className="space-y-3">
              {sortedAnnouncements.map((announcement, index) => (
                <div
                  key={announcement.id}
                  className="flex items-start justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <AnnouncementIcon iconKey={announcement.icon_key} className="mt-1" />
                    <div className="min-w-0">
                      <p className="text-sm">{announcement.message}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <Badge variant={announcement.is_active ? "default" : "secondary"}>
                          {announcement.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                        <Switch
                          checked={announcement.is_active}
                          aria-label={`${announcement.is_active ? "Nonaktifkan" : "Aktifkan"}: ${announcement.message.slice(0, 80)}`}
                          disabled={saving || reordering || updatingAnnouncementId !== null}
                          onCheckedChange={(checked) => {
                            void handleToggleActive(announcement, checked);
                          }}
                        />
                        <span className="text-xs text-muted-foreground">
                          Urutan {announcement.sort_order}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Pindahkan pengumuman ke atas"
                      disabled={reordering || index === 0}
                      onClick={() => void handleReorder(index, -1)}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Pindahkan pengumuman ke bawah"
                      disabled={reordering || index === sortedAnnouncements.length - 1}
                      onClick={() => void handleReorder(index, 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Edit pengumuman"
                      onClick={() => editAnnouncement(announcement)}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Hapus pengumuman"
                      onClick={() => void handleDelete(announcement.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
