import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}-audit`);
const AUDIT_KEY = "admin-audit";
const MAX_RECORDS = 1_000;
const MAX_ATTEMPTS = 5;

export type AdminAuditAction =
  | "admin-login"
  | "admin-mfa-enabled"
  | "admin-password-changed"
  | "site-state-saved"
  | "media-cleanup"
  | "event-registration-reviewed";

export interface AdminAuditRecord {
  id: string;
  action: AdminAuditAction;
  timestamp: string;
}

function isAuditRecord(value: unknown): value is AdminAuditRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value)
    && typeof (value as Record<string, unknown>).id === "string"
    && typeof (value as Record<string, unknown>).timestamp === "string"
    && [
      "admin-login",
      "admin-mfa-enabled",
      "admin-password-changed",
      "site-state-saved",
      "media-cleanup",
      "event-registration-reviewed",
    ].includes(String((value as Record<string, unknown>).action)));
}

export async function recordAdminAudit(action: AdminAuditAction): Promise<void> {
  const record: AdminAuditRecord = {
    id: randomUUID(),
    action,
    timestamp: new Date().toISOString(),
  };
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const entry = await store.getWithMetadata(AUDIT_KEY, { type: "json" });
    const records = Array.isArray(entry?.data) ? entry.data.filter(isAuditRecord) : [];
    const updated = [...records, record].slice(-MAX_RECORDS);
    const result = await store.setJSON(AUDIT_KEY, updated, entry
      ? { onlyIfMatch: entry.etag }
      : { onlyIfNew: true });
    if (result.modified) return;
  }
  throw new Error("Could not append an administrator audit event after concurrent updates.");
}

export async function getAdminAuditRecords(limit = 100): Promise<AdminAuditRecord[]> {
  const records: unknown = await store.get(AUDIT_KEY, { type: "json" });
  if (!Array.isArray(records)) return [];
  return records.filter(isAuditRecord).slice(-Math.max(1, Math.min(100, limit))).reverse();
}
