import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { isMemberSessionCurrent, readMemberSession } from "./_shared/member-session";
import { credentialSessionValue, isMemberCredentialHash } from "./_shared/member-credentials";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";
import { canManageMemberSubmission, ownsMemberSubmission } from "./_shared/member-content-policy";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}`);
const MAX_BODY_BYTES = 16_384;
const MAX_CAS_ATTEMPTS = 5;
const TARGETS = new Set(["publications", "library", "magazine"]);

interface MemberSubmissionInput {
  target: "publications" | "library" | "magazine";
  title: string;
  author: string;
  category: string;
  coverImage: string;
  pdfUrl: string;
  audioUrl: string;
  description: string;
  year: string;
}

type MemberContentAction =
  | { kind: "create"; input: MemberSubmissionInput }
  | { kind: "update"; submissionId: string; input: MemberSubmissionInput }
  | { kind: "delete"; submissionId: string };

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

function isAllowedContentUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function parseSubmission(value: unknown): MemberSubmissionInput | null {
  if (!isRecord(value)
    || Object.keys(value).some(key => ![
      "target", "title", "author", "category", "coverImage", "pdfUrl", "audioUrl", "description", "year",
    ].includes(key))
    || typeof value.target !== "string"
    || !TARGETS.has(value.target)
    || typeof value.title !== "string"
    || typeof value.author !== "string"
    || typeof value.category !== "string"
    || typeof value.coverImage !== "string"
    || typeof value.pdfUrl !== "string"
    || (value.audioUrl !== undefined && typeof value.audioUrl !== "string")
    || typeof value.description !== "string"
    || typeof value.year !== "string") {
    return null;
  }

  const input: MemberSubmissionInput = {
    target: value.target as MemberSubmissionInput["target"],
    title: value.title.trim(),
    author: value.author.trim(),
    category: value.category.trim(),
    coverImage: value.coverImage.trim(),
    pdfUrl: value.pdfUrl.trim(),
    audioUrl: typeof value.audioUrl === "string" ? value.audioUrl.trim() : "",
    description: value.description.trim(),
    year: value.year.trim(),
  };
  if (!input.title || input.title.length > 200
    || input.author.length > 200
    || !input.category || input.category.length > 100
    || input.description.length > 5_000
    || input.year.length > 4
    || (input.year && !/^\d{4}$/.test(input.year))
    || input.coverImage.length > 2_048
    || input.pdfUrl.length > 2_048
    || input.audioUrl.length > 2_048
    || !isAllowedContentUrl(input.coverImage)
    || !isAllowedContentUrl(input.pdfUrl)
    || !isAllowedContentUrl(input.audioUrl)
    || (input.audioUrl && input.target !== "library")) {
    return null;
  }
  return input;
}

function parseAction(method: string, value: unknown): MemberContentAction | null {
  if (method === "POST") {
    const input = parseSubmission(value);
    return input ? { kind: "create", input } : null;
  }
  if (!isRecord(value) || typeof value.submissionId !== "string"
    || !/^[\da-f-]{36}$/i.test(value.submissionId)) return null;

  if (method === "DELETE") {
    return Object.keys(value).length === 1
      ? { kind: "delete", submissionId: value.submissionId }
      : null;
  }
  if (method === "PATCH") {
    const input = parseSubmission(value.content);
    return Object.keys(value).length === 2 && input
      ? { kind: "update", submissionId: value.submissionId, input }
      : null;
  }
  return null;
}

export default async (request: Request): Promise<Response> => {
  if (!["POST", "PATCH", "DELETE"].includes(request.method)) {
    return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  }
  if (!hasSameOrigin(request)) return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);

  const session = readMemberSession(request);
  if (!session) return jsonResponse({ error: "انتهت جلسة العضو. سجّل الدخول مجددًا." }, 401);

  try {
    const isCreateRequest = request.method === "POST";
    const rateLimit = await consumeRateLimit(
      request,
      isCreateRequest ? "member-content" : "member-content-management",
      isCreateRequest ? 5 : 20,
      60 * 60 * 1000,
    );
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
      return jsonResponse({ error: "حجم الطلب أكبر من المسموح." }, 413);
    }
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "بيانات الطلب ليست بصيغة JSON صحيحة." }, 400);
    }
    const action = parseAction(request.method, body);
    if (!action) return jsonResponse({ error: "بيانات العمل غير صحيحة أو تتضمن رابطًا غير مسموح." }, 400);

    for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt += 1) {
      const entry = await store.getWithMetadata("site-state", { type: "json" });
      if (!entry || !isRecord(entry.data)) {
        return jsonResponse({ error: "بيانات الموقع غير متاحة مؤقتًا." }, 503);
      }

      const state = entry.data;
      const memberRecords = [
        ...(Array.isArray(state.writers) ? state.writers : []),
        ...(Array.isArray(state.board) ? state.board : []),
      ];
      const member = memberRecords.find(candidate => isRecord(candidate) && candidate.id === session.memberId);
      const credentialVersion = isRecord(member) && isMemberCredentialHash(member.accessCodeHash)
        ? credentialSessionValue(member.accessCodeHash)
        : isRecord(member) && typeof member.accessCode === "string" ? member.accessCode : "";
      if (!isRecord(member) || typeof member.name !== "string" || !credentialVersion
        || !isMemberSessionCurrent(session, credentialVersion)) {
        return jsonResponse({ error: "انتهت صلاحية حساب العضو." }, 401);
      }

      const submissions = Array.isArray(state.submissions) ? state.submissions : [];
      if (action.kind === "create" && submissions.length >= 500) {
        return jsonResponse({ error: "تعذر استقبال طلبات جديدة حاليًا. تواصل مع الإدارة." }, 409);
      }

      const isWriter = Array.isArray(state.writers)
        && state.writers.some(candidate => isRecord(candidate) && candidate.id === session.memberId);
      const submitterRole = isWriter ? "writer" : "board";
      let updatedSubmission: Record<string, unknown> | null = null;
      let updatedSubmissions: unknown[];

      if (action.kind === "create") {
        updatedSubmission = {
          id: randomUUID(),
          submitterId: session.memberId,
          submitterName: member.name,
          submitterRole,
          ...action.input,
          author: isWriter ? member.name : action.input.author || member.name,
          status: "pending",
          date: new Date().toISOString().slice(0, 10),
          adminNote: "",
        };
        updatedSubmissions = [updatedSubmission, ...submissions];
      } else {
        const submissionIndex = submissions.findIndex(candidate => isRecord(candidate) && candidate.id === action.submissionId);
        if (submissionIndex < 0 || !ownsMemberSubmission(submissions[submissionIndex], session.memberId)) {
          return jsonResponse({ error: "الطلب غير موجود أو لا تملك صلاحية إدارته." }, 404);
        }
        const existing = submissions[submissionIndex];
        if (!isRecord(existing) || !canManageMemberSubmission(existing, session.memberId)) {
          return jsonResponse({ error: "لا يمكن تعديل أو حذف عمل اعتمدته الإدارة." }, 409);
        }

        updatedSubmissions = [...submissions];
        if (action.kind === "delete") {
          updatedSubmissions.splice(submissionIndex, 1);
        } else {
          updatedSubmission = {
            ...existing,
            ...action.input,
            author: isWriter ? member.name : action.input.author || member.name,
            submitterName: member.name,
            submitterRole,
            status: "pending",
            date: new Date().toISOString().slice(0, 10),
            adminNote: "",
          };
          updatedSubmissions[submissionIndex] = updatedSubmission;
        }
      }

      const updatedState = { ...state, submissions: updatedSubmissions };
      const saved = await store.setJSON("site-state", updatedState, { onlyIfMatch: entry.etag });
      if (saved.modified) {
        if (action.kind === "delete") return jsonResponse({ deleted: true, submissionId: action.submissionId });
        return jsonResponse({ submission: updatedSubmission }, action.kind === "create" ? 201 : 200);
      }
    }

    return jsonResponse({ error: "تغيرت بيانات الموقع بالتزامن. أعد إرسال الطلب." }, 409);
  } catch (error) {
    console.error("Could not save a member submission.", error);
    return jsonResponse({ error: "تعذر حفظ طلب العضو." }, 500);
  }
};
