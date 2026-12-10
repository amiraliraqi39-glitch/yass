import { getStore } from "@netlify/blobs";
import { hasValidAdminSession } from "./_shared/admin-session";
import {
  hashMemberCredential,
  isMemberCredentialHash,
  verifyMemberCredential,
} from "./_shared/member-credentials";
import { cleanupOrphanedMedia, hasRemovedMediaReferences } from "./_shared/media-cleanup";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";
import { recordAdminAudit } from "./_shared/admin-audit";
import { isValidSocialLinkUrl } from "../../src/utils/social-links.ts";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}`);
const MAX_STATE_BYTES = 4_000_000;
const STATE_FIELDS = new Set([
  "siteSettings",
  "writers",
  "publications",
  "news",
  "board",
  "magazine",
  "library",
  "forums",
  "submissions",
]);

function jsonResponse(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

async function savedResponse(
  state: Record<string, unknown>,
  previous: Record<string, unknown> | null,
  etag?: string,
): Promise<Response> {
  let cleanupWarning = false;
  let auditWarning = false;
  if (previous && hasRemovedMediaReferences(previous, state)) {
    try {
      const latest = await store.get("site-state", { type: "json" });
      if (!latest || typeof latest !== "object" || Array.isArray(latest)) {
        throw new Error("The latest site state is unavailable for media cleanup.");
      }
      const cleanup = await cleanupOrphanedMedia(latest);
      cleanupWarning = cleanup.skippedLegacy > 0 || cleanup.hasMoreEligible;
    } catch (error) {
      cleanupWarning = true;
      console.error("Site state was saved, but orphaned media cleanup did not complete.", error);
    }
  }
  try {
    await recordAdminAudit("site-state-saved");
  } catch (error) {
    auditWarning = true;
    console.error("Site state was saved, but the administrator audit event was not recorded.", error);
  }
  return jsonResponse(
    {
      saved: true,
      ...(cleanupWarning ? { cleanupWarning: true } : {}),
      ...(auditWarning ? { auditWarning: true } : {}),
    },
    200,
    etag ? { ETag: etag } : {},
  );
}

function redactMemberCredentials(state: unknown): unknown {
  if (!state || typeof state !== "object" || Array.isArray(state)) return state;
  const data = state as Record<string, unknown>;
  const publicData = { ...data };
  delete publicData.adminPassword;
  delete publicData.isAdmin;
  const redact = (members: unknown): unknown => Array.isArray(members)
    ? members.map((member) => {
      if (!member || typeof member !== "object" || Array.isArray(member)) return member;
      const publicMember = { ...(member as Record<string, unknown>) };
      delete publicMember.username;
      delete publicMember.accessCode;
      delete publicMember.accessCodeHash;
      delete publicMember.hasAccessCode;
      return publicMember;
    })
    : members;

  return {
    ...publicData,
    writers: redact(data.writers),
    board: redact(data.board),
    submissions: [],
  };
}

function memberCollections(): Array<"writers" | "board"> {
  return ["writers", "board"];
}

function uniqueMemberIdentities(state: Record<string, unknown>): boolean {
  const ids = new Set<string>();
  const usernames = new Set<string>();
  for (const key of memberCollections()) {
    const members = state[key];
    if (!Array.isArray(members)) return false;
    for (const value of members) {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const member = value as Record<string, unknown>;
      if (typeof member.id !== "string" || !member.id.trim() || ids.has(member.id)) return false;
      ids.add(member.id);
      if (member.username !== undefined && typeof member.username !== "string") return false;
      if (typeof member.username === "string") {
        if (member.username.length > 64) return false;
        const normalized = member.username.trim().toLowerCase();
        if (normalized && usernames.has(normalized)) return false;
        if (normalized) usernames.add(normalized);
      }
      if (member.accessCode !== undefined
        && (typeof member.accessCode !== "string" || member.accessCode.length > 128)) return false;
    }
  }
  return true;
}

function migrateLegacyMemberCredentials(state: Record<string, unknown>): { state: Record<string, unknown>; changed: boolean } {
  if (!process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_SESSION_SECRET.length < 32) {
    return { state, changed: false };
  }
  let changed = false;
  const migrated = { ...state };
  for (const key of memberCollections()) {
    const members = state[key];
    if (!Array.isArray(members)) continue;
    migrated[key] = members.map(value => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return value;
      const member = { ...(value as Record<string, unknown>) };
      const currentHash = member.accessCodeHash;
      let accessCodeHash = isMemberCredentialHash(currentHash) ? currentHash : null;
      if (!accessCodeHash && typeof member.accessCode === "string" && member.accessCode
        && typeof member.id === "string") {
        accessCodeHash = hashMemberCredential(member.id, member.accessCode);
      }
      if (accessCodeHash) member.accessCodeHash = accessCodeHash;
      if ("accessCode" in member || "hasAccessCode" in member
        || (currentHash !== undefined && !isMemberCredentialHash(currentHash))) changed = true;
      delete member.accessCode;
      delete member.hasAccessCode;
      return member;
    });
  }
  return { state: migrated, changed };
}

function adminCredentialView(state: Record<string, unknown>): Record<string, unknown> {
  const output = { ...state };
  for (const key of memberCollections()) {
    const members = state[key];
    if (!Array.isArray(members)) continue;
    output[key] = members.map(value => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return value;
      const member = { ...(value as Record<string, unknown>) };
      const hasAccessCode = isMemberCredentialHash(member.accessCodeHash)
        || (typeof member.accessCode === "string" && Boolean(member.accessCode));
      delete member.accessCodeHash;
      delete member.accessCode;
      return { ...member, accessCode: "", hasAccessCode };
    });
  }
  return output;
}

function prepareMemberCredentials(
  incoming: Record<string, unknown>,
  current: Record<string, unknown> | null,
): Record<string, unknown> {
  const output = { ...incoming };
  for (const key of memberCollections()) {
    const members = incoming[key];
    if (!Array.isArray(members)) continue;
    const currentMembers = Array.isArray(current?.[key]) ? current[key] as unknown[] : [];
    const existingById = new Map(currentMembers
      .filter((member): member is Record<string, unknown> =>
        Boolean(member && typeof member === "object" && !Array.isArray(member)))
      .filter(member => typeof member.id === "string")
      .map(member => [member.id as string, member]));

    output[key] = members.map(value => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return value;
      const member = { ...(value as Record<string, unknown>) };
      const existing = typeof member.id === "string" ? existingById.get(member.id) : undefined;
      if (existing && !Object.prototype.hasOwnProperty.call(member, "username")
        && typeof existing.username === "string") {
        member.username = existing.username;
      }

      let accessCodeHash = existing && isMemberCredentialHash(existing.accessCodeHash)
        ? existing.accessCodeHash
        : null;
      if (!accessCodeHash && existing && typeof existing.accessCode === "string"
        && existing.accessCode && typeof member.id === "string") {
        accessCodeHash = hashMemberCredential(member.id, existing.accessCode);
      }

      const accessCode = typeof member.accessCode === "string" ? member.accessCode.trim() : "";
      if (accessCode && typeof member.id === "string"
        && (!accessCodeHash || !verifyMemberCredential(member.id, accessCodeHash, accessCode))) {
        accessCodeHash = hashMemberCredential(member.id, accessCode);
      }
      if (accessCodeHash) member.accessCodeHash = accessCodeHash;
      else delete member.accessCodeHash;
      delete member.accessCode;
      delete member.hasAccessCode;
      return member;
    });
  }
  return output;
}

async function getAdminState(): Promise<{ data: Record<string, unknown> | null; etag?: string }> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const entry = await store.getWithMetadata("site-state", { type: "json" });
    if (!entry || !entry.data || typeof entry.data !== "object" || Array.isArray(entry.data)) {
      return { data: null, etag: entry?.etag };
    }
    const migrated = migrateLegacyMemberCredentials(entry.data as Record<string, unknown>);
    if (!migrated.changed) return { data: adminCredentialView(migrated.state), etag: entry.etag };
    const saved = await store.setJSON("site-state", migrated.state, { onlyIfMatch: entry.etag });
    if (saved.modified) {
      return { data: adminCredentialView(migrated.state), etag: saved.etag ?? entry.etag };
    }
  }
  throw new Error("Could not migrate member credentials because the site state kept changing.");
}

function isSafeUrl(value: string, field: string): boolean {
  if (!value) return true;
  if (value.startsWith("data:image/")) {
    return /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value);
  }
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return true;

  try {
    const url = new URL(value);
    const allowsMailto = field.toLowerCase() === "url";
    return url.protocol === "https:" || url.protocol === "http:"
      || (allowsMailto && url.protocol === "mailto:");
  } catch {
    return false;
  }
}

function isSafeValue(value: unknown, depth = 0, field = ""): boolean {
  if (depth > 8) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") {
    if (value.length > 1_500_000) return false;
    return !/(url|image)$/i.test(field) || isSafeUrl(value, field);
  }
  if (Array.isArray(value)) {
    return value.length <= 1_000 && value.every(item => isSafeValue(item, depth + 1));
  }
  if (!value || typeof value !== "object") return false;

  const entries = Object.entries(value);
  return entries.length <= 100 && entries.every(([key, item]) =>
    key.length <= 100
    && key !== "__proto__"
    && key !== "prototype"
    && key !== "constructor"
    && isSafeValue(item, depth + 1, key)
  );
}

function isValidSiteState(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const state = value as Record<string, unknown>;
  const keys = Object.keys(state);
  const settings = state.siteSettings as Record<string, unknown> | null;
  const collectionKeys = [...STATE_FIELDS].filter(key => key !== "siteSettings");
  return keys.length === STATE_FIELDS.size
    && keys.every(key => STATE_FIELDS.has(key))
    && Boolean(state.siteSettings && typeof state.siteSettings === "object" && !Array.isArray(state.siteSettings))
    && isValidSocialLinks(settings?.social)
    && collectionKeys.every(key => Array.isArray(state[key])
      && state[key].length <= 500
      && state[key].every(item => Boolean(item && typeof item === "object" && !Array.isArray(item))))
    && uniqueMemberIdentities(state)
    && isSafeValue(state);
}

function isValidSocialLinks(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (!Array.isArray(value) || value.length > 50) return false;
  const ids = new Set<string>();
  return value.every(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const link = item as Record<string, unknown>;
    if (typeof link.id !== "string" || !link.id.trim() || link.id.length > 100 || ids.has(link.id)
      || typeof link.platform !== "string"
      || typeof link.url !== "string" || link.url.length > 2_048
      || typeof link.enabled !== "boolean"
      || !isValidSocialLinkUrl(link.platform, link.url)) return false;
    ids.add(link.id);
    return true;
  });
}

export default async (request: Request): Promise<Response> => {
  if (request.method === "GET") {
    try {
      const isAdmin = await hasValidAdminSession(request);
      const entry = await getAdminState();
      const state = entry?.data;
      const headers: HeadersInit = entry?.etag ? { ETag: entry.etag } : {};
      if (entry?.etag && request.headers.get("if-none-match") === entry.etag) {
        return new Response(null, {
          status: 304,
          headers: { "Cache-Control": "no-store", ...headers },
        });
      }
      return jsonResponse(
        state ? (isAdmin ? state : redactMemberCredentials(state)) : null,
        200,
        headers,
      );
    } catch (error) {
      console.error("Could not read the shared site state.", error);
      return jsonResponse({ error: "تعذر تحميل بيانات الموقع المحفوظة." }, 500);
    }
  }

  if (request.method !== "PUT") {
    return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  }
  if (!hasSameOrigin(request)) {
    return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);
  }

  if (!await hasValidAdminSession(request)) {
    return jsonResponse({ error: "يلزم تسجيل الدخول لحفظ التغييرات." }, 401);
  }

  try {
    const rateLimit = await consumeRateLimit(request, "site-data-write", 120, 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    const body = await request.text();
    if (Buffer.byteLength(body, "utf8") > MAX_STATE_BYTES) {
      return jsonResponse({ error: "حجم البيانات كبير جدًا. قلّل حجم الصور المرفوعة." }, 413);
    }

    let incoming: unknown;
    try {
      incoming = JSON.parse(body);
    } catch {
      return jsonResponse({ error: "بيانات الموقع ليست بصيغة JSON صحيحة." }, 400);
    }
    if (!isValidSiteState(incoming)) {
      return jsonResponse({ error: "صيغة بيانات الموقع غير صحيحة أو تحتوي على قيم غير مسموحة." }, 400);
    }

    const current = await store.getWithMetadata("site-state", { type: "json" });
    const currentState = current?.data && typeof current.data === "object" && !Array.isArray(current.data)
      ? current.data as Record<string, unknown>
      : null;
    const state = prepareMemberCredentials(incoming, currentState);
    const ifMatch = request.headers.get("if-match");
    const ifNoneMatch = request.headers.get("if-none-match");
    if (current) {
      if (!ifMatch) return jsonResponse({ error: "حدّث الصفحة قبل حفظ التغييرات." }, 428);
      if (ifMatch !== current.etag) {
        return jsonResponse({ error: "تغيرت بيانات الموقع من جلسة أخرى. حدّث الصفحة وأعد تطبيق تغييراتك." }, 409);
      }
      const saved = await store.setJSON("site-state", state, { onlyIfMatch: ifMatch });
      if (!saved.modified) {
        return jsonResponse({ error: "تغيرت بيانات الموقع بالتزامن. حدّث الصفحة وأعد المحاولة." }, 409);
      }
      return savedResponse(state, currentState, saved.etag);
    }

    if (ifNoneMatch !== "*") return jsonResponse({ error: "حدّث الصفحة قبل حفظ التغييرات." }, 428);
    const saved = await store.setJSON("site-state", state, { onlyIfNew: true });
    if (!saved.modified) {
      return jsonResponse({ error: "تغيرت بيانات الموقع بالتزامن. حدّث الصفحة وأعد المحاولة." }, 409);
    }
    return savedResponse(state, null, saved.etag);
  } catch (error) {
    console.error("Could not save the shared site state.", error);
    return jsonResponse({ error: "تعذر حفظ التغييرات في التخزين المشترك." }, 500);
  }
};
