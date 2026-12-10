import { getStore } from "@netlify/blobs";
import { hasValidAdminSession } from "./admin-session";
import { credentialSessionValue, isMemberCredentialHash } from "./member-credentials";
import { isMemberSessionCurrent, readMemberSession } from "./member-session";

const storageContext = process.env.CONTEXT === "production" ? "production" : "preview";
const store = getStore(`basra-writers-union-${storageContext}`);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export type UploadActor = { type: "admin" } | { type: "member"; memberId: string };

export async function getUploadActor(request: Request, suppliedState?: unknown): Promise<UploadActor | null> {
  if (await hasValidAdminSession(request)) return { type: "admin" };

  const session = readMemberSession(request);
  if (!session) return null;

  const state = suppliedState === undefined
    ? await store.get("site-state", { type: "json" })
    : suppliedState;
  if (!isRecord(state)) return null;
  const members = [
    ...(Array.isArray(state.writers) ? state.writers : []),
    ...(Array.isArray(state.board) ? state.board : []),
  ];
  const member = members.find(candidate => isRecord(candidate) && candidate.id === session.memberId);

  if (!isRecord(member)) return null;
  const credentialVersion = isMemberCredentialHash(member.accessCodeHash)
    ? credentialSessionValue(member.accessCodeHash)
    : typeof member.accessCode === "string" ? member.accessCode : "";
  return credentialVersion && isMemberSessionCurrent(session, credentialVersion)
    ? { type: "member", memberId: session.memberId }
    : null;
}

export async function hasValidUploadSession(request: Request): Promise<boolean> {
  return Boolean(await getUploadActor(request));
}
