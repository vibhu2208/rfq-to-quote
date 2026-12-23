import type { TelemarketingCallStatus } from "@prisma/client";
import { TELEMARKETING_CALL_STATUSES } from "@/lib/telemarketing/constants";

const TELEMARKETING_CALL_STATUS_SET = new Set<string>(TELEMARKETING_CALL_STATUSES);

function parseTelemarketingCallStatus(
  value: string | undefined
): TelemarketingCallStatus | undefined {
  if (value === undefined) return undefined;
  if (TELEMARKETING_CALL_STATUS_SET.has(value)) {
    return value as TelemarketingCallStatus;
  }
  return undefined;
}

/** Row fields the workbench list can update immediately after a drawer PATCH. */
export type TelemarketingDrawerRowUpdate = {
  id: string;
  updatedAt: string;
  name?: string;
  company?: string;
  role?: string;
  phone?: string;
  email?: string;
  tags?: string[];
  callStatus?: TelemarketingCallStatus;
  assignedTo?: { id: string; name: string; email: string } | null;
};

export type TelemarketingDrawerReminderShape = {
  id: string;
  dueAt: string;
};

type PatchContactPayload = {
  name?: string;
  company?: string;
  role?: string;
  phone?: string;
  email?: string;
  tags?: string[];
  callStatus?: string;
  updatedAt?: string | Date;
  assignedTo?: { id: string; name: string; email: string } | null;
};

type PatchJson = {
  contact?: PatchContactPayload | null;
  updatedAt?: string;
};

function toIso(updatedAt: string | Date): string {
  return typeof updatedAt === "string" ? updatedAt : updatedAt.toISOString();
}

export function buildTelemarketingDrawerRowUpdate(
  contactId: string,
  data: PatchJson
): TelemarketingDrawerRowUpdate | null {
  if (data.contact) {
    const c = data.contact;
    const patch: TelemarketingDrawerRowUpdate = {
      id: contactId,
      updatedAt: toIso(c.updatedAt ?? new Date()),
    };
    if (c.name !== undefined) patch.name = c.name;
    if (c.company !== undefined) patch.company = c.company;
    if (c.role !== undefined) patch.role = c.role;
    if (c.phone !== undefined) patch.phone = c.phone;
    if (c.email !== undefined) patch.email = c.email;
    if (c.tags !== undefined) patch.tags = c.tags;
    const callStatus = parseTelemarketingCallStatus(c.callStatus);
    if (callStatus !== undefined) patch.callStatus = callStatus;
    if (c.assignedTo !== undefined) patch.assignedTo = c.assignedTo;
    return patch;
  }
  if (typeof data.updatedAt === "string") {
    return { id: contactId, updatedAt: data.updatedAt };
  }
  return null;
}

export type DrawerContactPatchFields = {
  name: string;
  company: string;
  role: string;
  phone: string;
  email: string;
  tags: string[];
  callStatus: TelemarketingCallStatus;
  updatedAt: string;
  assignedTo: { id: string; name: string; email: string } | null;
};

export function mergeTelemarketingDrawerContactAfterPatch<
  T extends DrawerContactPatchFields,
>(contact: T, data: PatchJson): T {
  if (!data.contact) {
    if (typeof data.updatedAt === "string") {
      return { ...contact, updatedAt: data.updatedAt };
    }
    return contact;
  }
  const c = data.contact;
  return {
    ...contact,
    name: c.name ?? contact.name,
    company: c.company ?? contact.company,
    role: c.role ?? contact.role,
    phone: c.phone ?? contact.phone,
    email: c.email ?? contact.email,
    tags: c.tags ?? contact.tags,
    callStatus:
      c.callStatus !== undefined
        ? (parseTelemarketingCallStatus(c.callStatus) ?? contact.callStatus)
        : contact.callStatus,
    updatedAt: toIso(c.updatedAt ?? contact.updatedAt),
    assignedTo: c.assignedTo !== undefined ? c.assignedTo : contact.assignedTo,
  };
}

export function sortTelemarketingRemindersByDueAt<T extends TelemarketingDrawerReminderShape>(
  reminders: T[]
): T[] {
  return [...reminders].sort(
    (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
  );
}

export function insertTelemarketingReminderSorted<
  T extends TelemarketingDrawerReminderShape,
>(reminders: T[], next: T): T[] {
  return sortTelemarketingRemindersByDueAt([...reminders, next]);
}

export function removeTelemarketingReminderById<T extends { id: string }>(
  reminders: T[],
  id: string
): T[] {
  return reminders.filter((r) => r.id !== id);
}

type DrawerCallActor = { id: string; name: string; email: string } | null;

export type TelemarketingLoggedCallPayload = {
  id: string;
  status: string;
  note: string;
  followUpAt?: string | Date | null;
  createdAt: string | Date;
  actor?: DrawerCallActor;
};

export type DrawerContactWithCalls = DrawerContactPatchFields & {
  calls: Array<{
    id: string;
    status: string;
    note: string;
    followUpAt: string | null;
    createdAt: string;
    actor: DrawerCallActor;
  }>;
};

function toIsoOptional(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  return typeof value === "string" ? value : value.toISOString();
}

/** Merge drawer contact + list row fields after POST /calls succeeds. */
export function mergeTelemarketingDrawerAfterCallLog<T extends DrawerContactWithCalls>(
  contact: T,
  logged: TelemarketingLoggedCallPayload
): T {
  const createdAt = toIso(logged.createdAt);
  const callStatus = parseTelemarketingCallStatus(logged.status) ?? contact.callStatus;
  const entry = {
    id: logged.id,
    status: logged.status,
    note: logged.note,
    followUpAt: toIsoOptional(logged.followUpAt),
    createdAt,
    actor: logged.actor ?? null,
  };
  const withoutDup = contact.calls.filter((c) => c.id !== logged.id);
  return {
    ...contact,
    callStatus,
    updatedAt: createdAt,
    calls: [entry, ...withoutDup],
  };
}

export function buildTelemarketingDrawerRowUpdateAfterCallLog(
  contactId: string,
  logged: Pick<TelemarketingLoggedCallPayload, "status" | "createdAt">
): TelemarketingDrawerRowUpdate {
  const updatedAt = toIso(logged.createdAt);
  const callStatus = parseTelemarketingCallStatus(logged.status);
  return {
    id: contactId,
    updatedAt,
    ...(callStatus !== undefined ? { callStatus } : {}),
  };
}