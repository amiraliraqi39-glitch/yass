import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";
import { getUploadActor } from "./_shared/upload-access";
import { canAccessMedia, isPubliclyReferencedMedia } from "./_shared/media-visibility";
import { AUDIO_CONTENT_TYPES, matchesAudioSignature } from "./_shared/audio-validation";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}-audio`);
const siteStore = getStore(`basra-writers-union-${storageContext}`);
const MAX_AUDIO_BYTES = 4_000_000;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export default async (request: Request): Promise<Response> => {
  if (request.method === "GET") {
    const key = new URL(request.url).searchParams.get("key") ?? "";
    if (!/^[\da-f-]{36}$/i.test(key)) return jsonResponse({ error: "المقطع الصوتي المطلوب غير موجود." }, 404);
    try {
      const entry = await store.getWithMetadata(key, { type: "blob" });
      if (!entry || !AUDIO_CONTENT_TYPES.has(String(entry.metadata.contentType))) {
        return jsonResponse({ error: "المقطع الصوتي المطلوب غير موجود." }, 404);
      }

      const state = await siteStore.get("site-state", { type: "json" });
      const isPublic = isPubliclyReferencedMedia(state, "audio-upload", key);
      if (!isPublic) {
        const actor = await getUploadActor(request, state);
        if (!canAccessMedia(actor, state, entry.metadata.uploadedByMemberId, "audio-upload", key)) {
          return jsonResponse({ error: "المقطع الصوتي غير متاح قبل موافقة الإدارة." }, 404);
        }
      }

      return new Response(entry.data, {
        headers: {
          "Content-Type": String(entry.metadata.contentType),
          "Content-Disposition": `inline; filename="${key}"`,
          "Cache-Control": isPublic ? "public, max-age=300, must-revalidate" : "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (error) {
      console.error("Could not retrieve an uploaded audio recording.", error);
      return jsonResponse({ error: "تعذر تحميل المقطع الصوتي." }, 500);
    }
  }

  if (request.method !== "POST") return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  if (!hasSameOrigin(request)) return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);
  const actor = await getUploadActor(request);
  if (!actor) return jsonResponse({ error: "يلزم تسجيل الدخول بحساب مخوّل لرفع المقاطع الصوتية." }, 401);

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_AUDIO_BYTES + 32_768) {
    return jsonResponse({ error: "حجم المقطع الصوتي يتجاوز 4 ميغابايت." }, 413);
  }

  try {
    const rateLimit = await consumeRateLimit(request, "audio-upload", 10, 60 * 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return jsonResponse({ error: "اختر ملفاً صوتياً صالحاً." }, 400);
    if (!AUDIO_CONTENT_TYPES.has(file.type)) {
      return jsonResponse({ error: "اختر ملفاً بصيغة MP3 أو OGG أو WAV." }, 400);
    }
    if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
      return jsonResponse({ error: "يجب ألا يتجاوز حجم المقطع الصوتي 4 ميغابايت." }, 413);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!matchesAudioSignature(file.type, bytes)) {
      return jsonResponse({ error: "محتوى الملف لا يطابق صيغة الصوت المحددة." }, 400);
    }

    const key = randomUUID();
    await store.set(key, file, {
      metadata: {
        contentType: file.type,
        uploadedAt: String(Date.now()),
        ...(actor.type === "member" ? { uploadedByMemberId: actor.memberId } : {}),
      },
    });
    return jsonResponse({ url: `/.netlify/functions/audio-upload?key=${key}` }, 201);
  } catch (error) {
    console.error("Could not save an uploaded audio recording.", error);
    return jsonResponse({ error: "تعذر حفظ المقطع الصوتي في التخزين." }, 500);
  }
};
