import { getStore } from "@netlify/blobs";
import { getUploadActor } from "./_shared/upload-access";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";
import {
  isEventApplicationInput,
  isEventRegistration,
  isEventReviewInput,
  type EventRegistration,
} from "./_shared/event-registration-validation";
import { recordAdminAudit } from "./_shared/admin-audit";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const siteStore = getStore(`basra-writers-union-${storageContext}`);
const registrationStore = getStore(`basra-writers-union-${storageContext}-event-registrations`);
const UUID_PATTERN = /^[\da-f-]{36}$/i;
const MAX_BODY_BYTES = 4_096;
const MAX_ADMIN_RESULTS = 1_000;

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

function getEvent(state: Record<string, unknown>, eventId: string): Record<string, unknown> | null {
  if (!Array.isArray(state.news)) return null;
  const event = state.news.find(value => isRecord(value) && value.id === eventId
    && (value.kind === "event" || value.kind === "contest"));
  return isRecord(event) ? event : null;
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) return null;
  try {
    const body: unknown = JSON.parse(rawBody);
    return isRecord(body) ? body : null;
  } catch {
    return null;
  }
}

export default async (request: Request): Promise<Response> => {
  if (!["GET", "POST", "PATCH"].includes(request.method)) {
    return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  }
  if (request.method !== "GET" && !hasSameOrigin(request)) {
    return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);
  }

  try {
    const state = await siteStore.get("site-state", { type: "json" });
    if (!isRecord(state)) return jsonResponse({ error: "بيانات الموقع غير متاحة." }, 503);
    const actor = await getUploadActor(request, state);
    if (!actor) return jsonResponse({ error: "يلزم تسجيل الدخول." }, 401);

    const action = request.method === "GET"
      ? actor.type === "admin" ? "event-registration-admin-read" : "event-registration-member-read"
      : request.method === "POST" ? "event-registration-submit" : "event-registration-review";
    const rateLimit = await consumeRateLimit(
      request,
      action,
      request.method === "POST" ? 10 : actor.type === "admin" ? 60 : 60,
      15 * 60 * 1000,
    );
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    if (request.method === "GET") {
      if (actor.type === "admin") {
        const eventId = new URL(request.url).searchParams.get("eventId");
        if (!eventId || !UUID_PATTERN.test(eventId)) {
          return jsonResponse({ error: "اختر فعالية صحيحة لمراجعة الطلبات." }, 400);
        }
        const applications: EventRegistration[] = [];
        let scanned = 0;
        let truncated = false;
        for await (const page of registrationStore.list({ prefix: `${eventId}/`, paginate: true })) {
          for (const blob of page.blobs) {
            if (scanned >= MAX_ADMIN_RESULTS) {
              truncated = true;
              break;
            }
            scanned += 1;
            const value = await registrationStore.get(blob.key, { type: "json" });
            if (isEventRegistration(value)) applications.push(value);
          }
          if (truncated) break;
        }
        applications.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        return jsonResponse({ applications, truncated });
      }

      const applications: EventRegistration[] = [];
      const events = Array.isArray(state.news)
        ? state.news.filter(value => isRecord(value)
          && (value.kind === "event" || value.kind === "contest")
          && typeof value.id === "string" && UUID_PATTERN.test(value.id))
        : [];
      for (const event of events) {
        if (!isRecord(event) || typeof event.id !== "string") continue;
        const value = await registrationStore.get(`${event.id}/${actor.memberId}`, { type: "json" });
        if (isEventRegistration(value)) applications.push(value);
      }
      applications.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
      return jsonResponse({
        applications: applications.map(({ eventId, eventTitle, status, createdAt }) =>
          ({ eventId, eventTitle, status, createdAt })),
      });
    }

    const body = await readBody(request);
    if (!body) return jsonResponse({ error: "بيانات الطلب غير صحيحة أو أكبر من المسموح." }, 400);

    if (request.method === "POST") {
      if (actor.type !== "member") return jsonResponse({ error: "التقديم متاح لحسابات الأعضاء فقط." }, 403);
      if (!isEventApplicationInput(body)) {
        return jsonResponse({ error: "بيانات طلب المشاركة غير صحيحة." }, 400);
      }
      const event = getEvent(state, body.eventId);
      const deadlineValue = typeof event?.registrationDeadline === "string"
        ? event.registrationDeadline
        : "";
      const deadline = deadlineValue ? Date.parse(`${deadlineValue}T23:59:59Z`) : Number.NaN;
      if (!event || event.registrationOpen !== true
        || (deadlineValue && !Number.isFinite(deadline))
        || (Number.isFinite(deadline) && deadline < Date.now())) {
        return jsonResponse({ error: "التقديم لهذه الفعالية غير متاح حالياً." }, 409);
      }
      const members = [
        ...(Array.isArray(state.writers) ? state.writers : []),
        ...(Array.isArray(state.board) ? state.board : []),
      ];
      const member = members.find(value => isRecord(value) && value.id === actor.memberId);
      if (!isRecord(member) || typeof member.name !== "string") {
        return jsonResponse({ error: "تعذر التحقق من حساب العضو." }, 401);
      }
      const registration: EventRegistration = {
        eventId: body.eventId,
        memberId: actor.memberId,
        eventTitle: typeof event.title === "string" ? event.title : "",
        memberName: member.name,
        memberRole: Array.isArray(state.writers) && state.writers.some(value => isRecord(value) && value.id === actor.memberId)
          ? "writer"
          : "board",
        message: body.message?.trim() ?? "",
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      const saved = await registrationStore.setJSON(
        `${registration.eventId}/${registration.memberId}`,
        registration,
        { onlyIfNew: true },
      );
      if (!saved.modified) return jsonResponse({ error: "سبق أن أرسلت طلباً لهذه الفعالية." }, 409);
      return jsonResponse({ application: { eventId: registration.eventId, status: registration.status } }, 201);
    }

    if (actor.type !== "admin") return jsonResponse({ error: "هذه العملية متاحة للإدارة فقط." }, 403);
    if (!isEventReviewInput(body)) {
      return jsonResponse({ error: "بيانات مراجعة الطلب غير صحيحة." }, 400);
    }
    const key = `${body.eventId}/${body.memberId}`;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const entry = await registrationStore.getWithMetadata(key, { type: "json" });
      if (!entry || !isEventRegistration(entry.data)) return jsonResponse({ error: "طلب المشاركة غير موجود." }, 404);
      const updated = { ...entry.data, status: body.status };
      const saved = await registrationStore.setJSON(key, updated, { onlyIfMatch: entry.etag });
      if (saved.modified) {
        let auditWarning = false;
        try {
          await recordAdminAudit("event-registration-reviewed");
        } catch (auditError) {
          auditWarning = true;
          console.error("Event request was reviewed, but the administrator audit event was not recorded.", auditError);
        }
        return jsonResponse({ application: updated, ...(auditWarning ? { auditWarning: true } : {}) });
      }
    }
    return jsonResponse({ error: "تغير الطلب بالتزامن. أعد تحميل قائمة الطلبات." }, 409);
  } catch (error) {
    console.error("Could not access event registrations.", error);
    return jsonResponse({ error: "تعذر معالجة طلب المشاركة." }, 500);
  }
};
