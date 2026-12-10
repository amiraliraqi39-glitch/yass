import { getAdminAuditRecords } from "./_shared/admin-audit";
import { hasValidAdminSession } from "./_shared/admin-session";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";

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
  if (request.method !== "GET") return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  if (!await hasValidAdminSession(request)) return jsonResponse({ error: "يلزم تسجيل الدخول كمسؤول." }, 401);

  try {
    const rateLimit = await consumeRateLimit(request, "admin-audit-read", 30, 15 * 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);
    return jsonResponse({ records: await getAdminAuditRecords() });
  } catch (error) {
    console.error("Could not read the administrator audit history.", error);
    return jsonResponse({ error: "تعذر تحميل سجل عمليات الإدارة." }, 500);
  }
};
