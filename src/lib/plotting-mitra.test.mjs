import { expect, test } from 'bun:test';
import { defaultPlottingYear, jenisPekerjaanSpk, plottingYearOptions } from './plotting-mitra.ts';

test('SPK-BAST stores the full field-work title for each plotting task type', () => {
  expect(jenisPekerjaanSpk('Pendataan')).toBe('Petugas Pendataan Lapangan');
  expect(jenisPekerjaanSpk('Pemeriksaan')).toBe('Petugas Pemeriksaan Lapangan');
  expect(jenisPekerjaanSpk('Pengolahan')).toBe('Petugas Pengolahan');
});

test('plotting year options start in 2027 and extend through the current year after 2030', () => {
  expect(plottingYearOptions(2026)).toEqual([2027, 2028, 2029, 2030]);
  expect(plottingYearOptions(2031)).toEqual([2027, 2028, 2029, 2030, 2031]);
  expect(defaultPlottingYear(2026)).toBe(2027);
  expect(defaultPlottingYear(2031)).toBe(2031);
});