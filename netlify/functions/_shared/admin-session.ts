import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

const SESSION_COOKIE = "basra_admin_session";
const SESSION_VERSION_KEY = "admin-session-version";
const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}`);

export async function hasValidAdminSession(request: Request): Promise<boolean> {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) return false;

  const cookie = request.headers.get("cookie") ?? "";
  const value = cookie.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!value) return false;

  const [expiresAt, version, signature] = value.split(".");
  const expiration = Number(expiresAt);
  if (!expiresAt || !version || !signature || !Number.isFinite(expiration) || expiration <= Date.now()) return false;
  if (version !== await getAdminSessionVersion()) return false;

  const expected = createHmac("sha256", secret).update(`${expiresAt}.${version}`).digest();
  let actual: Buffer;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return false;
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function getAdminSessionVersion(): Promise<string> {
  return await store.get(SESSION_VERSION_KEY, { type: "text" }) ?? "initial";
}

export async function rotateAdminSessions(): Promise<string> {
  const version = randomBytes(16).toString("base64url");
  await store.set(SESSION_VERSION_KEY, version);
  return version;
}
