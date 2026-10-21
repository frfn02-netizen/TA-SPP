import { Tagihan } from '../tagihan/tagihan.model';

export function classLabel(tagihan: Pick<Tagihan, 'tingkat' | 'jurusan'>): string | null {
  if (tagihan.tingkat && tagihan.jurusan) {
    return `${tagihan.tingkat} ${tagihan.jurusan}`;
  }
  return null;
}

export function semesterLabel(semester: string | null | undefined): string | null {
  if (semester === 'GANJIL') {
    return 'Ganjil';
  }
  if (semester === 'GENAP') {
    return 'Genap';
  }
  return null;
}

export function toNumber(value: number | string | null | undefined): number {
  const numeric = typeof value === 'string' ? Number(value) : value;
  return typeof numeric === 'number' && Number.isFinite(numeric) ? numeric : 0;
}
