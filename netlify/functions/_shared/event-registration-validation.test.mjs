import assert from "node:assert/strict";
import test from "node:test";
import {
  isEventApplicationInput,
  isEventRegistration,
  isEventReviewInput,
} from "./event-registration-validation.ts";

const eventId = "123e4567-e89b-12d3-a456-426614174000";
const memberId = "123e4567-e89b-12d3-a456-426614174001";

test("event applications accept bounded optional text and reject unexpected fields", () => {
  assert.equal(isEventApplicationInput({ eventId, message: "مشاركة أدبية" }), true);
  assert.equal(isEventApplicationInput({ eventId }), true);
  assert.equal(isEventApplicationInput({ eventId, message: "x".repeat(1001) }), false);
  assert.equal(isEventApplicationInput({ eventId, admin: true }), false);
  assert.equal(isEventApplicationInput({ eventId: "invalid" }), false);
});

test("event review only accepts a member, event and final review status", () => {
  assert.equal(isEventReviewInput({ eventId, memberId, status: "accepted" }), true);
  assert.equal(isEventReviewInput({ eventId, memberId, status: "pending" }), false);
  assert.equal(isEventReviewInput({ eventId, memberId, status: "rejected", message: "extra" }), false);
});

test("stored event registrations require bounded, well-formed records", () => {
  const record = {
    eventId,
    memberId,
    eventTitle: "مسابقة أدبية",
    memberName: "عضو",
    memberRole: "writer",
    message: "",
    status: "pending",
    createdAt: "2026-03-19T00:00:00.000Z",
  };
  assert.equal(isEventRegistration(record), true);
  assert.equal(isEventRegistration({ ...record, message: "x".repeat(1001) }), false);
  assert.equal(isEventRegistration({ ...record, createdAt: "غير صالح" }), false);
});
