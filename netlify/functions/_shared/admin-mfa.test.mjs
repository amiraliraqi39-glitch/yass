import assert from "node:assert/strict";
import test from "node:test";
import {
  encodeBase32,
  generateTotpCode,
  hashAdminRecoveryCode,
  verifyTotpCode,
} from "./admin-mfa.ts";

test("TOTP generation matches the RFC 6238 SHA-1 test vector", () => {
  const secret = encodeBase32(new TextEncoder().encode("12345678901234567890"));
  assert.equal(generateTotpCode(secret, 59_000, 8), "94287082");
});

test("TOTP verification accepts adjacent clock windows and rejects malformed codes", () => {
  const secret = encodeBase32(new TextEncoder().encode("01234567890123456789"));
  const timestamp = 1_700_000_000_000;
  const previousWindowCode = generateTotpCode(secret, timestamp - 30_000);
  assert.ok(previousWindowCode);
  assert.equal(verifyTotpCode(secret, previousWindowCode, timestamp), true);
  assert.equal(verifyTotpCode(secret, "12345x", timestamp), false);
  assert.equal(verifyTotpCode(secret, "000000", timestamp + 120_000), false);
});

test("recovery code hashes normalize formatting and reject malformed codes", () => {
  const code = "ABCDE-FG234-HJKMN-PQRST";
  assert.equal(hashAdminRecoveryCode(code), hashAdminRecoveryCode(code.replace(/-/g, "")));
  assert.equal(hashAdminRecoveryCode("ABCDE-FG234-HJKMN-PQRS1"), null);
});
