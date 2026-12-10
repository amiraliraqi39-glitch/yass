import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";
import { getUploadActor } from "./_shared/upload-access";
import { canAccessMedia, isPubliclyReferencedMedia } from "./_shared/media-visibility";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}-images`);
const siteStore = getStore(`basra-writers-union-${storageContext}`);
const MAX_IMAGE_BYTES = 4_000_000;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function matchesImageSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return String.fromCharCode(...bytes.subarray(1, 4)) === "PNG"
    && bytes[0] === 0x89
    && bytes[4] === 0x0d
    && bytes[5] === 0x0a
    && bytes[6] === 0x1a
    && bytes[7] === 0x0a;
  if (type === "image/webp") {
    return String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF"
      && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
  }
  if (type === "image/gif") {
    const signature = String.fromCharCode(...bytes.subarray(0, 6));
    return signature === "GIF87a" || signature === "GIF89a";
  }
  return false;
}

export default async (request: Request): Promise<Response> => {
  if (request.method === "GET") {
    const key = new URL(request.url).searchParams.get("key") ?? "";
    if (!/^[\da-f-]{36}$/i.test(key)) {
      return jsonResponse({ error: "الصورة المطلوبة غير موجودة." }, 404);
    }

    try {
      const entry = await store.getWithMetadata(key, { type: "blob" });
      if (!entry || !IMAGE_TYPES.has(String(entry.metadata.contentType))) {
        return jsonResponse({ error: "الصورة المطلوبة غير موجودة." }, 404);
      }

      const state = await siteStore.get("site-state", { type: "json" });
      const isPublic = isPubliclyReferencedMedia(state, "image-upload", key);
      if (!isPublic) {
        const actor = await getUploadActor(request, state);
        if (!canAccessMedia(actor, state, entry.metadata.uploadedByMemberId, "image-upload", key)) {
          return jsonResponse({ error: "الصورة غير متاحة قبل موافقة الإدارة." }, 404);
        }
      }

      return new Response(entry.data, {
        headers: {
          "Content-Type": String(entry.metadata.contentType),
          "Cache-Control": isPublic ? "public, max-age=300, must-revalidate" : "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (error) {
      console.error("Could not retrieve an uploaded image.", error);
      return jsonResponse({ error: "تعذر تحميل الصورة." }, 500);
    }
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  }
  if (!hasSameOrigin(request)) {
    return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);
  }
  const actor = await getUploadActor(request);
  if (!actor) {
    return jsonResponse({ error: "يلزم تسجيل الدخول بحساب مخوّل لرفع الصور." }, 401);
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES + 32_768) {
    return jsonResponse({ error: "حجم الصورة يتجاوز 4 ميغابايت." }, 413);
  }

  try {
    const rateLimit = await consumeRateLimit(request, "image-upload", 30, 60 * 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return jsonResponse({ error: "اختر ملف صورة صالحًا." }, 400);
    }
    if (!IMAGE_TYPES.has(file.type)) {
      return jsonResponse({ error: "اختر صورة بصيغة JPG أو PNG أو WebP أو GIF." }, 400);
    }
    if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
      return jsonResponse({ error: "يجب ألا يتجاوز حجم الصورة 4 ميغابايت." }, 413);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!matchesImageSignature(file.type, bytes)) {
      return jsonResponse({ error: "محتوى الملف لا يطابق صيغة الصورة المحددة." }, 400);
    }

    const key = randomUUID();
    await store.set(key, file, {
      metadata: {
        contentType: file.type,
        uploadedAt: String(Date.now()),
        ...(actor.type === "member" ? { uploadedByMemberId: actor.memberId } : {}),
      },
    });
    return jsonResponse({ url: `/.netlify/functions/image-upload?key=${key}` }, 201);
  } catch (error) {
    console.error("Could not save an uploaded image.", error);
    return jsonResponse({ error: "تعذر حفظ الصورة في التخزين." }, 500);
  }
};
