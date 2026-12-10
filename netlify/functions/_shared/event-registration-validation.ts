const UUID_PATTERN = /^[\da-f-]{36}$/i;

export interface EventRegistration {
  eventId: string;
  memberId: string;
  eventTitle: string;
  memberName: string;
  memberRole: "writer" | "board";
  message: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
}

export interface EventApplicationInput {
  eventId: string;
  message?: string;
}

export interface EventReviewInput {
  eventId: string;
  memberId: string;
  status: "accepted" | "rejected";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function isEventApplicationInput(value: unknown): value is EventApplicationInput {
  return isRecord(value)
    && Object.keys(value).every(key => key === "eventId" || key === "message")
    && typeof value.eventId === "string"
    && UUID_PATTERN.test(value.eventId)
    && (value.message === undefined || (typeof value.message === "string" && value.message.length <= 1000));
}

export function isEventReviewInput(value: unknown): value is EventReviewInput {
  return isRecord(value)
    && Object.keys(value).length === 3
    && typeof value.eventId === "string"
    && UUID_PATTERN.test(value.eventId)
    && typeof value.memberId === "string"
    && UUID_PATTERN.test(value.memberId)
    && (value.status === "accepted" || value.status === "rejected");
}

export function isEventRegistration(value: unknown): value is EventRegistration {
  return isRecord(value)
    && typeof value.eventId === "string"
    && UUID_PATTERN.test(value.eventId)
    && typeof value.memberId === "string"
    && UUID_PATTERN.test(value.memberId)
    && typeof value.eventTitle === "string"
    && value.eventTitle.length <= 1500
    && typeof value.memberName === "string"
    && value.memberName.length <= 500
    && (value.memberRole === "writer" || value.memberRole === "board")
    && typeof value.message === "string"
    && value.message.length <= 1000
    && (value.status === "pending" || value.status === "accepted" || value.status === "rejected")
    && typeof value.createdAt === "string"
    && Number.isFinite(Date.parse(value.createdAt));
}
