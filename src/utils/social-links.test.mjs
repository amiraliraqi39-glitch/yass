import assert from "node:assert/strict";
import test from "node:test";
import { isValidSocialLinkUrl } from "./social-links.ts";

test("social profile links accept HTTPS pages on their matching platform", () => {
  assert.equal(isValidSocialLinkUrl("facebook", "https://www.facebook.com/basra.writers"), true);
  assert.equal(isValidSocialLinkUrl("twitter", "https://x.com/basra_writers"), true);
  assert.equal(isValidSocialLinkUrl("whatsapp", "https://wa.me/9647700000000"), true);
  assert.equal(isValidSocialLinkUrl("email", "mailto:info@example.com"), true);
  assert.equal(isValidSocialLinkUrl("facebook", ""), true);
});

test("social profile links reject unsafe, mismatched and malformed addresses", () => {
  assert.equal(isValidSocialLinkUrl("facebook", "javascript:alert(1)"), false);
  assert.equal(isValidSocialLinkUrl("facebook", "http://facebook.com/example"), false);
  assert.equal(isValidSocialLinkUrl("facebook", "https://facebook.com.attacker.example"), false);
  assert.equal(isValidSocialLinkUrl("instagram", "https://facebook.com/example"), false);
  assert.equal(isValidSocialLinkUrl("email", "mailto:not-an-email"), false);
  assert.equal(isValidSocialLinkUrl("unknown", "https://example.com"), false);
  assert.equal(isValidSocialLinkUrl("facebook", " https://facebook.com/example"), false);
});
