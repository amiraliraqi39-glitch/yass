import { timingSafeEqual } from "node:crypto";

const ADMIN_USERNAME_PATTERN = /^(?=.*[\p{L}\p{N}])[\p{L}\p{N}._@+-]{3,64}$/u;

function normalizeAdminUsername(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase();
}

export function isValidAdminUsername(value: string): boolean {
  return typeof value === "string" && ADMIN_USERNAME_PATTERN.test(normalizeAdminUsername(value));
}

export function matchesAdminUsername(supplied: string, configured: string): boolean {
  if (!isValidAdminUsername(supplied) || !isValidAdminUsername(configured)) return false;
  const suppliedBytes = Buffer.from(normalizeAdminUsername(supplied));
  const configuredBytes = Buffer.from(normalizeAdminUsername(configured));
  return suppliedBytes.length === configuredBytes.length
    && timingSafeEqual(suppliedBytes, configuredBytes);
}
