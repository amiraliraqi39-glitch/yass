import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}-security`);
const MAX_CAS_ATTEMPTS = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 10 * 1000;
const MAX_FAILURES = 3;

interface LoginFailureRecord {
  failures: number;
  resetAt: number;
  lockedUntil: number;
}

function failureKey(request: Request, username: string): string {
  const clientIp = request.headers.get("x-nf-client-connection-ip")?.trim();
  if (!clientIp && process.env.CONTEXT !== "dev") {
    throw new Error("Trusted Netlify client IP header is unavailable.");
  }
  return createHash("sha256")
    .update(`member-login-lockout:${clientIp || "local-development"}:${username.trim().toLowerCase()}`)
    .digest("hex");
}

function parseRecord(value: unknown): LoginFailureRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.failures !== "number" || typeof record.resetAt !== "number"
    || typeof record.lockedUntil !== "number" || !Number.isSafeInteger(record.failures)
    || !Number.isFinite(record.resetAt) || !Number.isFinite(record.lockedUntil)
    || record.failures < 0 || record.resetAt < 0 || record.lockedUntil < 0) return null;
  return {
    failures: record.failures,
    resetAt: record.resetAt,
    lockedUntil: record.lockedUntil,
  };
}

export async function getMemberLoginLockout(request: Request, username: string): Promise<number> {
  const entry = await store.getWithMetadata(failureKey(request, username), { type: "json" });
  const record = parseRecord(entry?.data);
  if (!record || record.lockedUntil <= Date.now()) return 0;
  return Math.max(1, Math.ceil((record.lockedUntil - Date.now()) / 1000));
}

export async function recordMemberLoginFailure(request: Request, username: string): Promise<number> {
  const key = failureKey(request, username);
  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt += 1) {
    const entry = await store.getWithMetadata(key, { type: "json" });
    const now = Date.now();
    const current = parseRecord(entry?.data);
    if (current && current.lockedUntil > now) {
      return Math.max(1, Math.ceil((current.lockedUntil - now) / 1000));
    }

    const failures = current && current.resetAt > now ? current.failures + 1 : 1;
    const lockedUntil = failures >= MAX_FAILURES ? now + LOCKOUT_MS : 0;
    const next: LoginFailureRecord = {
      failures: lockedUntil ? 0 : failures,
      resetAt: now + FAILURE_WINDOW_MS,
      lockedUntil,
    };
    const saved = await store.setJSON(key, next, entry
      ? { onlyIfMatch: entry.etag }
      : { onlyIfNew: true });
    if (saved.modified) return lockedUntil ? LOCKOUT_MS / 1000 : 0;
  }
  throw new Error("Could not update the member login lockout.");
}

export async function clearMemberLoginFailures(request: Request, username: string): Promise<void> {
  const key = failureKey(request, username);
  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt += 1) {
    const entry = await store.getWithMetadata(key, { type: "json" });
    if (!entry) return;
    const saved = await store.setJSON(key, {
      failures: 0,
      resetAt: Date.now(),
      lockedUntil: 0,
    } satisfies LoginFailureRecord, { onlyIfMatch: entry.etag });
    if (saved.modified) return;
  }
  throw new Error("Could not clear the member login failure counter.");
}
