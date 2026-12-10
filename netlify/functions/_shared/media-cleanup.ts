import { getStore } from "@netlify/blobs";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const IMAGE_STORE_NAME = `basra-writers-union-${storageContext}-images`;
const FILE_STORE_NAME = `basra-writers-union-${storageContext}-files`;
const AUDIO_STORE_NAME = `basra-writers-union-${storageContext}-audio`;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_DELETES_PER_STORE = 100;
const MEDIA_KEY_PATTERN = /^\/\.netlify\/functions\/(image-upload|file-upload|audio-upload)\?key=([\da-f-]{36})(?:&name=[^&#]*)?$/i;
const UUID_PATTERN = /^[\da-f-]{36}$/i;

export interface MediaCleanupResult {
  deletedImages: number;
  deletedFiles: number;
  deletedAudio: number;
  skippedLegacy: number;
  hasMoreEligible: boolean;
}

function collectReferences(state: unknown): { images: Set<string>; files: Set<string>; audio: Set<string> } {
  const images = new Set<string>();
  const files = new Set<string>();
  const audio = new Set<string>();
  const visit = (value: unknown, depth = 0) => {
    if (depth > 10 || value === null || typeof value !== "object") {
      if (typeof value === "string") {
        const match = MEDIA_KEY_PATTERN.exec(value);
        if (match) {
          const target = match[1] === "image-upload" ? images : match[1] === "audio-upload" ? audio : files;
          target.add(match[2].toLowerCase());
        }
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    for (const item of Object.values(value)) visit(item, depth + 1);
  };
  visit(state);
  return { images, files, audio };
}

export function hasRemovedMediaReferences(previous: unknown, next: unknown): boolean {
  const oldReferences = collectReferences(previous);
  const newReferences = collectReferences(next);
  return [...oldReferences.images].some(key => !newReferences.images.has(key))
    || [...oldReferences.files].some(key => !newReferences.files.has(key))
    || [...oldReferences.audio].some(key => !newReferences.audio.has(key));
}

async function deleteUnreferenced(
  storeName: string,
  referenced: Set<string>,
): Promise<{ deleted: number; skippedLegacy: number; hasMoreEligible: boolean }> {
  const store = getStore(storeName);
  let deleted = 0;
  let skippedLegacy = 0;
  let hasMoreEligible = false;
  const now = Date.now();

  for await (const page of store.list({ paginate: true })) {
    for (const blob of page.blobs) {
      if (!UUID_PATTERN.test(blob.key) || referenced.has(blob.key.toLowerCase())) continue;
      const entry = await store.getWithMetadata(blob.key, { type: "blob" });
      if (!entry) continue;
      const uploadedAt = Number(entry.metadata.uploadedAt);
      if (!Number.isFinite(uploadedAt)) {
        skippedLegacy += 1;
        continue;
      }
      if (now - uploadedAt < RETENTION_MS) continue;
      if (deleted >= MAX_DELETES_PER_STORE) {
        hasMoreEligible = true;
        continue;
      }
      await store.delete(blob.key);
      deleted += 1;
    }
  }

  return { deleted, skippedLegacy, hasMoreEligible };
}

export async function cleanupOrphanedMedia(state: unknown): Promise<MediaCleanupResult> {
  const references = collectReferences(state);
  const [images, files, audio] = await Promise.all([
    deleteUnreferenced(IMAGE_STORE_NAME, references.images),
    deleteUnreferenced(FILE_STORE_NAME, references.files),
    deleteUnreferenced(AUDIO_STORE_NAME, references.audio),
  ]);
  return {
    deletedImages: images.deleted,
    deletedFiles: files.deleted,
    deletedAudio: audio.deleted,
    skippedLegacy: images.skippedLegacy + files.skippedLegacy + audio.skippedLegacy,
    hasMoreEligible: images.hasMoreEligible || files.hasMoreEligible || audio.hasMoreEligible,
  };
}
