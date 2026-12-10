import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";
import { getUploadActor } from "./_shared/upload-access";
import { canAccessMedia, isPubliclyReferencedMedia } from "./_shared/media-visibility";
import { identifyDocumentType, matchesDocumentSignature } from "./_shared/document-validation";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}-files`);
const siteStore = getStore(`basra-writers-union-${storageContext}`);
const MAX_FILE_BYTES = 4_000_000;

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
    if (!/^[\da-f-]{36}$/i.test(key)) {
      return jsonResponse({ error: "الملف المطلوب غير موجود." }, 404);
    }

    try {
      const entry = await store.getWithMetadata(key, { type: "blob" });
      const contentType = entry?.metadata.contentType;
      const extension = entry?.metadata.extension
        ?? (contentType === "application/pdf" ? "pdf" : undefined);
      if (!entry || typeof extension !== "string" || typeof contentType !== "string"
        || !identifyDocumentType(`${key}.${extension}`, contentType)) {
        return jsonResponse({ error: "الملف المطلوب غير موجود." }, 404);
      }

      const state = await siteStore.get("site-state", { type: "json" });
      const isPublic = isPubliclyReferencedMedia(state, "file-upload", key);
      if (!isPublic) {
        const actor = await getUploadActor(request, state);
        if (!canAccessMedia(actor, state, entry.metadata.uploadedByMemberId, "file-upload", key)) {
          return jsonResponse({ error: "الملف غير متاح قبل موافقة الإدارة." }, 404);
        }
      }

      return new Response(entry.data, {
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": `inline; filename="${key}.${extension}"`,
          "Cache-Control": isPublic ? "public, max-age=300, must-revalidate" : "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (error) {
      console.error("Could not retrieve an uploaded document.", error);
      return jsonResponse({ error: "تعذر تحميل الملف." }, 500);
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
    return jsonResponse({ error: "يلزم تسجيل الدخول بحساب مخوّل لرفع الملفات." }, 401);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_FILE_BYTES + 32_768) {
    return jsonResponse({ error: "حجم الملف يتجاوز 4 ميغابايت." }, 413);
  }

  try {
    const rateLimit = await consumeRateLimit(request, "file-upload", 20, 60 * 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return jsonResponse({ error: "اختر ملفًا صالحًا." }, 400);
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return jsonResponse({ error: "يجب ألا يتجاوز حجم الملف 4 ميغابايت." }, 413);
    }

    const format = identifyDocumentType(file.name, file.type);
    if (!format) {
      return jsonResponse({ error: "الصيغ المدعومة: PDF وDOC وDOCX وODT وEPUB وTXT وRTF وCSV وXLSX وPPTX." }, 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!matchesDocumentSignature(format.extension, bytes)) {
      return jsonResponse({ error: "محتوى الملف لا يطابق صيغته المحددة." }, 400);
    }

    const key = randomUUID();
    await store.set(key, file, {
      metadata: {
        contentType: format.contentType,
        extension: format.extension,
        uploadedAt: String(Date.now()),
        ...(actor.type === "member" ? { uploadedByMemberId: actor.memberId } : {}),
      },
    });
    const fileName = file.name.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 120);
    return jsonResponse({ url: `/.netlify/functions/file-upload?key=${key}&name=${encodeURIComponent(fileName)}` }, 201);
  } catch (error) {
    console.error("Could not save an uploaded document.", error);
    return jsonResponse({ error: "تعذر حفظ الملف في التخزين." }, 500);
  }
};
