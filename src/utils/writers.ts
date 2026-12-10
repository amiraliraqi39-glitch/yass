import type { Writer, WriterGender } from '../types';

const FEMININE_WRITER_TYPES: Record<string, string> = {
  شاعر: 'شاعرة',
  روائي: 'روائية',
  قاص: 'قاصة',
  ناقد: 'ناقدة',
  كاتب: 'كاتبة',
  باحث: 'باحثة',
  مترجم: 'مترجمة',
  مسرحي: 'مسرحية',
};

const INCLUSIVE_WRITER_TYPES: Record<string, string> = {
  شاعر: 'شاعر / شاعرة',
  روائي: 'روائي / روائية',
  قاص: 'قاص / قاصة',
  ناقد: 'ناقد / ناقدة',
  كاتب: 'كاتب / كاتبة',
  باحث: 'باحث / باحثة',
  مترجم: 'مترجم / مترجمة',
  مسرحي: 'مسرحي / مسرحية',
};

export function normalizeWriterName(name: string): string {
  return name.normalize('NFKC')
    .toLocaleLowerCase('ar')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findWriterByName(writers: readonly Writer[], name: string): Writer | undefined {
  const normalizedName = normalizeWriterName(name);
  if (!normalizedName) return undefined;
  return writers.find(writer => normalizeWriterName(writer.name) === normalizedName);
}

export function writerProfilePath(writer: Pick<Writer, 'id'>): string {
  return `/writers/${encodeURIComponent(writer.id)}`;
}

export function writerTypeLabel(type: string, gender?: WriterGender): string {
  if (gender === 'female') return FEMININE_WRITER_TYPES[type] ?? type;
  if (gender === 'male') return type;
  return INCLUSIVE_WRITER_TYPES[type] ?? type;
}

export function writerTypeFilterLabel(type: string): string {
  return INCLUSIVE_WRITER_TYPES[type] ?? type;
}
