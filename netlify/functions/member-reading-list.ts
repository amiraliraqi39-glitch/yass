import { getStore } from "@netlify/blobs";
import { getUploadActor } from "./_shared/upload-access";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const siteStore = getStore(`basra-writers-union-${storageContext}`);
const readingStore = getStore(`basra-writers-union-${storageContext}-member-reading-lists`);
const MAX_ITEMS = 100;
const MAX_BODY_BYTES = 16_384;

interface SavedReadingItem {
  type: "publication" | "library";
  id: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function isSavedReadingItem(value: unknown): value is SavedReadingItem {
  return isRecord(value)
    && Object.keys(value).length === 2
    && (value.type === "publication" || value.type === "library")
    && typeof value.id === "string"
    && /^[\w-]{1,100}$/.test(value.id);
}

function isPublishedItem(state: Record<string, unknown>, item: SavedReadingItem): boolean {
  const collection = item.type === "publication" ? state.publications : state.library;
  return Array.isArray(collection)
    && collection.some(value => isRecord(value) && value.id === item.id);
}

function validItems(value: unknown): value is SavedReadingItem[] {
  if (!Array.isArray(value) || value.length > MAX_ITEMS || !value.every(isSavedReadingItem)) return false;
  const keys = value.map(item => `${item.type}:${item.id}`);
  return new Set(keys).size === keys.length;
}

export default async (request: Request): Promise<Response> => {
  if (request.method !== "GET" && request.method !== "PUT") {
    return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  }
  if (request.method === "PUT" && !hasSameOrigin(request)) {
    return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);
  }

  try {
    const state = await siteStore.get("site-state", { type: "json" });
    if (!isRecord(state)) return jsonResponse({ error: "بيانات الموقع غير متاحة." }, 503);
    const actor = await getUploadActor(request, state);
    if (!actor || actor.type !== "member") {
      return jsonResponse({ error: "يلزم تسجيل الدخول بحساب عضو." }, 401);
    }

    const rateLimit = await consumeRateLimit(request, "member-reading-list", 60, 15 * 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    if (request.method === "GET") {
      const saved = await readingStore.get(actor.memberId, { type: "json" });
      const items = Array.isArray(saved)
        ? saved.filter(isSavedReadingItem).filter(item => isPublishedItem(state, item)).slice(0, MAX_ITEMS)
        : [];
      return jsonResponse({ items });
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
      return jsonResponse({ error: "حجم الطلب أكبر من المسموح." }, 413);
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "بيانات الطلب غير صحيحة." }, 400);
    }
    if (!isRecord(body) || Object.keys(body).length !== 1 || !validItems(body.items)
      || !body.items.every(item => isPublishedItem(state, item))) {
      return jsonResponse({ error: "قائمة القراءة غير صحيحة أو تتضمن عملاً غير منشور." }, 400);
    }

    await readingStore.setJSON(actor.memberId, body.items);
    return jsonResponse({ items: body.items });
  } catch (error) {
    console.error("Could not access a member reading list.", error);
    return jsonResponse({ error: "تعذر حفظ قائمة القراءة." }, 500);
  }
};
