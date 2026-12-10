import { getStore } from "@netlify/blobs";
import { hasValidAdminSession } from "./_shared/admin-session";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const STORE_NAMES = {
  images: `basra-writers-union-${storageContext}-images`,
  files: `basra-writers-union-${storageContext}-files`,
  audio: `basra-writers-union-${storageContext}-audio`,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function countObjects(storeName: string): Promise<number> {
  let count = 0;
  for await (const page of getStore(storeName).list({ paginate: true })) {
    count += page.blobs.length;
  }
  return count;
}

export default async (request: Request): Promise<Response> => {
  if (request.method !== "GET") return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  if (!await hasValidAdminSession(request)) {
    return jsonResponse({ error: "يلزم تسجيل الدخول لعرض حالة التخزين." }, 401);
  }

  try {
    const rateLimit = await consumeRateLimit(request, "admin-storage-status", 12, 60 * 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    const [images, files, audio] = await Promise.all([
      countObjects(STORE_NAMES.images),
      countObjects(STORE_NAMES.files),
      countObjects(STORE_NAMES.audio),
    ]);
    return jsonResponse({ images, files, audio });
  } catch (error) {
    console.error("Could not read the administrator storage status.", error);
    return jsonResponse({ error: "تعذر قراءة حالة التخزين. راجع اتصال Netlify Blobs." }, 503);
  }
};
