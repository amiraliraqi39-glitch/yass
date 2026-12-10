export const DOCUMENT_UPLOAD_FORMATS: Record<string, { label: string; icon: string; mimeTypes: string[] }> = {
  pdf: { label: 'PDF', icon: '📕', mimeTypes: ['application/pdf'] },
  txt: { label: 'TXT', icon: '📄', mimeTypes: ['text/plain'] },
  rtf: { label: 'RTF', icon: '📝', mimeTypes: ['application/rtf', 'text/rtf'] },
  doc: { label: 'DOC', icon: '📝', mimeTypes: ['application/msword'] },
  docx: { label: 'DOCX', icon: '📝', mimeTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'] },
  odt: { label: 'ODT', icon: '📝', mimeTypes: ['application/vnd.oasis.opendocument.text'] },
  epub: { label: 'EPUB', icon: '📚', mimeTypes: ['application/epub+zip'] },
  csv: { label: 'CSV', icon: '📊', mimeTypes: ['text/csv', 'application/vnd.ms-excel'] },
  xlsx: { label: 'XLSX', icon: '📊', mimeTypes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] },
  pptx: { label: 'PPTX', icon: '📊', mimeTypes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'] },
};

export const DOCUMENT_UPLOAD_ACCEPT = Object.keys(DOCUMENT_UPLOAD_FORMATS)
  .map(extension => `.${extension}`)
  .join(',');

export function getFileDisplayInfo(value: string): { name: string; label: string; icon: string } {
  let name = '';
  let isLegacyDocumentEndpoint = false;
  try {
    const url = new URL(value, 'https://files.invalid');
    name = url.searchParams.get('name') ?? url.pathname.split('/').pop() ?? '';
    isLegacyDocumentEndpoint = url.pathname === '/.netlify/functions/file-upload' && !url.searchParams.has('name');
  } catch {
    name = value.split(/[\\/]/).pop() ?? '';
  }

  const extension = isLegacyDocumentEndpoint ? 'pdf' : name.split('.').pop()?.toLowerCase() ?? '';
  const format = DOCUMENT_UPLOAD_FORMATS[extension];
  if (format) return { name: name || `ملف ${format.label}`, label: format.label, icon: format.icon };
  return { name: name || 'ملف', label: 'ملف', icon: '📎' };
}
