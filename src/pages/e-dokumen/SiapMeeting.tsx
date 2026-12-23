import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarCheck, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useSatkerConfigContext } from "@/contexts/SatkerConfigContext";
import { useMitraStatistik, useOrganikBPS } from "@/hooks/use-database";
import { invokeSiapMeetingAppsScript } from "@/lib/e-dokumen-sheets";

interface Participant {
  id: string;
  name: string;
  role: string;
  identity: string;
  unit: string;
  address: string;
  note: string;
  transport: number;
}

interface Meeting {
  id: string;
  revision: number;
  __rowNumber?: number;
  name: string;
  number: string;
  start: string;
  end: string;
  venue: string;
  address: string;
  location: string;
  time: string;
  responsible: string;
  responsibleNip: string;
  organizer: string;
  organizerNip: string;
  ppk: string;
  ppkNip: string;
  notes: string;
  invitationAttachment: string;
  participants: Participant[];
  documents: string[];
  generatedFileId?: string;
  generatedFileName?: string;
  generatedFileUrl?: string;
  generatedAt?: string;
  updatedAt?: string;
  satker?: string;
  satkerName?: string;
}

const OUTPUT_DOCUMENTS = ["Daftar Hadir", "Undangan", "KENDIS", "D-RIIL", "Lampiran LHP"];

const EMPTY_MEETING = (): Meeting => ({
  id: crypto.randomUUID(),
  revision: 0,
  name: "",
  number: "",
  start: "",
  end: "",
  venue: "",
  address: "",
  location: "Kantor",
  time: "",
  responsible: "",
  responsibleNip: "",
  organizer: "",
  organizerNip: "",
  ppk: "",
  ppkNip: "",
  notes: "",
  invitationAttachment: "Surat Undangan Rapat",
  participants: [],
  documents: [...OUTPUT_DOCUMENTS],
  satkerName: "",
});

type MasterOrganik = ReturnType<typeof useOrganikBPS>["data"][number];

function MasterSignatoryField({
  id,
  label,
  name,
  nip,
  people,
  loading,
  onChange,
}: {
  id: string;
  label: string;
  name: string;
  nip: string;
  people: MasterOrganik[];
  loading: boolean;
  onChange: (name: string, nip: string) => void;
}) {
  const options = people
    .filter((person) => person.name.trim())
    .map((person) => ({
      value: person.id,
      label: person.nip ? `${person.name} (${person.nip})` : person.name,
    }));
  const selectedPerson = people.find((person) => person.name === name && person.nip === nip)
    ?? people.find((person) => person.name === name);

  return (
    <div className="space-y-2">
      <Label htmlFor={`${id}-master`}>{label}</Label>
      <Combobox
        id={`${id}-master`}
        options={options}
        value={selectedPerson?.id ?? ""}
        onValueChange={(personId) => {
          const person = people.find((item) => item.id === personId);
          onChange(person?.name ?? "", person?.nip ?? "");
        }}
        placeholder={loading ? "Memuat master Organik..." : "Pilih dari master Organik"}
        searchPlaceholder="Cari nama atau NIP..."
        emptyText="Nama tidak ditemukan pada master Organik."
        disabled={loading || options.length === 0}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          aria-label={`${label} nama`}
          value={name}
          onChange={(event) => onChange(event.target.value, event.target.value === name ? nip : "")}
          placeholder="Nama"
        />
        <Input
          aria-label={`${label} NIP`}
          value={nip}
          onChange={(event) => onChange(name, event.target.value)}
          placeholder="NIP"
        />
      </div>
    </div>
  );
}

export default function SiapMeeting() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const satkerContext = useSatkerConfigContext();
  const { data: organikPeople, loading: organikLoading, error: organikError } = useOrganikBPS();
  const { data: mitraPeople, loading: mitraLoading, error: mitraError } = useMitraStatistik();
  const [databaseSheetId, setDatabaseSheetId] = useState("");
  const [meeting, setMeeting] = useState<Meeting>(EMPTY_MEETING);
  const [busy, setBusy] = useState(false);
  const participantMasterPeople = useMemo(() => [
    ...organikPeople
      .filter((person) => person.name.trim())
      .map((person) => ({
        id: `organik:${person.id}`,
        name: person.name,
        role: person.jabatan,
        identity: person.nip,
        unit: meeting.satkerName || "Organik BPS",
        address: person.kecamatan,
        source: "Organik BPS",
      })),
    ...mitraPeople
      .filter((person) => person.name.trim())
      .map((person) => ({
        id: `mitra:${person.id}`,
        name: person.name,
        role: person.pekerjaan,
        identity: person.nik,
        unit: "Mitra Statistik",
        address: person.kecamatan,
        source: "Mitra Statistik",
      })),
  ], [meeting.satkerName, mitraPeople, organikPeople]);

  useEffect(() => {
    if (!satkerContext || !user?.satker) return;
    setDatabaseSheetId(satkerContext.getUserSatkerSheetId("siapmeeting") || "");
    const config = satkerContext.getUserSatkerConfig();
    setMeeting((current) => ({
      ...current,
      satker: user.satker,
      satkerName: config?.satker_nama || "",
    }));
  }, [satkerContext, user?.satker]);

  const invoke = useCallback(async (action: "save" | "generate" | "ensure-database", payload: Record<string, unknown>) => {
    if (action !== "ensure-database" && !databaseSheetId) {
      throw new Error("Kolom AH (siap_meeting) pada konfigurasi satker belum diisi.");
    }
    if (!user?.satker) throw new Error("Satker login tidak ditemukan.");
    if (!user.sitatanEdgeSessionToken) throw new Error("Sesi Siap Meeting belum tersedia. Keluar lalu masuk kembali.");
    const data = await invokeSiapMeetingAppsScript<Record<string, any>>({
      spreadsheetId: databaseSheetId,
      action,
      satker: user.satker,
      sessionToken: user.sitatanEdgeSessionToken,
      payload,
    });
    if (!data) throw new Error("Apps Script tidak mengembalikan hasil.");
    if (data.error) throw new Error(data.error);
    return data;
  }, [databaseSheetId, user?.satker, user?.sitatanEdgeSessionToken]);

  useEffect(() => {
    if (!satkerContext || !user?.satker || !user?.sitatanEdgeSessionToken || databaseSheetId) return;
    let cancelled = false;
    void invoke("ensure-database", {})
      .then((data) => {
        if (!cancelled && typeof data.spreadsheetId === "string") {
          setDatabaseSheetId(data.spreadsheetId);
          toast.success("Database Siap Meeting satker berhasil disiapkan.");
        }
      })
      .catch((error) => {
        if (!cancelled) toast.error(error instanceof Error ? error.message : "Gagal menyiapkan database Siap Meeting.");
      });
    return () => { cancelled = true; };
  }, [databaseSheetId, invoke, satkerContext, user?.satker, user?.sitatanEdgeSessionToken]);

  const updateMeeting = (patch: Partial<Meeting>) => setMeeting((current) => ({ ...current, ...patch }));
  const updateMeetingName = (name: string) => {
    const activityName = name.trim();
    updateMeeting({
      name,
      invitationAttachment: activityName ? `Surat Undangan ${activityName}` : "Surat Undangan Rapat",
    });
  };
  const updateParticipant = (index: number, patch: Partial<Participant>) =>
    setMeeting((current) => ({
      ...current,
      participants: current.participants.map((participant, i) => i === index ? { ...participant, ...patch } : participant),
    }));

  const addParticipant = () => {
    setMeeting((current) => ({
      ...current,
      participants: [
        ...current.participants,
        { id: crypto.randomUUID(), name: "", role: "", identity: "", unit: "", address: "", note: "", transport: 0 },
      ],
    }));
  };

  const removeParticipant = (index: number) => {
    setMeeting((current) => ({
      ...current,
      participants: current.participants.filter((_, i) => i !== index),
    }));
  };

  const saveMeeting = async () => {
    if (!meeting.name.trim()) return toast.warning("Nama kegiatan wajib diisi.");
    if (!meeting.start) return toast.warning("Tanggal pelaksanaan wajib diisi.");
    if (!meeting.participants.length) return toast.warning("Tambahkan minimal satu peserta.");
    const unnamedParticipant = meeting.participants.findIndex((participant) => !participant.name.trim());
    if (unnamedParticipant !== -1) return toast.warning(`Nama peserta ke-${unnamedParticipant + 1} wajib diisi.`);
    const missingSignatories = [
      ["Pembuat Daftar", meeting.organizer, meeting.organizerNip],
      ["Kepala Kantor/Penanggung jawab", meeting.responsible, meeting.responsibleNip],
      ["Pejabat Pembuat Komitmen", meeting.ppk, meeting.ppkNip],
    ].filter(([, name, nip]) => !String(name || "").trim() || !String(nip || "").trim());
    if (missingSignatories.length) {
      return toast.warning(`Lengkapi nama dan NIP: ${missingSignatories.map(([label]) => label).join(", ")}.`);
    }

    setBusy(true);
    try {
      const saved = await invoke("save", { meeting: { ...meeting, documents: [...OUTPUT_DOCUMENTS] } });
      const savedMeeting = saved.meeting as Meeting | undefined;
      if (!savedMeeting) throw new Error("Apps Script tidak mengembalikan meeting tersimpan.");
      setMeeting(savedMeeting);
      const data = await invoke("generate", { meeting: savedMeeting });
      if (typeof data.webViewLink !== "string" || !data.webViewLink) {
        throw new Error("Tautan file hasil generate tidak diterima.");
      }
      if (typeof data.id !== "string" || typeof data.name !== "string") {
        throw new Error("Informasi file hasil generate tidak lengkap.");
      }
      const recordedOutput = await invoke("save", {
        meeting: {
          ...savedMeeting,
          generatedFileId: data.id,
          generatedFileName: data.name,
          generatedFileUrl: data.webViewLink,
          generatedAt: new Date().toISOString(),
        },
      });
      if (!recordedOutput.meeting) throw new Error("Tautan file berhasil dibuat tetapi tidak dapat direkam.");
      toast.success("Meeting tersimpan dan dokumen berhasil dibuat.");
      navigate("/e-dokumen/buat");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan meeting dan membuat dokumen.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-background pb-16 pt-6">
      <header className="mb-6">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-muted">
            <CalendarCheck className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-3xl font-bold text-red-500">Siap Meeting</h1>
            <p className="text-muted-foreground">Simpan data meeting dan buat dokumen secara otomatis ke Google Drive.</p>
          </div>
        </div>
      </header>

      {!user?.sitatanEdgeSessionToken && (
        <Card className="mb-6 border-destructive">
          <CardContent className="pt-6 text-sm text-destructive">
            {user?.sitatanEdgeSessionPending
              ? "Sedang menyiapkan sesi Siap Meeting..."
              : `${user?.sitatanEdgeSessionError || "Sesi Siap Meeting belum tersedia."} Keluar lalu masuk kembali untuk memperbarui sesi.`}
          </CardContent>
        </Card>
      )}

      {user?.sitatanEdgeSessionToken && !databaseSheetId && (
        <Card className="mb-6 border-destructive">
          <CardContent className="pt-6 text-sm text-destructive">
            Kolom AH (`siap_meeting`) pada konfigurasi satker belum diisi. Data meeting tidak dapat disimpan.
          </CardContent>
        </Card>
      )}

      <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Informasi Meeting</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label>Nama kegiatan *</Label>
                <Input value={meeting.name} onChange={(event) => updateMeetingName(event.target.value)} placeholder="Nama kegiatan atau rapat" />
              </div>
              <div className="space-y-2">
                <Label>Nomor surat tugas</Label>
                <Input value={meeting.number} onChange={(event) => updateMeeting({ number: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Lampiran surat undangan</Label>
                <Input value={meeting.invitationAttachment} onChange={(event) => updateMeeting({ invitationAttachment: event.target.value })} placeholder="Surat Undangan Rapat" />
              </div>
              <div className="space-y-2">
                <Label>Tempat</Label>
                <Input value={meeting.venue} onChange={(event) => updateMeeting({ venue: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Tanggal pelaksanaan *</Label>
                <Input
                  type="date"
                  value={meeting.start}
                  onChange={(event) => updateMeeting({ start: event.target.value, end: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Waktu</Label>
                <Input value={meeting.time} onChange={(event) => updateMeeting({ time: event.target.value })} placeholder="08.00 - 16.00" />
              </div>
              <div className="space-y-2">
                <MasterSignatoryField
                  id="meeting-organizer"
                  label="Pembuat Daftar *"
                  name={meeting.organizer}
                  nip={meeting.organizerNip || ""}
                  people={organikPeople}
                  loading={organikLoading}
                  onChange={(organizer, organizerNip) => updateMeeting({ organizer, organizerNip })}
                />
              </div>
              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                <MasterSignatoryField
                  id="meeting-responsible"
                  label="Kepala Kantor/Penanggung jawab *"
                  name={meeting.responsible}
                  nip={meeting.responsibleNip || ""}
                  people={organikPeople}
                  loading={organikLoading}
                  onChange={(responsible, responsibleNip) => updateMeeting({ responsible, responsibleNip })}
                />
                <MasterSignatoryField
                  id="meeting-ppk"
                  label="Pejabat Pembuat Komitmen *"
                  name={meeting.ppk || ""}
                  nip={meeting.ppkNip || ""}
                  people={organikPeople}
                  loading={organikLoading}
                  onChange={(ppk, ppkNip) => updateMeeting({ ppk, ppkNip })}
                />
                {organikError && <p className="text-sm text-destructive sm:col-span-2">Gagal memuat master Organik: {organikError}</p>}
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Catatan</Label>
                <Textarea value={meeting.notes} onChange={(event) => updateMeeting({ notes: event.target.value })} rows={3} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Peserta ({meeting.participants.length})</CardTitle>
              <Button type="button" variant="outline" size="sm" onClick={addParticipant}>
                <Plus className="mr-2 h-4 w-4" />Tambah peserta
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {meeting.participants.map((participant, index) => {
                const selectedNames = new Set(
                  meeting.participants
                    .filter((_, otherIndex) => otherIndex !== index)
                    .map((selectedParticipant) => selectedParticipant.name.trim().toLocaleLowerCase())
                    .filter(Boolean),
                );
                const availableParticipantOptions = participantMasterPeople
                  .filter((person) => !selectedNames.has(person.name.trim().toLocaleLowerCase()))
                  .map((person) => ({
                    value: person.id,
                    label: person.source === "Mitra Statistik"
                      ? `${person.name} - ${person.address || "Kecamatan belum diisi"}`
                      : `${person.name}${person.identity ? ` (${person.identity})` : ""} · ${person.source}`,
                  }));

                return (
                    <div key={participant.id} className="grid gap-2 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="space-y-2 sm:col-span-2 lg:col-span-6">
                    <Label htmlFor={`meeting-participant-master-${participant.id}`}>Pilih peserta dari Master Organik atau Mitra</Label>
                    <Combobox
                      id={`meeting-participant-master-${participant.id}`}
                      options={availableParticipantOptions}
                      value={participantMasterPeople.find((person) =>
                        person.name === participant.name
                        && person.role === participant.role
                        && person.identity === participant.identity
                        && person.unit === participant.unit
                        && person.address === participant.address,
                      )?.id ?? ""}
                      onValueChange={(id) => {
                        const person = participantMasterPeople.find((item) => item.id === id);
                        if (person) {
                          updateParticipant(index, {
                            name: person.name,
                            role: person.role,
                            identity: person.identity,
                            unit: person.unit,
                            address: person.address,
                          });
                        }
                      }}
                      placeholder={organikLoading || mitraLoading ? "Memuat master Organik dan Mitra..." : "Cari nama atau NIP/NIK..."}
                      searchPlaceholder="Cari nama, NIP/NIK, atau sumber..."
                      emptyText="Nama tidak ditemukan pada master Organik maupun Mitra."
                      disabled={availableParticipantOptions.length === 0}
                    />
                    {organikError && <p className="text-sm text-destructive">Gagal memuat master Organik: {organikError}</p>}
                    {mitraError && <p className="text-sm text-destructive">Gagal memuat master Mitra: {mitraError}</p>}
                  </div>
                  <Input aria-label={`Nama peserta ${index + 1}`} className="lg:col-span-2" placeholder="Nama" value={participant.name} onChange={(event) => updateParticipant(index, { name: event.target.value })} />
                  <Input aria-label={`Jabatan peserta ${index + 1}`} placeholder="Jabatan" value={participant.role} onChange={(event) => updateParticipant(index, { role: event.target.value })} />
                  <Input aria-label={`NIP atau NIK peserta ${index + 1}`} placeholder="NIP/NIK" value={participant.identity} onChange={(event) => updateParticipant(index, { identity: event.target.value })} />
                  <Input aria-label={`Unit peserta ${index + 1}`} placeholder="Unit kerja" value={participant.unit} onChange={(event) => updateParticipant(index, { unit: event.target.value })} />
                  <Input aria-label={`Transport peserta ${index + 1}`} type="number" min="0" placeholder="Transport (Rp)" value={participant.transport || ""} onChange={(event) => updateParticipant(index, { transport: Number(event.target.value) })} />
                  <Button type="button" variant="ghost" size="icon" aria-label={`Hapus peserta ${participant.name || index + 1}`} onClick={() => removeParticipant(index)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                  <Input className="sm:col-span-2 lg:col-span-3" placeholder="Asal kecamatan / asal" value={participant.address} onChange={(event) => updateParticipant(index, { address: event.target.value })} />
                  <Input className="sm:col-span-2 lg:col-span-3" placeholder="Keterangan" value={participant.note} onChange={(event) => updateParticipant(index, { note: event.target.value })} />
                  </div>
                );
              })}
              {!meeting.participants.length && <p className="text-sm text-muted-foreground">Belum ada peserta.</p>}
            </CardContent>
          </Card>
          <div className="flex justify-end">
            <Button type="button" disabled={busy || !databaseSheetId || !user?.sitatanEdgeSessionToken} onClick={saveMeeting}>
              <Save className="mr-2 h-4 w-4" />{busy ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
      </div>
    </main>
  );
}
