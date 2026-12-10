import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface MemberCredentialHash {
  version: 1;
  salt: string;
  digest: string;
}

function credentialKey(): Buffer {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Member credentials require a configured admin session secret.");
  }
  return createHmac("sha256", secret).update("basra-member-credential-v1").digest();
}

function digestCredential(memberId: string, salt: string, accessCode: string): Buffer {
  // The deployment secret acts as a pepper; the per-member salt prevents equal codes sharing a digest.
  return createHmac("sha256", credentialKey())
    .update(`${memberId}:${salt}:${accessCode}`)
    .digest();
}

export function isMemberCredentialHash(value: unknown): value is MemberCredentialHash {
  return Boolean(value && typeof value === "object" && !Array.isArray(value)
    && (value as Record<string, unknown>).version === 1
    && typeof (value as Record<string, unknown>).salt === "string"
    && /^[A-Za-z0-9_-]{20,}$/.test((value as Record<string, string>).salt)
    && typeof (value as Record<string, unknown>).digest === "string"
    && /^[A-Za-z0-9_-]{40,}$/.test((value as Record<string, string>).digest));
}

export function hashMemberCredential(memberId: string, accessCode: string): MemberCredentialHash {
  const salt = randomBytes(16).toString("base64url");
  return { version: 1, salt, digest: digestCredential(memberId, salt, accessCode).toString("base64url") };
}

export function verifyMemberCredential(
  memberId: string,
  hash: MemberCredentialHash,
  accessCode: string,
): boolean {
  const expected = digestCredential(memberId, hash.salt, accessCode);
  const actual = Buffer.from(hash.digest, "base64url");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function credentialSessionValue(hash: MemberCredentialHash): string {
  return `member-credential-v1:${hash.salt}:${hash.digest}`;
}

export function legacyCredentialMatches(stored: string, supplied: string): boolean {
  const left = Buffer.from(stored);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}
