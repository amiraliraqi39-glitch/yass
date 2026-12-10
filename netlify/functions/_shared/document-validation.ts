const FILE_FORMATS: Record<string, { contentType: string; acceptedTypes: string[] }> = {
  pdf: { contentType: "application/pdf", acceptedTypes: ["application/pdf"] },
  txt: { contentType: "text/plain", acceptedTypes: ["text/plain"] },
  rtf: { contentType: "application/rtf", acceptedTypes: ["application/rtf", "text/rtf"] },
  doc: { contentType: "application/msword", acceptedTypes: ["application/msword"] },
  docx: {
    contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    acceptedTypes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  },
  odt: { contentType: "application/vnd.oasis.opendocument.text", acceptedTypes: ["application/vnd.oasis.opendocument.text"] },
  epub: { contentType: "application/epub+zip", acceptedTypes: ["application/epub+zip"] },
  csv: { contentType: "text/csv", acceptedTypes: ["text/csv", "application/vnd.ms-excel"] },
  xlsx: {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    acceptedTypes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  },
  pptx: {
    contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    acceptedTypes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  },
};

export function identifyDocumentType(fileName: string, declaredType: string) {
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  const format = FILE_FORMATS[extension];
  if (!format || !format.acceptedTypes.includes(declaredType.toLowerCase())) return null;
  return { extension, contentType: format.contentType };
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

function isTextFile(bytes: Uint8Array): boolean {
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

export function matchesDocumentSignature(extension: string, bytes: Uint8Array): boolean {
  if (extension === "pdf") return new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-";
  if (extension === "doc") return startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  if (extension === "rtf") return new TextDecoder().decode(bytes.subarray(0, 5)) === "{\\rtf";
  if (extension === "txt" || extension === "csv") return isTextFile(bytes);
  if (["docx", "odt", "epub", "xlsx", "pptx"].includes(extension)) {
    return startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]);
  }
  return false;
}
