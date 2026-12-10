function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function ownsMemberSubmission(value: unknown, memberId: string): boolean {
  return isRecord(value) && value.submitterId === memberId;
}

export function canManageMemberSubmission(value: unknown, memberId: string): boolean {
  return ownsMemberSubmission(value, memberId)
    && isRecord(value)
    && (value.status === "pending" || value.status === "rejected");
}
