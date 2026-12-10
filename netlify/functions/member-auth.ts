import { getStore } from "@netlify/blobs";
import {
  clearMemberSessionCookie,
  createMemberSessionCookie,
  isMemberSessionCurrent,
  readMemberSession,
} from "./_shared/member-session";
import {
  credentialSessionValue,
  isMemberCredentialHash,
  legacyCredentialMatches,
  verifyMemberCredential,
} from "./_shared/member-credentials";
import {
  clearMemberLoginFailures,
  getMemberLoginLockout,
  recordMemberLoginFailure,
} from "./_shared/member-login-lockout";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}`);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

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

function memberLoginLockoutResponse(retryAfterSeconds: number): Response {
  return jsonResponse({
    error: `تم إيقاف المحاولة مؤقتًا بعد ثلاث محاولات خاطئة. حاول بعد ${retryAfterSeconds} ثوانٍ.`,
  }, 429, { "Retry-After": String(retryAfterSeconds) });
}

function findMember(state: Record<string, unknown>, id: string) {
  const writer = Array.isArray(state.writers)
    ? state.writers.find(member => isRecord(member) && member.id === id)
    : undefined;
  if (isRecord(writer) && typeof writer.name === "string") {
    return { id, name: writer.name, role: "writer" as const };
  }
  const boardMember = Array.isArray(state.board)
    ? state.board.find(member => isRecord(member) && member.id === id)
    : undefined;
  if (isRecord(boardMember) && typeof boardMember.name === "string") {
    return { id, name: boardMember.name, role: "board" as const };
  }
  return null;
}

function memberSubmissions(state: Record<string, unknown>, memberId: string): unknown[] {
  return Array.isArray(state.submissions)
    ? state.submissions.filter(submission => isRecord(submission) && submission.submitterId === memberId)
    : [];
}

function memberCredentialVersion(member: Record<string, unknown>): string | null {
  if (isMemberCredentialHash(member.accessCodeHash)) return credentialSessionValue(member.accessCodeHash);
  return typeof member.accessCode === "string" && member.accessCode
    ? member.accessCode
    : null;
}

function authenticatedResponse(
  request: Request,
  member: { id: string; name: string; role: "writer" | "board" },
  submissions: unknown[],
  includeCookie: boolean,
  credentialVersion: string,
): Response {
  return jsonResponse({ member, submissions }, 200, includeCookie
    ? { "Set-Cookie": createMemberSessionCookie(request, member.id, credentialVersion) }
    : {});
}

export default async (request: Request): Promise<Response> => {
  if (request.method === "DELETE") {
    if (!hasSameOrigin(request)) return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);
    return new Response(null, {
      status: 204,
      headers: { "Set-Cookie": clearMemberSessionCookie(request) },
    });
  }

  if (request.method === "GET") {
    const session = readMemberSession(request);
    if (!session) return jsonResponse({ error: "يلزم تسجيل الدخول كعضو." }, 401);
    try {
      const rateLimit = await consumeRateLimit(request, "member-session", 60, 15 * 60 * 1000);
      if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

      const state = await store.get("site-state", { type: "json" });
      if (!isRecord(state)) {
        return jsonResponse({ error: "يلزم تسجيل الدخول كعضو." }, 401, {
          "Set-Cookie": clearMemberSessionCookie(request),
        });
      }
      const member = findMember(state, session.memberId);
      if (!member) {
        return jsonResponse({ error: "انتهت صلاحية حساب العضو." }, 401, {
          "Set-Cookie": clearMemberSessionCookie(request),
        });
      }
      const records = [...(Array.isArray(state.writers) ? state.writers : []), ...(Array.isArray(state.board) ? state.board : [])];
      const record = records.find(candidate => isRecord(candidate) && candidate.id === member.id);
      const credentialVersion = isRecord(record) ? memberCredentialVersion(record) : null;
      if (!isRecord(record) || !credentialVersion
        || !isMemberSessionCurrent(session, credentialVersion)) {
        return jsonResponse({ error: "تغيرت بيانات دخول العضو. سجّل الدخول مجددًا." }, 401, {
          "Set-Cookie": clearMemberSessionCookie(request),
        });
      }
      return authenticatedResponse(request, member, memberSubmissions(state, member.id), false, credentialVersion);
    } catch (error) {
      console.error("Could not restore a member session.", error);
      return jsonResponse({ error: "تعذر التحقق من جلسة العضو." }, 500);
    }
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  }
  if (!hasSameOrigin(request)) return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);

  try {
    const rateLimit = await consumeRateLimit(request, "member-login", 10, 15 * 60 * 1000);
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 16_384) {
      return jsonResponse({ error: "حجم الطلب أكبر من المسموح." }, 413);
    }
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "اسم المستخدم أو الرمز غير صحيح." }, 400);
    }
    if (!isRecord(body) || typeof body.username !== "string" || typeof body.accessCode !== "string") {
      return jsonResponse({ error: "اسم المستخدم أو الرمز غير صحيح." }, 401);
    }
    if (body.username.length > 64 || body.accessCode.length > 128) {
      return jsonResponse({ error: "اسم المستخدم أو الرمز غير صحيح." }, 401);
    }
    const username = body.username.trim();
    const accessCode = body.accessCode.trim();
    if (!username || !accessCode) {
      return jsonResponse({ error: "اسم المستخدم أو الرمز غير صحيح." }, 401);
    }
    const retryAfterSeconds = await getMemberLoginLockout(request, username);
    if (retryAfterSeconds) return memberLoginLockoutResponse(retryAfterSeconds);

    const state = await store.get("site-state", { type: "json" });
    if (!isRecord(state)) return jsonResponse({ error: "اسم المستخدم أو الرمز غير صحيح." }, 401);

    const members = [
      ...(Array.isArray(state.writers) ? state.writers.map((member) => ({ member, role: "writer" as const })) : []),
      ...(Array.isArray(state.board) ? state.board.map((member) => ({ member, role: "board" as const })) : []),
    ];
    const usernameMatches = members.filter(({ member }) => isRecord(member)
      && typeof member.username === "string"
      && member.username.trim().toLowerCase() === username.toLowerCase());
    const candidate = usernameMatches.length === 1 ? usernameMatches[0] : undefined;
    const credentialMatches = candidate && isRecord(candidate.member)
      && typeof candidate.member.id === "string"
      && members.filter(({ member }) => isRecord(member) && member.id === candidate.member.id).length === 1
      && (isMemberCredentialHash(candidate.member.accessCodeHash)
        ? verifyMemberCredential(candidate.member.id, candidate.member.accessCodeHash, accessCode)
        : typeof candidate.member.accessCode === "string"
          && legacyCredentialMatches(candidate.member.accessCode, accessCode));
    const match = credentialMatches ? candidate : undefined;
    if (!match || !isRecord(match.member) || typeof match.member.id !== "string" || typeof match.member.name !== "string") {
      const lockoutSeconds = await recordMemberLoginFailure(request, username);
      if (lockoutSeconds) return memberLoginLockoutResponse(lockoutSeconds);
      return jsonResponse({ error: "اسم المستخدم أو الرمز غير صحيح." }, 401);
    }
    await clearMemberLoginFailures(request, username);
    const credentialVersion = memberCredentialVersion(match.member);
    if (!credentialVersion) return jsonResponse({ error: "اسم المستخدم أو الرمز غير صحيح." }, 401);

    const member = { id: match.member.id, name: match.member.name, role: match.role };
    return authenticatedResponse(
      request,
      member,
      memberSubmissions(state, member.id),
      true,
      credentialVersion,
    );
  } catch (error) {
    console.error("Could not authenticate a member.", error);
    return jsonResponse({ error: "تعذر إكمال تسجيل الدخول." }, 500);
  }
};
