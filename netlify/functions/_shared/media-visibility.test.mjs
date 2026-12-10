import assert from "node:assert/strict";
import test from "node:test";
import { canAccessMedia, isMemberSubmissionMedia, isPubliclyReferencedMedia } from "./media-visibility.ts";

const key = "123e4567-e89b-12d3-a456-426614174000";
const imageUrl = `/.netlify/functions/image-upload?key=${key}`;

test("pending submission media is private to its uploader and administrators", () => {
  const state = {
    publications: [],
    submissions: [{ submitterId: "member-1", coverImage: imageUrl, status: "pending" }],
  };

  assert.equal(isPubliclyReferencedMedia(state, "image-upload", key), false);
  assert.equal(canAccessMedia(null, state, "member-1", "image-upload", key), false);
  assert.equal(canAccessMedia({ type: "member", memberId: "member-1" }, state, "member-1", "image-upload", key), true);
  assert.equal(canAccessMedia({ type: "member", memberId: "member-2" }, state, "member-1", "image-upload", key), false);
  assert.equal(canAccessMedia({ type: "admin" }, state, undefined, "image-upload", key), true);
});

test("published media becomes public while submission-only references stay private", () => {
  const state = {
    publications: [{ coverImage: imageUrl }],
    submissions: [{ submitterId: "member-1", pdfUrl: `/.netlify/functions/file-upload?key=${key}` }],
  };

  assert.equal(isPubliclyReferencedMedia(state, "image-upload", key), true);
  assert.equal(canAccessMedia(null, state, undefined, "image-upload", key), true);
  assert.equal(isPubliclyReferencedMedia(state, "file-upload", key), false);
});

test("legacy pending media can be previewed only by the submitting member", () => {
  const state = {
    publications: [],
    submissions: [{ submitterId: "member-1", coverImage: imageUrl }],
  };

  assert.equal(isMemberSubmissionMedia(state, "member-1", "image-upload", key), true);
  assert.equal(canAccessMedia({ type: "member", memberId: "member-1" }, state, undefined, "image-upload", key), true);
  assert.equal(canAccessMedia({ type: "member", memberId: "member-2" }, state, undefined, "image-upload", key), false);
});

test("published named document URLs remain publicly accessible", () => {
  const documentUrl = `/.netlify/functions/file-upload?key=${key}&name=${encodeURIComponent("قصيدة.docx")}`;
  const state = { publications: [{ pdfUrl: documentUrl }], submissions: [] };

  assert.equal(isPubliclyReferencedMedia(state, "file-upload", key), true);
  assert.equal(canAccessMedia(null, state, undefined, "file-upload", key), true);
});
