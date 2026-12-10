import { createHmac, timingSafeEqual } from "node:crypto";

const SESSION_COOKIE = "basra_member_session";
const SESSION_LENGTH_SECONDS = 12 * 60 * 60;

export interface MemberSession {
  memberId: string;
  credentialFingerprint: string;
}

function getSigningKey(): Buffer | null {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32
    ? createHmac("sha256", secret).update("basra-member-session-v1").digest()
    : null;
}

function sessionCookie(request: Request, value: string, maxAge = SESSION_LENGTH_SECONDS): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

function fingerprintCredential(key: Buffer, credentialVersion: string): string {
  return createHmac("sha256", key).update(`member-credential:${credentialVersion}`).digest("base64url");
}

export function createMemberSessionCookie(request: Request, memberId: string, credentialVersion: string): string {
  const key = getSigningKey();
  if (!key) throw new Error("Member sessions require a configured admin session secret.");

  const expiresAt = String(Date.now() + SESSION_LENGTH_SECONDS * 1000);
  const fingerprint = fingerprintCredential(key, credentialVersion);
  const payload = `${memberId}.${expiresAt}.${fingerprint}`;
  const signature = createHmac("sha256", key).update(payload).digest("base64url");
  return sessionCookie(request, `${payload}.${signature}`);
}

export function readMemberSession(request: Request): MemberSession | null {
  const key = getSigningKey();
  if (!key) return null;

  const cookie = request.headers.get("cookie") ?? "";
  const value = cookie.split(";").map(part => part.trim())
    .find(part => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!value) return null;

  const [memberId, expiresAt, credentialFingerprint, signature] = value.split(".");
  const expiration = Number(expiresAt);
  if (!memberId || !expiresAt || !credentialFingerprint || !signature || !Number.isFinite(expiration)
    || expiration <= Date.now() || !/^[\da-f-]{36}$/i.test(memberId)) {
    return null;
  }

  const expected = createHmac("sha256", key).update(`${memberId}.${expiresAt}.${credentialFingerprint}`).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected)
    ? { memberId, credentialFingerprint }
    : null;
}

export function isMemberSessionCurrent(session: MemberSession, credentialVersion: string): boolean {
  const key = getSigningKey();
  if (!key) return false;
  const expected = Buffer.from(fingerprintCredential(key, credentialVersion));
  const actual = Buffer.from(session.credentialFingerprint);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function clearMemberSessionCookie(request: Request): string {
  return sessionCookie(request, "", 0);
}
