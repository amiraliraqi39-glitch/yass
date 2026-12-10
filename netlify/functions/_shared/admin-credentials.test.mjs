import assert from "node:assert/strict";
import test from "node:test";
import { isValidAdminUsername, matchesAdminUsername } from "./admin-credentials.ts";

test("admin usernames support normalized case and Unicode names", () => {
  assert.equal(isValidAdminUsername("Admin.Name"), true);
  assert.equal(matchesAdminUsername("ADMIN.NAME", "admin.name"), true);
  assert.equal(matchesAdminUsername("مدير.الموقع", "مدير.الموقع"), true);
});

test("admin usernames reject short, spaced, and punctuation-only values", () => {
  assert.equal(isValidAdminUsername("ab"), false);
  assert.equal(isValidAdminUsername("admin user"), false);
  assert.equal(isValidAdminUsername("..."), false);
  assert.equal(matchesAdminUsername("other-admin", "admin.name"), false);
});
