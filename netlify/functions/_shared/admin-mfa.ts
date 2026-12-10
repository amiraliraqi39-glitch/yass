import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { getStore } from "@netlify/blobs";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const MFA_SECRET_KEY = "admin-mfa-secret";
const PENDING_MFA_KEY = "admin-mfa-pending";
const MFA_RECOVERY_CODES_KEY = "admin-mfa-recovery-codes";
const PENDING_MFA_TTL_MS = 10 * 60 * 1000;
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_CODE_COUNT = 10;

function getMfaStore() {
  return getStore(`basra-writers-union-${storageContext}`);
}

interface PendingMfaRecord {
  encryptedSecret: string;
  encryptedRecoveryCodes: string;
  expiresAt: number;
}

export type AdminMfaSecret =
  | { status: "missing" }
  | { status: "enabled"; secret: string }
  | { status: "unavailable" };

function getEncryptionKey(): Buffer | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32
    ? createHash("sha256").update(`admin-mfa-encryption:${secret}`).digest()
    : null;
}

function encryptSecret(secret: string): string {
  const key = getEncryptionKey();
  if (!key) throw new Error("Admin MFA requires a configured session secret.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(value => value.toString("base64url")).join(".");
}

function decryptSecret(value: string): string | null {
  const key = getEncryptionKey();
  if (!key) return null;
  const [ivValue, tagValue, encryptedValue] = value.split(".");
  if (!ivValue || !tagValue || !encryptedValue) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64url"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(encryptedValue, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

function decryptRecoveryCodes(value: string): string[] | null {
  const decrypted = decryptSecret(value);
  if (!decrypted) return null;
  try {
    const codes: unknown = JSON.parse(decrypted);
    return Array.isArray(codes)
      && codes.length === RECOVERY_CODE_COUNT
      && codes.every(code => typeof code === "string" && normalizeRecoveryCode(code))
      ? codes
      : null;
  } catch {
    return null;
  }
}

function normalizeRecoveryCode(value: string): string | null {
  const normalized = value.replace(/[-\s]/g, "").toUpperCase();
  return /^[A-Z2-7]{20}$/.test(normalized) ? normalized : null;
}

export function hashAdminRecoveryCode(value: string): string | null {
  const normalized = normalizeRecoveryCode(value);
  return normalized ? createHash("sha256").update(normalized).digest("hex") : null;
}

function createRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const value = encodeBase32(randomBytes(12));
    return value.match(/.{1,5}/g)?.join("-") ?? value;
  });
}

export function encodeBase32(bytes: Uint8Array): string {
  let buffer = 0;
  let bits = 0;
  let output = "";
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];
  return output;
}

function decodeBase32(value: string): Buffer | null {
  const normalized = value.replace(/=+$/, "").toUpperCase();
  if (!normalized || !/^[A-Z2-7]+$/.test(normalized)) return null;
  let buffer = 0;
  let bits = 0;
  const output: number[] = [];
  for (const character of normalized) {
    buffer = (buffer << 5) | BASE32_ALPHABET.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      output.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

export function generateTotpCode(secret: string, timestamp = Date.now(), digits = 6): string | null {
  const key = decodeBase32(secret);
  if (!key || !Number.isInteger(digits) || digits < 6 || digits > 8) return null;
  const counter = Math.floor(timestamp / 30_000);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", key).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24)
    | ((digest[offset + 1] & 0xff) << 16)
    | ((digest[offset + 2] & 0xff) << 8)
    | (digest[offset + 3] & 0xff);
  return String(binary % (10 ** digits)).padStart(digits, "0");
}

export function verifyTotpCode(secret: string, code: string, timestamp = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  for (const offset of [-30_000, 0, 30_000]) {
    const expected = generateTotpCode(secret, timestamp + offset);
    if (!expected) return false;
    const left = Buffer.from(expected);
    const right = Buffer.from(code);
    if (left.length === right.length && timingSafeEqual(left, right)) return true;
  }
  return false;
}

export async function readAdminMfaSecret(): Promise<AdminMfaSecret> {
  try {
    const store = getMfaStore();
    const encrypted: unknown = await store.get(MFA_SECRET_KEY, { type: "text" });
    if (encrypted === null) return { status: "missing" };
    if (typeof encrypted !== "string") return { status: "unavailable" };
    const secret = decryptSecret(encrypted);
    return secret ? { status: "enabled", secret } : { status: "unavailable" };
  } catch (error) {
    console.error("Could not read the encrypted admin MFA secret.", error);
    return { status: "unavailable" };
  }
}

export async function getOrCreatePendingMfaSecret(): Promise<{
  secret: string;
  recoveryCodes: string[];
  created: boolean;
} | null> {
  try {
    const store = getMfaStore();
    const pending: unknown = await store.get(PENDING_MFA_KEY, { type: "json" });
    if (pending && typeof pending === "object" && !Array.isArray(pending)) {
      const record = pending as Partial<PendingMfaRecord>;
      if (typeof record.expiresAt === "number" && record.expiresAt > Date.now()
        && typeof record.encryptedSecret === "string"
        && typeof record.encryptedRecoveryCodes === "string") {
        const secret = decryptSecret(record.encryptedSecret);
        const recoveryCodes = decryptRecoveryCodes(record.encryptedRecoveryCodes);
        if (secret && recoveryCodes) return { secret, recoveryCodes, created: false };
      }
    }
    const secret = encodeBase32(randomBytes(20));
    const recoveryCodes = createRecoveryCodes();
    await store.setJSON(PENDING_MFA_KEY, {
      encryptedSecret: encryptSecret(secret),
      encryptedRecoveryCodes: encryptSecret(JSON.stringify(recoveryCodes)),
      expiresAt: Date.now() + PENDING_MFA_TTL_MS,
    } satisfies PendingMfaRecord);
    return { secret, recoveryCodes, created: true };
  } catch (error) {
    console.error("Could not prepare admin MFA enrollment.", error);
    return null;
  }
}

export async function enableAdminMfa(secret: string, recoveryCodes: string[]): Promise<void> {
  if (recoveryCodes.length !== RECOVERY_CODE_COUNT) {
    throw new Error("Admin MFA requires a complete recovery code set.");
  }
  const store = getMfaStore();
  const recoveryCodeHashes = recoveryCodes.map(hashAdminRecoveryCode);
  if (recoveryCodeHashes.some(hash => !hash)) {
    throw new Error("Admin MFA recovery codes are invalid.");
  }
  await store.setJSON(MFA_RECOVERY_CODES_KEY, recoveryCodeHashes);
  await store.set(MFA_SECRET_KEY, encryptSecret(secret));
  await store.delete(PENDING_MFA_KEY);
}

export async function consumeAdminRecoveryCode(value: string): Promise<boolean> {
  const hash = hashAdminRecoveryCode(value);
  if (!hash) return false;
  const store = getMfaStore();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const entry = await store.getWithMetadata(MFA_RECOVERY_CODES_KEY, { type: "json" });
    if (!Array.isArray(entry?.data)) return false;
    const hashes = entry.data.filter((item): item is string =>
      typeof item === "string" && /^[\da-f]{64}$/i.test(item));
    const index = hashes.indexOf(hash);
    if (index === -1) return false;
    hashes.splice(index, 1);
    const result = await store.setJSON(MFA_RECOVERY_CODES_KEY, hashes, {
      onlyIfMatch: entry.etag,
    });
    if (result.modified) return true;
  }
  throw new Error("Could not consume the administrator recovery code after concurrent updates.");
}
