import assert from "node:assert/strict";
import test from "node:test";
import { canManageMemberSubmission, ownsMemberSubmission } from "./member-content-policy.ts";

test("members may manage only their own pending or rejected submissions", () => {
  const pending = { submitterId: "member-1", status: "pending" };
  const rejected = { submitterId: "member-1", status: "rejected" };
  const approved = { submitterId: "member-1", status: "approved" };

  assert.equal(canManageMemberSubmission(pending, "member-1"), true);
  assert.equal(canManageMemberSubmission(rejected, "member-1"), true);
  assert.equal(canManageMemberSubmission(approved, "member-1"), false);
  assert.equal(ownsMemberSubmission(pending, "member-2"), false);
  assert.equal(canManageMemberSubmission(null, "member-1"), false);
});
