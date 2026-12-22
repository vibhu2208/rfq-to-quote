import type { TelemarketingCallStatus } from "@prisma/client";

export const TELEMARKETING_CALL_STATUSES: TelemarketingCallStatus[] = [
  "NO_ACTION",
  "CONNECTED",
  "CALL_BACK_REQUESTED",
  "COULDNT_CONNECT",
  "NOT_INTERESTED",
  "MOVE_TO_LEAD",
];

export const TELEMARKETING_CALL_STATUS_LABELS: Record<TelemarketingCallStatus, string> = {
  NO_ACTION: "No action",
  CONNECTED: "Connected",
  CALL_BACK_REQUESTED: "Call Back Requested",
  COULDNT_CONNECT: "Couldn't Connect",
  NOT_INTERESTED: "Not Interested",
  MOVE_TO_LEAD: "Move to Lead",
};

export function telemarketingStatusUpdatedMessage(status: TelemarketingCallStatus) {
  return `Status updated to ${TELEMARKETING_CALL_STATUS_LABELS[status]}`;
}

const FIELD_UPDATED_MESSAGES: Record<string, string> = {
  name: "Name updated",
  company: "Company updated",
  role: "Role updated",
  phone: "Phone updated",
  email: "Email updated",
};

export function telemarketingPatchSuccessMessage(
  body: Record<string, unknown>,
  leadNumber?: string | null
) {
  if (leadNumber) return `Lead ${leadNumber} created`;
  if (body.moveToLead) return "Moved to lead";
  if (typeof body.callStatus === "string") {
    return telemarketingStatusUpdatedMessage(body.callStatus as TelemarketingCallStatus);
  }
  if ("assignedToUserId" in body) return "Assignee updated";
  if ("tags" in body) return "Tags updated";
  if ("note" in body) return "Note saved";
  if ("archive" in body) return body.archive ? "Contact archived" : "Contact restored";
  const field = Object.keys(FIELD_UPDATED_MESSAGES).find((key) => key in body);
  return field ? FIELD_UPDATED_MESSAGES[field] : "Saved";
}

export const TELEMARKETING_CALL_STATUS_SHORT_LABELS: Record<TelemarketingCallStatus, string> = {
  NO_ACTION: "No action",
  CONNECTED: "Connected",
  CALL_BACK_REQUESTED: "Callback",
  COULDNT_CONNECT: "No answer",
  NOT_INTERESTED: "Not interested",
  MOVE_TO_LEAD: "Lead",
};

export const LOG_CALL_STATUSES: TelemarketingCallStatus[] = [
  "CONNECTED",
  "CALL_BACK_REQUESTED",
  "COULDNT_CONNECT",
  "NOT_INTERESTED",
  "MOVE_TO_LEAD",
];

export const REMINDER_TYPES = [
  { value: "CALL", label: "Call" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "MEETING", label: "Meeting" },
  { value: "CUSTOM", label: "Custom" },
] as const;