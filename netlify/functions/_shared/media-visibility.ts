import type { UploadActor } from "./upload-access";

const MEDIA_KEY_PATTERN = /^\/\.netlify\/functions\/(image-upload|file-upload|audio-upload)\?key=([\da-f-]{36})(?:&name=[^&#]*)?$/i;

export type MediaEndpoint = "image-upload" | "file-upload" | "audio-upload";

function referencesMedia(value: unknown, endpoint: MediaEndpoint, key: string, depth = 0): boolean {
  if (depth > 10 || value === null || typeof value !== "object") {
    if (typeof value !== "string") return false;
    const match = MEDIA_KEY_PATTERN.exec(value);
    return Boolean(match && match[1].toLowerCase() === endpoint && match[2].toLowerCase() === key.toLowerCase());
  }
  if (Array.isArray(value)) {
    return value.some(item => referencesMedia(item, endpoint, key, depth + 1));
  }
  return Object.values(value).some(item => referencesMedia(item, endpoint, key, depth + 1));
}

export function isPubliclyReferencedMedia(state: unknown, endpoint: MediaEndpoint, key: string): boolean {
  if (!state || typeof state !== "object" || Array.isArray(state)) return false;
  return Object.entries(state).some(([field, value]) =>
    field !== "submissions" && referencesMedia(value, endpoint, key));
}

export function isMemberSubmissionMedia(
  state: unknown,
  memberId: string,
  endpoint: MediaEndpoint,
  key: string,
): boolean {
  if (!state || typeof state !== "object" || Array.isArray(state)) return false;
  const submissions = (state as Record<string, unknown>).submissions;
  return Array.isArray(submissions) && submissions.some(submission =>
    Boolean(submission && typeof submission === "object" && !Array.isArray(submission)
      && (submission as Record<string, unknown>).submitterId === memberId
      && referencesMedia(submission, endpoint, key)));
}

export function canAccessMedia(
  actor: UploadActor | null,
  state: unknown,
  ownerMemberId: unknown,
  endpoint: MediaEndpoint,
  key: string,
): boolean {
  if (isPubliclyReferencedMedia(state, endpoint, key) || actor?.type === "admin") return true;
  if (actor?.type !== "member") return false;
  return ownerMemberId === actor.memberId
    || (!ownerMemberId && isMemberSubmissionMedia(state, actor.memberId, endpoint, key));
}
