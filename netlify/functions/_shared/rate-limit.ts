import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}-security`);
const MAX_WRITE_ATTEMPTS = 8;

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

function isCurrentRecord(value: Partial<RateLimitRecord> | null, now: number): value is RateLimitRecord {
  return typeof value?.count === "number"
    && typeof value.resetAt === "number"
    && value.resetAt > now;
}

export async function consumeRateLimit(
  request: Request,
  action: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const clientIp = request.headers.get("x-nf-client-connection-ip")?.trim();
  if (!clientIp && process.env.CONTEXT !== "dev") {
    throw new Error("Trusted Netlify client IP header is unavailable.");
  }
  const rateLimitIdentity = clientIp || "local-development";
  const key = createHash("sha256").update(`${action}:${rateLimitIdentity}`).digest("hex");

  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
    const entry = await store.getWithMetadata(key, { type: "json" });
    const now = Date.now();
    const current = entry?.data as Partial<RateLimitRecord> | null;
    const isCurrent = isCurrentRecord(current, now);

    if (isCurrent && current.count >= limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      };
    }

    const next: RateLimitRecord = {
      count: isCurrent ? current.count + 1 : 1,
      resetAt: isCurrent ? current.resetAt : now + windowMs,
    };
    const result = await store.setJSON(key, next, entry
      ? { onlyIfMatch: entry.etag }
      : { onlyIfNew: true });

    if (result.modified) return { allowed: true, retryAfterSeconds: 0 };
  }

  throw new Error("Could not update the request rate limit.");
}

export function rateLimitResponse(retryAfterSeconds: number): Response {
  return new Response(JSON.stringify({ error: "طلبات كثيرة. حاول مرة أخرى لاحقًا." }), {
    status: 429,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": String(retryAfterSeconds),
    },
  });
}
