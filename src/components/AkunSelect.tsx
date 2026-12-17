import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAkun } from "@/hooks/use-database";

interface AkunSelectProps {
  value: string;
  onValueChange?: (value: string) => void;
  onChange?: (value: string) => void;
  disabled?: boolean;
}

export const AkunSelect = ({ value, onValueChange, onChange, disabled }: AkunSelectProps) => {
  const { data, loading, error } = useAkun();

  const handleValueChange = (newValue: string) => {
    if (onValueChange) onValueChange(newValue);
    if (onChange) onChange(newValue);
  };

  return (
    <Select value={value} onValueChange={handleValueChange} disabled={disabled || loading}>
      <SelectTrigger>
        <SelectValue placeholder={loading ? "Memuat..." : error ? "Akun gagal dimuat" : "Pilih Akun"} />
      </SelectTrigger>
      <SelectContent className="bg-background z-50">
        {data.map((item, index) => {
          const itemId = item.id || item.kode || `akun-${index}`;
          return (
            <SelectItem key={itemId} value={itemId}>
              {item.kode} - {item.akun}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
};
