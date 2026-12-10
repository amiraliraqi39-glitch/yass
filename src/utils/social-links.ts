import { SOCIAL_PLATFORMS } from "../types.ts";

const SOCIAL_HOSTS: Record<string, string[]> = {
  facebook: ["facebook.com", "fb.com", "fb.me"],
  instagram: ["instagram.com"],
  twitter: ["x.com", "twitter.com"],
  youtube: ["youtube.com", "youtu.be"],
  telegram: ["t.me", "telegram.me", "telegram.org"],
  whatsapp: ["wa.me", "whatsapp.com"],
  tiktok: ["tiktok.com"],
};

export function isValidSocialLinkUrl(platform: string, value: string): boolean {
  if (!SOCIAL_PLATFORMS.some(item => item.key === platform) || typeof value !== "string") {
    return false;
  }
  const normalized = value.trim();
  if (normalized !== value) return false;
  if (!normalized) return true;
  if (/[\s\u0000-\u001f\u007f]/.test(normalized)) return false;

  if (platform === "email") {
    const match = /^mailto:([^?]+)(?:\?[^#]*)?$/i.exec(normalized);
    if (!match || match[1].length > 254) return false;
    return /^[^@<>]+@[^@<>]+\.[^@<>]+$/.test(match[1]);
  }

  try {
    const url = new URL(normalized);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
    const allowedHosts = SOCIAL_HOSTS[platform];
    return url.protocol === "https:"
      && !url.username
      && !url.password
      && !url.port
      && Boolean(hostname)
      && Boolean(allowedHosts?.some(host => hostname === host || hostname.endsWith(`.${host}`)));
  } catch {
    return false;
  }
}
