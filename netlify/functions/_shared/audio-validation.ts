export const AUDIO_CONTENT_TYPES = new Set(["audio/mpeg", "audio/ogg", "audio/wav"]);

export function matchesAudioSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "audio/mpeg") {
    return bytes.length >= 2 && (
      (bytes.length >= 3 && String.fromCharCode(...bytes.subarray(0, 3)) === "ID3")
      || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
    );
  }
  if (type === "audio/ogg") return bytes.length >= 4
    && String.fromCharCode(...bytes.subarray(0, 4)) === "OggS";
  if (type === "audio/wav") {
    return bytes.length >= 12
      && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF"
      && String.fromCharCode(...bytes.subarray(8, 12)) === "WAVE";
  }
  return false;
}
