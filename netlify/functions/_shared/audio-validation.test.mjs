import assert from "node:assert/strict";
import test from "node:test";
import { AUDIO_CONTENT_TYPES, matchesAudioSignature } from "./audio-validation.ts";

test("audio upload accepts only supported MIME types with matching file signatures", () => {
  assert.equal(AUDIO_CONTENT_TYPES.has("audio/mpeg"), true);
  assert.equal(matchesAudioSignature("audio/mpeg", new TextEncoder().encode("ID3sample")), true);
  assert.equal(matchesAudioSignature("audio/ogg", new TextEncoder().encode("OggSsample")), true);
  assert.equal(matchesAudioSignature("audio/wav", new TextEncoder().encode("RIFF1234WAVE")), true);
  assert.equal(matchesAudioSignature("audio/mpeg", new TextEncoder().encode("<html>")), false);
  assert.equal(matchesAudioSignature("audio/wav", new TextEncoder().encode("RIFF")), false);
  assert.equal(matchesAudioSignature("audio/mp4", new TextEncoder().encode("OggS")), false);
  assert.equal(AUDIO_CONTENT_TYPES.has("application/pdf"), false);
});
