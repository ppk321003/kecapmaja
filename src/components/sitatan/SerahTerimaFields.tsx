import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type {
  SitatanBastBMNItem,
  SitatanBastFormData,
  SitatanBastPersediaanItem,
} from '@/lib/sitatan';

interface SerahTerimaFieldsProps {
  data: SitatanBastFormData;
  onChange: (data: SitatanBastFormData) => void;
  organikPeople: Array<{ id: string; name: string; nip: string; jabatan: string }>;
  organikLoading: boolean;
  organikError: string;
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label} <span className="text-destructive">*</span></Label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required
      />
    </div>
  );
}

function ItemTableHeader({ columns }: { columns: string[] }) {
  return (
    <div className="grid min-w-[700px] grid-cols-4 gap-2 border-b bg-muted/50 p-2 text-xs font-semibold">
      {columns.map((column) => <span key={column}>{column}</span>)}
    </div>
  );
}

function OrganikPicker({
  id,
  name,
  nip,
  people = [],
  loading,
  onSelect,
}: {
  id: string;
  name: string;
  nip: string;
  people: SerahTerimaFieldsProps['organikPeople'];
  loading: boolean;
  onSelect: (person: SerahTerimaFieldsProps['organikPeople'][number]) => void;
}) {
  const options = people
    .filter((person) => person.name.trim())
    .map((person) => ({
      value: person.id,
      label: person.nip ? `${person.name} (${person.nip})` : person.name,
    }));
  const selectedPerson = people.find((person) => person.name === name && person.nip === nip);

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Pilih dari Master Organik</Label>
      <Combobox
        id={id}
        options={options}
        value={selectedPerson?.id ?? ''}
        onValueChange={(personId) => {
          const person = people.find((item) => item.id === personId);
          if (person) onSelect(person);
        }}
        placeholder={loading ? 'Memuat master Organik...' : 'Pilih nama pegawai'}
        searchPlaceholder="Cari nama atau NIP..."
        emptyText="Nama tidak ditemukan pada master Organik."
        disabled={loading || options.length === 0}
      />
      {!loading && options.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Master Organik belum berisi pilihan; kolom di bawah tetap dapat diisi manual.
        </p>
      )}
    </div>
  );
}

export function SerahTerimaFields({
  data,
  onChange,
  organikPeople,
  organikLoading,
  organikError,
}: SerahTerimaFieldsProps) {
  const updatePersediaan = (patch: Partial<typeof data.persediaan>) => {
    onChange({ ...data, persediaan: { ...data.persediaan, ...patch } });
  };
  const updateBMN = (patch: Partial<typeof data.bmn>) => {
    onChange({ ...data, bmn: { ...data.bmn, ...patch } });
  };
  const updatePersediaanItem = (
    index: number,
    field: keyof SitatanBastPersediaanItem,
    value: string,
  ) => {
    updatePersediaan({
      items: data.persediaan.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item),
    });
  };
  const updateBMNItem = (
    index: number,
    field: keyof SitatanBastBMNItem,
    value: string,
  ) => {
    updateBMN({
      items: data.bmn.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item),
    });
  };

  return (
    <div className="space-y-4 sm:col-span-2">
      <div className="space-y-2">
        <Label>Formulir Serah Terima</Label>
        <Tabs
          value={data.formType}
          onValueChange={(value) => {
            if (value === 'Persediaan' || value === 'BMN') {
              onChange({ ...data, formType: value });
            }
          }}
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="Persediaan">Barang Persediaan</TabsTrigger>
            <TabsTrigger value="BMN">Barang Milik Negara (BMN)</TabsTrigger>
          </TabsList>

          <TabsContent value="Persediaan" className="space-y-4 pt-3">
            {organikError && <p className="text-sm text-destructive">Gagal memuat master Organik: {organikError}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-3 rounded-md border p-3">
              <OrganikPicker
                id="bast-persediaan-pihak1-master"
                name={data.persediaan.pihak1Nama}
                nip={data.persediaan.pihak1Nip}
                people={organikPeople}
                loading={organikLoading}
                onSelect={(person) => updatePersediaan({
                  pihak1Nama: person.name,
                  pihak1Nip: person.nip,
                  pihak1Jabatan: person.jabatan,
                })}
              />
              <TextField id="bast-persediaan-pihak1-nama" label="Nama Pihak Pertama" value={data.persediaan.pihak1Nama} onChange={(value) => updatePersediaan({ pihak1Nama: value })} />
              <TextField id="bast-persediaan-pihak1-nip" label="NIP Pihak Pertama" value={data.persediaan.pihak1Nip} onChange={(value) => updatePersediaan({ pihak1Nip: value })} />
              <TextField id="bast-persediaan-pihak1-jabatan" label="Jabatan Pihak Pertama" value={data.persediaan.pihak1Jabatan} onChange={(value) => updatePersediaan({ pihak1Jabatan: value })} />
            </div>
            <div className="space-y-3 rounded-md border p-3">
              <OrganikPicker
                id="bast-persediaan-pihak2-master"
                name={data.persediaan.pihak2Nama}
                nip={data.persediaan.pihak2Nip}
                people={organikPeople}
                loading={organikLoading}
                onSelect={(person) => updatePersediaan({
                  pihak2Nama: person.name,
                  pihak2Nip: person.nip,
                  pihak2Jabatan: person.jabatan,
                })}
              />
              <TextField id="bast-persediaan-pihak2-nama" label="Nama Pihak Kedua" value={data.persediaan.pihak2Nama} onChange={(value) => updatePersediaan({ pihak2Nama: value })} />
              <TextField id="bast-persediaan-pihak2-nip" label="NIP Pihak Kedua" value={data.persediaan.pihak2Nip} onChange={(value) => updatePersediaan({ pihak2Nip: value })} />
              <TextField id="bast-persediaan-pihak2-jabatan" label="Jabatan Pihak Kedua" value={data.persediaan.pihak2Jabatan} onChange={(value) => updatePersediaan({ pihak2Jabatan: value })} />
            </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">Daftar barang persediaan</p>
                  <p className="text-xs text-muted-foreground">Satu baris di formulir menjadi satu baris pada tabel dokumen.</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => updatePersediaan({
                    items: [...data.persediaan.items, { namaBarang: '', kodeBarang: '', satuan: '', volume: '' }],
                  })}
                >
                  <Plus className="mr-1 h-4 w-4" /> Tambah Barang
                </Button>
              </div>
              <div className="overflow-x-auto rounded-md border">
                <ItemTableHeader columns={['Nama Barang', 'Kode Barang', 'Satuan', 'Vol (unit)']} />
                <div className="min-w-[700px] divide-y">
                  {data.persediaan.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-4 items-center gap-2 p-2">
                      <Input aria-label={`Nama barang ${index + 1}`} value={item.namaBarang} onChange={(event) => updatePersediaanItem(index, 'namaBarang', event.target.value)} />
                      <Input aria-label={`Kode barang ${index + 1}`} value={item.kodeBarang} onChange={(event) => updatePersediaanItem(index, 'kodeBarang', event.target.value)} />
                      <Input aria-label={`Satuan barang ${index + 1}`} value={item.satuan} onChange={(event) => updatePersediaanItem(index, 'satuan', event.target.value)} />
                      <div className="flex items-center gap-2">
                        <Input aria-label={`Volume barang ${index + 1}`} value={item.volume} onChange={(event) => updatePersediaanItem(index, 'volume', event.target.value)} />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Hapus barang ${index + 1}`}
                          disabled={data.persediaan.items.length === 1}
                          onClick={() => updatePersediaan({
                            items: data.persediaan.items.filter((_, itemIndex) => itemIndex !== index),
                          })}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="BMN" className="space-y-4 pt-3">
            {organikError && <p className="text-sm text-destructive">Gagal memuat master Organik: {organikError}</p>}
            <div className="space-y-3 rounded-md border p-3">
              <OrganikPicker
                id="bast-bmn-pihak2-master"
                name={data.bmn.pihak2Nama}
                nip={data.bmn.pihak2Nip}
                people={organikPeople}
                loading={organikLoading}
                onSelect={(person) => updateBMN({
                  pihak2Nama: person.name,
                  pihak2Nip: person.nip,
                  pihak2Jabatan: person.jabatan,
                })}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField id="bast-bmn-pihak2-nama" label="Nama Pihak Kedua" value={data.bmn.pihak2Nama} onChange={(value) => updateBMN({ pihak2Nama: value })} />
                <TextField id="bast-bmn-pihak2-nip" label="NIP Pihak Kedua" value={data.bmn.pihak2Nip} onChange={(value) => updateBMN({ pihak2Nip: value })} />
                <TextField id="bast-bmn-pihak2-jabatan" label="Jabatan Pihak Kedua" value={data.bmn.pihak2Jabatan} onChange={(value) => updateBMN({ pihak2Jabatan: value })} />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">Daftar barang milik negara</p>
                  <p className="text-xs text-muted-foreground">Satu baris di formulir menjadi satu baris pada tabel dokumen.</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => updateBMN({
                    items: [...data.bmn.items, { jenisBarang: '', merk: '', type: '', tahunPerolehan: '', nup: '' }],
                  })}
                >
                  <Plus className="mr-1 h-4 w-4" /> Tambah Barang
                </Button>
              </div>
              <div className="overflow-x-auto rounded-md border">
                <div className="grid min-w-[900px] grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1fr] gap-2 border-b bg-muted/50 p-2 text-xs font-semibold">
                  {['Jenis / Kode Barang', 'Merk', 'Type', 'Tahun Perolehan', 'NUP', 'Aksi'].map((column) => <span key={column}>{column}</span>)}
                </div>
                <div className="min-w-[900px] divide-y">
                  {data.bmn.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-[1.4fr_1fr_1fr_1fr_1fr_1fr] items-center gap-2 p-2">
                      <Input aria-label={`Jenis atau kode BMN ${index + 1}`} value={item.jenisBarang} onChange={(event) => updateBMNItem(index, 'jenisBarang', event.target.value)} />
                      <Input aria-label={`Merk BMN ${index + 1}`} value={item.merk} onChange={(event) => updateBMNItem(index, 'merk', event.target.value)} />
                      <Input aria-label={`Type BMN ${index + 1}`} value={item.type} onChange={(event) => updateBMNItem(index, 'type', event.target.value)} />
                      <Input aria-label={`Tahun perolehan BMN ${index + 1}`} value={item.tahunPerolehan} onChange={(event) => updateBMNItem(index, 'tahunPerolehan', event.target.value)} />
                      <Input aria-label={`NUP BMN ${index + 1}`} value={item.nup} onChange={(event) => updateBMNItem(index, 'nup', event.target.value)} />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Hapus barang BMN ${index + 1}`}
                        disabled={data.bmn.items.length === 1}
                        onClick={() => updateBMN({
                          items: data.bmn.items.filter((_, itemIndex) => itemIndex !== index),
                        })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
