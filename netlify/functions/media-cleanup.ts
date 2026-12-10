import { getStore } from "@netlify/blobs";
import { hasValidAdminSession } from "./_shared/admin-session";
import { cleanupOrphanedMedia } from "./_shared/media-cleanup";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";
import { recordAdminAudit } from "./_shared/admin-audit";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}`);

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
  if (request.method !== "POST") return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  if (!hasSameOrigin(request)) return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);
  if (!await hasValidAdminSession(request)) return jsonResponse({ error: "يلزم تسجيل الدخول كمسؤول." }, 401);

  try {
    const rateLimit = await consumeRateLimit(request, "media-cleanup", 10, 60 * 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    const state = await store.get("site-state", { type: "json" });
    if (!state || typeof state !== "object" || Array.isArray(state)) {
      return jsonResponse({ error: "بيانات الموقع غير متاحة للتأكد من الملفات المستخدمة." }, 503);
    }
    const result = await cleanupOrphanedMedia(state);
    let auditWarning = false;
    try {
      await recordAdminAudit("media-cleanup");
    } catch (auditError) {
      auditWarning = true;
      console.error("Media cleanup completed, but the administrator audit event was not recorded.", auditError);
    }
    return jsonResponse({ cleaned: true, ...result, ...(auditWarning ? { auditWarning: true } : {}) });
  } catch (error) {
    console.error("Could not clean unreferenced media uploads.", error);
    return jsonResponse({ error: "تعذر تنظيف الملفات غير المرتبطة بالمحتوى." }, 500);
  }
};
