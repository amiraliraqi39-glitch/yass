import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { getAdminSessionVersion, hasValidAdminSession, rotateAdminSessions } from "./_shared/admin-session";
import {
  enableAdminMfa,
  consumeAdminRecoveryCode,
  getOrCreatePendingMfaSecret,
  readAdminMfaSecret,
  verifyTotpCode,
} from "./_shared/admin-mfa";
import { consumeRateLimit, rateLimitResponse } from "./_shared/rate-limit";
import { hasSameOrigin } from "./_shared/request-security";
import { recordAdminAudit } from "./_shared/admin-audit";
import { isValidAdminUsername, matchesAdminUsername } from "./_shared/admin-credentials";

const SESSION_COOKIE = "basra_admin_session";
const SESSION_LENGTH_SECONDS = 8 * 60 * 60;
const PASSWORD_HASH_KEY = "admin-password";
const MAX_PASSWORD_LENGTH = 128;
const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}`);

interface PasswordRecord {
  salt: string;
  hash: string;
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

function isPasswordRecord(value: unknown): value is PasswordRecord {
  return Boolean(
    value
    && typeof value === "object"
    && "salt" in value
    && typeof value.salt === "string"
    && "hash" in value
    && typeof value.hash === "string"
  );
}

function verifyPassword(password: string, record: PasswordRecord): boolean {
  const expected = Buffer.from(record.hash, "base64url");
  const actual = scryptSync(password, Buffer.from(record.salt, "base64url"), 64);
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

function matchesBootstrapPassword(password: string, expectedPassword: string): boolean {
  const expected = Buffer.from(expectedPassword);
  const supplied = Buffer.from(password);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function sessionCookie(request: Request, value: string, maxAge = SESSION_LENGTH_SECONDS): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

export default async (request: Request): Promise<Response> => {
  const adminUsername = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!adminUsername || !isValidAdminUsername(adminUsername)
    || !password || password.length < 12 || password.length > MAX_PASSWORD_LENGTH
    || !secret || secret.length < 32) {
    return jsonResponse({
      error: "أضف ADMIN_USERNAME صالحًا، وADMIN_PASSWORD بطول 12 إلى 128 حرفًا، وADMIN_SESSION_SECRET مستقلًا بطول 32 حرفًا على الأقل إلى إعدادات Netlify.",
    }, 503);
  }

  if (request.method === "GET") {
    if (!await hasValidAdminSession(request)) return new Response(null, { status: 401 });
    const mfa = await readAdminMfaSecret();
    if (mfa.status === "unavailable") {
      return jsonResponse({ error: "تعذر قراءة إعداد التحقق الثنائي." }, 503);
    }
    return jsonResponse({ mfaEnabled: mfa.status === "enabled" });
  }

  if (request.method !== "DELETE" && request.method !== "POST" && request.method !== "PUT") {
    return jsonResponse({ error: "طريقة الطلب غير مدعومة." }, 405);
  }
  if (!hasSameOrigin(request)) {
    return jsonResponse({ error: "مصدر الطلب غير موثوق." }, 403);
  }

  if (request.method === "DELETE") {
    return new Response(null, {
      status: 204,
      headers: { "Set-Cookie": sessionCookie(request, "", 0) },
    });
  }

  if (request.method === "PUT" && !await hasValidAdminSession(request)) {
    return jsonResponse({ error: "انتهت جلسة المشرف. سجّل الدخول مجددًا." }, 401);
  }

  try {
    const rateLimit = await consumeRateLimit(
      request,
      request.method === "POST" ? "admin-login" : "admin-password-change",
      request.method === "POST" ? 10 : 5,
      15 * 60 * 1000,
    );
    if (!rateLimit.allowed) return rateLimitResponse(rateLimit.retryAfterSeconds);
  } catch (error) {
    console.error("Could not check the administrator request rate limit.", error);
    return jsonResponse({ error: "تعذر التحقق من معدل الطلبات. حاول لاحقًا." }, 503);
  }

  let body: unknown;
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 16_384) {
      return jsonResponse({ error: "حجم الطلب أكبر من المسموح." }, 413);
    }
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "بيانات الطلب غير صحيحة." }, 400);
  }

  if (request.method === "PUT") {
    const currentPassword =
      body && typeof body === "object" && "currentPassword" in body && typeof body.currentPassword === "string"
        ? body.currentPassword
        : "";
    const newPassword =
      body && typeof body === "object" && "newPassword" in body && typeof body.newPassword === "string"
        ? body.newPassword
        : "";

    if (newPassword.length < 12 || newPassword.length > MAX_PASSWORD_LENGTH) {
      return jsonResponse({ error: "يجب أن تتكون كلمة المرور الجديدة من 12 إلى 128 حرفًا." }, 400);
    }
    if (currentPassword.length > MAX_PASSWORD_LENGTH) {
      return jsonResponse({ error: "كلمة المرور الحالية غير صحيحة." }, 401);
    }

    try {
      const savedPassword: unknown = await store.get(PASSWORD_HASH_KEY, { type: "json" });
      const currentPasswordIsValid = isPasswordRecord(savedPassword)
        ? verifyPassword(currentPassword, savedPassword)
        : matchesBootstrapPassword(currentPassword, password);
      if (!currentPasswordIsValid) {
        return jsonResponse({ error: "كلمة المرور الحالية غير صحيحة." }, 401);
      }

      const salt = randomBytes(16);
      const record: PasswordRecord = {
        salt: salt.toString("base64url"),
        hash: scryptSync(newPassword, salt, 64).toString("base64url"),
      };
      const version = await rotateAdminSessions();
      await store.setJSON(PASSWORD_HASH_KEY, record);
      const expiresAt = String(Date.now() + SESSION_LENGTH_SECONDS * 1000);
      const signature = createHmac("sha256", secret).update(`${expiresAt}.${version}`).digest("base64url");
      let auditWarning = false;
      try {
        await recordAdminAudit("admin-password-changed");
      } catch (auditError) {
        auditWarning = true;
        console.error("Administrator password changed, but the audit event was not recorded.", auditError);
      }
      return jsonResponse({ changed: true, ...(auditWarning ? { auditWarning: true } : {}) }, 200, {
        "Set-Cookie": sessionCookie(request, `${expiresAt}.${version}.${signature}`),
      });
    } catch (error) {
      console.error("Could not change the administrator password.", error);
      return jsonResponse({ error: "تعذر حفظ كلمة المرور الجديدة." }, 500);
    }
  }

  const suppliedPassword =
    body && typeof body === "object" && "password" in body && typeof body.password === "string"
      ? body.password
      : "";
  const suppliedUsername =
    body && typeof body === "object" && "username" in body && typeof body.username === "string"
      ? body.username
      : "";
  const suppliedMfaCode =
    body && typeof body === "object" && "mfaCode" in body && typeof body.mfaCode === "string"
      ? body.mfaCode.trim()
      : "";
  if (suppliedMfaCode.length > 16) return jsonResponse({ error: "رمز التحقق غير صحيح." }, 401);
  if (suppliedPassword.length > MAX_PASSWORD_LENGTH
    || !matchesAdminUsername(suppliedUsername, adminUsername)) {
    return jsonResponse({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 401);
  }

  try {
    const savedPassword: unknown = await store.get(PASSWORD_HASH_KEY, { type: "json" });
    const authenticated = isPasswordRecord(savedPassword)
      ? verifyPassword(suppliedPassword, savedPassword)
      : matchesBootstrapPassword(suppliedPassword, password);
    if (!authenticated) {
      return jsonResponse({ error: "اسم المستخدم أو كلمة المرور غير صحيحة." }, 401);
    }

    const mfa = await readAdminMfaSecret();
    if (mfa.status === "unavailable") {
      return jsonResponse({ error: "تعذر قراءة إعداد التحقق الثنائي. تأكد من بقاء ADMIN_SESSION_SECRET كما هو." }, 503);
    }

    if (mfa.status === "enabled") {
      if (!suppliedMfaCode) {
        return jsonResponse({ error: "أدخل رمز التحقق من تطبيق المصادقة.", mfaRequired: true }, 401);
      }
      const validCode = verifyTotpCode(mfa.secret, suppliedMfaCode)
        || await consumeAdminRecoveryCode(suppliedMfaCode);
      if (!validCode) {
        return jsonResponse({ error: "رمز التحقق غير صحيح أو انتهت صلاحيته.", mfaRequired: true }, 401);
      }
    } else {
      const pending = await getOrCreatePendingMfaSecret();
      if (!pending) {
        return jsonResponse({ error: "تعذر بدء إعداد التحقق الثنائي." }, 503);
      }
      if (!suppliedMfaCode) {
        return jsonResponse({ mfaSetupRequired: true, setupSecret: pending.secret });
      }
      if (!verifyTotpCode(pending.secret, suppliedMfaCode)) {
        return jsonResponse({
          error: "الرمز غير صحيح. أضف المفتاح إلى تطبيق المصادقة ثم حاول مجددًا.",
          mfaSetupRequired: true,
          setupSecret: pending.secret,
        }, 401);
      }
      await enableAdminMfa(pending.secret, pending.recoveryCodes);
      await rotateAdminSessions();
      try {
        await recordAdminAudit("admin-mfa-enabled");
      } catch (auditError) {
        console.error("Admin MFA was enabled, but the audit event was not recorded.", auditError);
      }
      return jsonResponse({
        mfaSetupComplete: true,
        recoveryCodes: pending.recoveryCodes,
      });
    }

    const expiresAt = String(Date.now() + SESSION_LENGTH_SECONDS * 1000);
    const version = await getAdminSessionVersion();
    const signature = createHmac("sha256", secret).update(`${expiresAt}.${version}`).digest("base64url");
    let auditWarning = false;
    try {
      await recordAdminAudit("admin-login");
    } catch (auditError) {
      auditWarning = true;
      console.error("Administrator login succeeded, but the audit event was not recorded.", auditError);
    }
    return jsonResponse({ authenticated: true, ...(auditWarning ? { auditWarning: true } : {}) }, 200, {
      "Set-Cookie": sessionCookie(request, `${expiresAt}.${version}.${signature}`),
    });
  } catch (error) {
    console.error("Could not authenticate the administrator.", error);
    return jsonResponse({ error: "تعذر إكمال تسجيل الدخول." }, 500);
  }
};
